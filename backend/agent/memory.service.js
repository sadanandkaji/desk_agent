const { prisma } = require('../config/prisma');
const { cacheGet, cacheSet, cacheDel } = require('../config/redis');
const { getAnthropicClient, getAnthropicConfig } = require('../config/anthropic');
const { generateAiSessionId, generateAiMemoryId } = require('../utils/ids');
const logger = require('../utils/logger');
const {
  stripControlChars,
  redactSecrets,
  containsSensitiveSecret,
  escapeXmlBoundaries,
} = require('./guardrails');

const MAX_BOARD_MEMORIES = 30;
const MAX_USER_MEMORIES = 20;
const MEMORY_CACHE_TTL_SEC = 30;

const memoryCacheKey = (whiteboardId, userId) => `ai:mem:${whiteboardId}:${userId}`;

const tokenize = (str) =>
  String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);

const scoreMemory = (mem, queryTokens) => {
  const haystack = new Set([
    ...tokenize(mem.content),
    ...tokenize(mem.key),
    ...(Array.isArray(mem.tags) ? mem.tags.flatMap(tokenize) : []),
  ]);

  let overlap = 0;
  if (queryTokens.length > 0) {
    let matches = 0;
    for (const tok of queryTokens) {
      if (haystack.has(tok)) matches += 1;
    }
    overlap = matches / queryTokens.length;
  }

  const importanceScore = Math.min(1, Math.max(0.1, (mem.importance || 5) / 10));
  const ageDays = Math.max(
    0,
    (Date.now() - new Date(mem.lastAccessedAt || mem.updatedAt || mem.createdAt).getTime()) /
      (1000 * 60 * 60 * 24)
  );
  const recencyScore = 1 / (1 + ageDays / 7);
  const pinBonus = mem.isPinned ? 0.2 : 0;

  return overlap * 0.6 + importanceScore * 0.25 + recencyScore * 0.15 + pinBonus;
};

const serializeMemory = (m) => ({
  id: m.id,
  memoryId: m.memoryId,
  scope: m.scope,
  category: m.category,
  key: m.key,
  content: m.content,
  tags: Array.isArray(m.tags) ? m.tags : [],
  importance: m.importance,
  isPinned: Boolean(m.isPinned),
  accessCount: m.accessCount || 0,
  createdAt: m.createdAt,
  updatedAt: m.updatedAt,
});

const getOrCreateSession = async (whiteboardId, userId) => {
  const existing = await prisma.boardAiSession.findUnique({
    where: { whiteboardId_userId: { whiteboardId, userId } },
  });
  if (existing) return existing;

  try {
    return await prisma.boardAiSession.create({
      data: {
        sessionId: generateAiSessionId(),
        whiteboardId,
        userId,
      },
    });
  } catch (err) {
    // Handle concurrent creation race safely
    if (err?.code === 'P2002') {
      return prisma.boardAiSession.findUnique({
        where: { whiteboardId_userId: { whiteboardId, userId } },
      });
    }
    throw err;
  }
};

const getRecentMessages = async (sessionId, limit = 10) => {
  const rows = await prisma.boardAiMessage.findMany({
    where: { sessionId },
    orderBy: { createdAt: 'desc' },
    take: Math.min(100, Math.max(1, limit)),
  });
  return rows.reverse();
};

const getRawMemoriesForContext = async (whiteboardId, userId) => {
  const key = memoryCacheKey(whiteboardId, userId);
  const cached = await cacheGet(key);
  if (cached && Array.isArray(cached.boardMemories) && Array.isArray(cached.userMemories)) {
    return cached;
  }

  const now = new Date();
  const [boardMemories, userMemories] = await Promise.all([
    prisma.boardAiMemory.findMany({
      where: {
        scope: 'BOARD',
        whiteboardId,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      orderBy: [{ isPinned: 'desc' }, { importance: 'desc' }, { updatedAt: 'desc' }],
      take: MAX_BOARD_MEMORIES,
    }),
    prisma.boardAiMemory.findMany({
      where: {
        scope: 'USER',
        userId,
        whiteboardId: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      orderBy: [{ isPinned: 'desc' }, { importance: 'desc' }, { updatedAt: 'desc' }],
      take: MAX_USER_MEMORIES,
    }),
  ]);

  const bundle = {
    boardMemories: boardMemories.map(serializeMemory),
    userMemories: userMemories.map(serializeMemory),
  };
  await cacheSet(key, bundle, MEMORY_CACHE_TTL_SEC);
  return bundle;
};

const retrieveRelevantMemories = async ({
  whiteboardId,
  userId,
  query = '',
  scope = 'all',
  boardLimit = 8,
  userLimit = 4,
}) => {
  const { boardMemories, userMemories } = await getRawMemoriesForContext(whiteboardId, userId);
  const queryTokens = tokenize(query);

  const rankedBoard =
    scope === 'user'
      ? []
      : [...boardMemories]
          .map((m) => ({ m, score: scoreMemory(m, queryTokens) }))
          .sort((a, b) => b.score - a.score)
          .slice(0, boardLimit)
          .map((x) => x.m);

  const rankedUser =
    scope === 'board'
      ? []
      : [...userMemories]
          .map((m) => ({ m, score: scoreMemory(m, queryTokens) }))
          .sort((a, b) => b.score - a.score)
          .slice(0, userLimit)
          .map((x) => x.m);

  // Fire-and-forget access counter update (non-blocking)
  const touchedIds = [...rankedBoard, ...rankedUser].map((m) => m.id).filter(Boolean);
  if (touchedIds.length > 0) {
    prisma.boardAiMemory
      .updateMany({
        where: { id: { in: touchedIds } },
        data: { accessCount: { increment: 1 }, lastAccessedAt: new Date() },
      })
      .catch(() => {});
  }

  return { boardMemories: rankedBoard, userMemories: rankedUser };
};

const upsertMemory = async ({
  whiteboardId,
  userId,
  scope = 'BOARD',
  category = 'concept',
  key,
  content,
  tags = [],
  importance = 5,
  isPinned = false,
}) => {
  const cleanScope = String(scope || 'BOARD').toUpperCase() === 'USER' ? 'USER' : 'BOARD';
  const cleanKey = stripControlChars(key || '')
    .toLowerCase()
    .replace(/[^a-z0-9:_-]+/g, '_')
    .slice(0, 80);
  const cleanContent = escapeXmlBoundaries(redactSecrets(stripControlChars(content || '').trim())).slice(
    0,
    280
  );

  if (!cleanKey || cleanKey.length < 2 || !cleanContent || cleanContent.length < 3) {
    throw new Error('Memory key and content are required');
  }
  if (containsSensitiveSecret(cleanContent) || containsSensitiveSecret(cleanKey)) {
    throw new Error('Memory cannot store secrets or credentials');
  }

  const cleanCategory = ['formula', 'variable', 'diagram', 'concept', 'preference'].includes(category)
    ? category
    : 'concept';
  const cleanTags = Array.isArray(tags)
    ? tags
        .slice(0, 6)
        .map((t) => stripControlChars(t).trim().toLowerCase().slice(0, 32))
        .filter(Boolean)
    : [];
  const cleanImportance = Math.min(10, Math.max(1, Math.round(Number(importance) || 5)));
  const targetBoardId = cleanScope === 'BOARD' ? whiteboardId : null;

  // Check for existing duplicate by (scope, whiteboardId, userId, key)
  const existing = await prisma.boardAiMemory.findFirst({
    where: {
      scope: cleanScope,
      whiteboardId: targetBoardId,
      userId,
      key: cleanKey,
    },
  });

  let saved;
  if (existing) {
    saved = await prisma.boardAiMemory.update({
      where: { id: existing.id },
      data: {
        category: cleanCategory,
        content: cleanContent,
        tags: cleanTags,
        importance: cleanImportance,
        isPinned: Boolean(isPinned || existing.isPinned),
        lastAccessedAt: new Date(),
      },
    });
  } else {
    // Enforce capacity cap with LRU / lowest-importance eviction
    const cap = cleanScope === 'BOARD' ? MAX_BOARD_MEMORIES : MAX_USER_MEMORIES;
    const countWhere =
      cleanScope === 'BOARD'
        ? { scope: 'BOARD', whiteboardId: targetBoardId }
        : { scope: 'USER', userId, whiteboardId: null };
    const currentCount = await prisma.boardAiMemory.count({ where: countWhere });

    if (currentCount >= cap) {
      const victim = await prisma.boardAiMemory.findFirst({
        where: { ...countWhere, isPinned: false },
        orderBy: [{ importance: 'asc' }, { lastAccessedAt: 'asc' }, { createdAt: 'asc' }],
      });
      if (victim) {
        await prisma.boardAiMemory.delete({ where: { id: victim.id } });
      }
    }

    saved = await prisma.boardAiMemory.create({
      data: {
        memoryId: generateAiMemoryId(),
        scope: cleanScope,
        whiteboardId: targetBoardId,
        userId,
        category: cleanCategory,
        key: cleanKey,
        content: cleanContent,
        tags: cleanTags,
        importance: cleanImportance,
        isPinned: Boolean(isPinned),
        lastAccessedAt: new Date(),
      },
    });
  }

  if (whiteboardId) {
    await cacheDel(memoryCacheKey(whiteboardId, userId));
  }
  return serializeMemory(saved);
};

const listMemories = async ({ whiteboardId, userId, session = null }) => {
  const { boardMemories, userMemories } = await getRawMemoriesForContext(whiteboardId, userId);
  return {
    boardMemories,
    userMemories,
    runningSummary: session?.runningSummary || null,
  };
};

const deleteMemoryById = async ({ memoryId, whiteboardId, userId, isBoardOwner = false }) => {
  const existing = await prisma.boardAiMemory.findFirst({
    where: {
      OR: [{ id: memoryId }, { memoryId }],
    },
  });
  if (!existing) return { deleted: false };

  const allowed =
    existing.userId === userId || (existing.scope === 'BOARD' && existing.whiteboardId === whiteboardId && isBoardOwner);
  if (!allowed) return { deleted: false, forbidden: true };

  await prisma.boardAiMemory.delete({ where: { id: existing.id } });
  if (whiteboardId) {
    await cacheDel(memoryCacheKey(whiteboardId, userId));
  }
  return { deleted: true, memoryId: existing.memoryId };
};

const clearMemories = async ({ whiteboardId, userId, scope = 'board', isBoardOwner = false }) => {
  const cleanScope = String(scope || 'board').toLowerCase();
  let deletedCount = 0;

  if (cleanScope === 'user') {
    const res = await prisma.boardAiMemory.deleteMany({
      where: { scope: 'USER', userId, whiteboardId: null },
    });
    deletedCount = res.count;
  } else {
    const where = isBoardOwner
      ? { scope: 'BOARD', whiteboardId }
      : { scope: 'BOARD', whiteboardId, userId };
    const res = await prisma.boardAiMemory.deleteMany({ where });
    deletedCount = res.count;
  }

  if (whiteboardId) {
    await cacheDel(memoryCacheKey(whiteboardId, userId));
  }
  return { deletedCount, scope: cleanScope };
};

// Async post-response rolling episodic compaction (never blocks user response)
const scheduleSessionCompaction = (session) => {
  if (!session?.id) return;
  setImmediate(async () => {
    try {
      const cfg = getAnthropicConfig();
      const total = await prisma.boardAiMessage.count({ where: { sessionId: session.id } });
      if (total <= cfg.historyWindow + 4) return;

      const anthropic = getAnthropicClient();
      if (!anthropic) return;

      const allMsgs = await prisma.boardAiMessage.findMany({
        where: { sessionId: session.id },
        orderBy: { createdAt: 'asc' },
      });

      const cutoffIndex = Math.max(0, allMsgs.length - cfg.historyWindow);
      const olderMsgs = allMsgs.slice(0, cutoffIndex);
      if (olderMsgs.length === 0) return;

      const lastOlderId = olderMsgs[olderMsgs.length - 1].messageId;
      if (session.summarizedUpToId === lastOlderId) return;

      const transcript = olderMsgs
        .slice(-16)
        .map((m) => `${m.role}: ${String(m.content || '').slice(0, 400)}`)
        .join('\n');

      const resp = await anthropic.messages.create({
        model: cfg.fastModel,
        max_tokens: 380,
        temperature: 0.1,
        system:
          'Compress prior whiteboard tutoring turns into a concise bullet summary (<= 220 words) capturing key formulas, variable definitions, mistakes corrected, and concepts covered. Plain Markdown only.',
        messages: [
          {
            role: 'user',
            content: [
              session.runningSummary ? `Previous summary:\n${session.runningSummary}\n` : '',
              `New turns to merge:\n${transcript}`,
            ].join('\n'),
          },
        ],
      });

      const summaryText = resp.content
        .filter((b) => b.type === 'text')
        .map((b) => b.text)
        .join('')
        .trim()
        .slice(0, 1500);

      if (summaryText) {
        await prisma.boardAiSession.update({
          where: { id: session.id },
          data: {
            runningSummary: summaryText,
            summarizedUpToId: lastOlderId,
          },
        });
      }
    } catch (err) {
      logger.warn('Background AI session compaction skipped', { error: err.message });
    }
  });
};

module.exports = {
  MAX_BOARD_MEMORIES,
  MAX_USER_MEMORIES,
  getOrCreateSession,
  getRecentMessages,
  retrieveRelevantMemories,
  upsertMemory,
  listMemories,
  deleteMemoryById,
  clearMemories,
  scheduleSessionCompaction,
};
