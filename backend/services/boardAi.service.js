const { prisma } = require('../config/prisma');
const { getAnthropicConfig, isAiConfigured } = require('../config/anthropic');
const { ApiError } = require('../middleware/errorHandler.middleware');
const { generateAiMessageId, generateAiToolRunId } = require('../utils/ids');
const logger = require('../utils/logger');
const {
  validatePrompt,
  validateFocusedText,
  validateScope,
  validateSnapshot,
  sanitizeBoardContext,
} = require('../agent/guardrails');
const memoryService = require('../agent/memory.service');
const { runBoardAgent } = require('../agent/harness');

const SCOPE_TO_ENUM = {
  viewport: 'VIEWPORT',
  selection: 'SELECTION',
  full: 'FULL',
};

const resolveAuthorizedBoard = async (boardIdOrKey, user) => {
  const board = await prisma.whiteboard.findFirst({
    where: {
      OR: [{ id: boardIdOrKey }, { boardId: boardIdOrKey }, { roomId: boardIdOrKey }],
    },
  });

  if (!board) {
    throw new ApiError('Whiteboard not found', 404, 'NOT_FOUND');
  }

  const isOwner = board.ownerId === user.id || String(user.role || '').toLowerCase() === 'admin';
  if (!isOwner && !board.isPublic) {
    throw new ApiError('You do not have permission to access this board', 403, 'AUTH_009');
  }

  const canEdit = isOwner || Boolean(board.allowEditing);
  return { board, isOwner, canEdit };
};

const unpackAssistantExtras = (raw) => {
  if (!raw || typeof raw !== 'object') {
    return { suggestedNote: null, visualDiagrams: [], boardDiagram: null };
  }
  if (raw.__v2) {
    return {
      suggestedNote: raw.suggestedNote || null,
      visualDiagrams: Array.isArray(raw.visualDiagrams) ? raw.visualDiagrams : [],
      boardDiagram: raw.boardDiagram || null,
    };
  }
  return { suggestedNote: raw, visualDiagrams: [], boardDiagram: null };
};

const serializeMessage = (m) => {
  const extras = unpackAssistantExtras(m.suggestedNote);
  return {
    id: m.messageId,
    role: m.role === 'ASSISTANT' ? 'assistant' : 'user',
    content: m.content,
    scope: String(m.scope || 'VIEWPORT').toLowerCase(),
    hadSnapshot: Boolean(m.hadSnapshot),
    boardHash: m.boardHash || null,
    selectedIds: Array.isArray(m.selectedIds) ? m.selectedIds : [],
    suggestedNote: extras.suggestedNote,
    visualDiagrams: extras.visualDiagrams,
    boardDiagram: extras.boardDiagram,
    toolUsage: Array.isArray(m.toolUsage) ? m.toolUsage : [],
    stepsUsed: m.stepsUsed || null,
    sharedWithBoard: Boolean(m.sharedWithBoard),
    model: m.model || null,
    usage:
      m.inputTokens != null || m.outputTokens != null
        ? {
            inputTokens: m.inputTokens || 0,
            outputTokens: m.outputTokens || 0,
            cacheReadInputTokens: m.cacheReadTokens || 0,
          }
        : null,
    latencyMs: m.latencyMs || null,
    createdAt: m.createdAt,
  };
};

const explainBoard = async ({
  boardIdOrKey,
  user,
  body = {},
  onEvent = () => {},
  signal,
  quotaRemaining = null,
}) => {
  const cfg = getAnthropicConfig();
  if (!isAiConfigured()) {
    throw new ApiError(
      'Board AI Agent is not configured (OPENROUTER_API_KEY missing)',
      503,
      'AI_005'
    );
  }

  // Layer 1 Input Guardrails + Board RBAC
  const { board, canEdit } = await resolveAuthorizedBoard(boardIdOrKey, user);
  const prompt = validatePrompt(body.prompt);
  const focusedText = validateFocusedText(body.focusedText);
  const scope = validateScope(body.scope);
  const snapshot = validateSnapshot(body.snapshot, cfg.maxImageBytes);
  const boardHash =
    snapshot?.boardHash ||
    (body.snapshot?.boardHash ? String(body.snapshot.boardHash).slice(0, 64) : null);
  const { sanitized: boardContext, injectionWarning } = sanitizeBoardContext(
    body.boardContext || {},
    board
  );

  const session = await memoryService.getOrCreateSession(board.id, user.id);
  const userMessageId = generateAiMessageId();
  const assistantMessageId = generateAiMessageId();

  onEvent('meta', {
    sessionId: session.sessionId,
    userMessageId,
    assistantMessageId,
    provider: cfg.provider,
    model: cfg.model,
  });

  const result = await runBoardAgent({
    board,
    user,
    canEdit,
    session,
    prompt,
    focusedText,
    scope,
    snapshot,
    boardHash,
    boardContext,
    injectionWarning,
    onEvent,
    signal,
  });

  // Single-transaction persistence of User + Assistant messages + Tool Audit Ledger
  const scopeEnum = SCOPE_TO_ENUM[scope] || 'VIEWPORT';
  await prisma.$transaction(async (tx) => {
    await tx.boardAiMessage.create({
      data: {
        messageId: userMessageId,
        sessionId: session.id,
        role: 'USER',
        content: prompt,
        scope: scopeEnum,
        hadSnapshot: Boolean(result.hadSnapshot),
        boardHash: boardHash || null,
        selectedIds: boardContext.selectedIds || [],
      },
    });

    const packedExtras =
      result.suggestedNote ||
      (result.visualDiagrams && result.visualDiagrams.length > 0) ||
      result.boardDiagram
        ? {
            __v2: true,
            suggestedNote: result.suggestedNote || null,
            visualDiagrams: result.visualDiagrams || [],
            boardDiagram: result.boardDiagram || null,
          }
        : undefined;

    await tx.boardAiMessage.create({
      data: {
        messageId: assistantMessageId,
        sessionId: session.id,
        role: 'ASSISTANT',
        content: result.answer || '',
        scope: scopeEnum,
        hadSnapshot: false,
        suggestedNote: packedExtras,
        toolUsage: result.toolUsage || [],
        stepsUsed: result.stepsUsed,
        model: result.model,
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
        cacheReadTokens: result.usage.cacheReadInputTokens,
        latencyMs: result.latencyMs,
      },
    });

    if (Array.isArray(result.toolRunRecords) && result.toolRunRecords.length > 0) {
      await tx.boardAiToolRun.createMany({
        data: result.toolRunRecords.map((rec) => ({
          toolRunId: generateAiToolRunId(),
          sessionId: session.id,
          messageId: assistantMessageId,
          stepIndex: rec.stepIndex,
          toolName: rec.toolName,
          status: rec.status,
          guardCode: rec.guardCode || null,
          argsMeta: rec.argsMeta || undefined,
          durationMs: rec.durationMs || 0,
        })),
      });
    }

    if (boardHash) {
      await tx.boardAiSession.update({
        where: { id: session.id },
        data: { lastBoardHash: boardHash },
      });
    }
  });

  // Schedule non-blocking episodic compaction after turn completes
  memoryService.scheduleSessionCompaction(session);

  logger.info('Board AI explanation completed', {
    boardId: board.boardId,
    userId: user.id,
    provider: result.provider,
    model: result.model,
    scope,
    hadSnapshot: result.hadSnapshot,
    stepsUsed: result.stepsUsed,
    toolCount: result.toolUsage.length,
    inputTokens: result.usage.inputTokens,
    outputTokens: result.usage.outputTokens,
    cacheReadTokens: result.usage.cacheReadInputTokens,
    latencyMs: result.latencyMs,
  });

  return {
    sessionId: session.sessionId,
    userMessageId,
    messageId: assistantMessageId,
    provider: result.provider,
    model: result.model,
    answer: result.answer,
    visualDiagrams: result.visualDiagrams,
    boardDiagram: result.boardDiagram,
    suggestedNote: result.suggestedNote,
    highlightedIds: result.highlightedIds,
    stepsUsed: result.stepsUsed,
    toolUsage: result.toolUsage,
    guardNotices: result.guardNotices,
    usage: result.usage,
    latencyMs: result.latencyMs,
    quotaRemaining,
  };
};

const getHistory = async (boardIdOrKey, user, { limit = 30 } = {}) => {
  const { board } = await resolveAuthorizedBoard(boardIdOrKey, user);
  const session = await prisma.boardAiSession.findUnique({
    where: { whiteboardId_userId: { whiteboardId: board.id, userId: user.id } },
  });

  if (!session) {
    return { sessionId: null, messages: [], runningSummary: null };
  }

  const messages = await memoryService.getRecentMessages(
    session.id,
    Math.min(100, Math.max(1, Number(limit) || 30))
  );

  return {
    sessionId: session.sessionId,
    runningSummary: session.runningSummary || null,
    messages: messages.map(serializeMessage),
  };
};

const clearHistory = async (boardIdOrKey, user) => {
  const { board } = await resolveAuthorizedBoard(boardIdOrKey, user);
  const session = await prisma.boardAiSession.findUnique({
    where: { whiteboardId_userId: { whiteboardId: board.id, userId: user.id } },
  });

  if (!session) {
    return { boardId: board.boardId, deletedCount: 0 };
  }

  const [msgRes] = await prisma.$transaction([
    prisma.boardAiMessage.deleteMany({ where: { sessionId: session.id } }),
    prisma.boardAiSession.update({
      where: { id: session.id },
      data: { runningSummary: null, summarizedUpToId: null, lastBoardHash: null },
    }),
  ]);

  return { boardId: board.boardId, deletedCount: msgRes.count };
};

const getMemories = async (boardIdOrKey, user) => {
  const { board } = await resolveAuthorizedBoard(boardIdOrKey, user);
  const session = await prisma.boardAiSession.findUnique({
    where: { whiteboardId_userId: { whiteboardId: board.id, userId: user.id } },
  });
  return memoryService.listMemories({ whiteboardId: board.id, userId: user.id, session });
};

const createMemory = async (boardIdOrKey, user, body = {}) => {
  const { board } = await resolveAuthorizedBoard(boardIdOrKey, user);
  try {
    return await memoryService.upsertMemory({
      whiteboardId: board.id,
      userId: user.id,
      scope: body.scope || 'BOARD',
      category: body.category || 'concept',
      key: body.key || `note:${Date.now()}`,
      content: body.content,
      tags: body.tags || [],
      importance: body.importance || 7,
      isPinned: Boolean(body.isPinned ?? true),
    });
  } catch (err) {
    throw new ApiError(err.message || 'Invalid memory payload', 400, 'GUARD_008');
  }
};

const deleteMemory = async (boardIdOrKey, user, memoryId) => {
  const { board, isOwner } = await resolveAuthorizedBoard(boardIdOrKey, user);
  const res = await memoryService.deleteMemoryById({
    memoryId,
    whiteboardId: board.id,
    userId: user.id,
    isBoardOwner: isOwner,
  });
  if (res.forbidden) {
    throw new ApiError('You do not have permission to delete this memory', 403, 'AUTH_009');
  }
  if (!res.deleted) {
    throw new ApiError('Memory item not found', 404, 'NOT_FOUND');
  }
  return res;
};

const clearMemories = async (boardIdOrKey, user, { scope = 'board' } = {}) => {
  const { board, isOwner } = await resolveAuthorizedBoard(boardIdOrKey, user);
  return memoryService.clearMemories({
    whiteboardId: board.id,
    userId: user.id,
    scope,
    isBoardOwner: isOwner,
  });
};

module.exports = {
  resolveAuthorizedBoard,
  explainBoard,
  getHistory,
  clearHistory,
  getMemories,
  createMemory,
  deleteMemory,
  clearMemories,
};
