const { prisma } = require('../config/prisma');
const { ApiError } = require('../middleware/errorHandler.middleware');
const { generateStreamId, generateStreamKey, generateRecordingId } = require('../utils/ids');
const { serializeStream } = require('../utils/serializers');
const { buildPagination } = require('../utils/response');
const { sanitizeString } = require('../utils/validators');
const analyticsService = require('./analytics.service');

// In-memory live viewer tracking per streamId (updated by Socket.io & API)
const liveViewersMap = new Map(); // streamId -> Map<userId, { userId, username, displayName, avatarUrl, joinedAt }>

const findStreamOrThrow = async (streamId) => {
  const stream = await prisma.stream.findFirst({
    where: {
      OR: [{ id: streamId }, { streamId }],
    },
    include: {
      streamer: true,
      recording: true,
    },
  });

  if (!stream) {
    throw new ApiError('Stream not found', 404, 'STREAM_001');
  }
  return stream;
};

const addStreamViewer = async (streamId, viewer) => {
  if (!liveViewersMap.has(streamId)) {
    liveViewersMap.set(streamId, new Map());
  }
  const viewers = liveViewersMap.get(streamId);
  const isNew = !viewers.has(viewer.userId);
  viewers.set(viewer.userId, { ...viewer, joinedAt: new Date().toISOString() });

  const count = viewers.size;
  const stream = await prisma.stream.findFirst({
    where: { OR: [{ id: streamId }, { streamId }] },
    select: { id: true, peakViewers: true },
  });

  if (stream) {
    await prisma.stream
      .update({
        where: { id: stream.id },
        data: {
          concurrentViewers: count,
          peakViewers: Math.max(stream.peakViewers, count),
          ...(isNew ? { totalViewers: { increment: 1 } } : {}),
        },
      })
      .catch(() => {});
  }

  return count;
};

const removeStreamViewer = async (streamId, userId) => {
  const viewers = liveViewersMap.get(streamId);
  if (!viewers) return 0;
  viewers.delete(userId);
  const count = viewers.size;

  const stream = await prisma.stream.findFirst({
    where: { OR: [{ id: streamId }, { streamId }] },
    select: { id: true },
  });

  if (stream) {
    await prisma.stream
      .update({
        where: { id: stream.id },
        data: { concurrentViewers: count },
      })
      .catch(() => {});
  }

  return count;
};

const startStream = async (streamerId, body) => {
  const title = sanitizeString(body.title, 200);
  if (!title) {
    throw new ApiError('Stream title is required', 400, 'VALIDATION_001');
  }

  const category = sanitizeString(body.category || 'just-chatting', 50).toLowerCase();
  const description = body.description ? sanitizeString(body.description, 2000) : '';
  const tags = Array.isArray(body.tags)
    ? body.tags.map((t) => sanitizeString(String(t), 30)).filter(Boolean).slice(0, 10)
    : [];
  const resolution = ['480p', '720p', '1080p', '1440p', '4k'].includes(body.resolution)
    ? body.resolution
    : '1080p';

  const streamCode = generateStreamId();
  const streamKey = generateStreamKey();
  const now = new Date();

  const stream = await prisma.$transaction(async (tx) => {
    let recordingId = null;
    if (body.recordStream) {
      const recCode = generateRecordingId();
      const baseUrl = process.env.CDN_URL || `http://${process.env.HOST || 'localhost'}:${process.env.PORT || 5000}`;
      const rec = await tx.recording.create({
        data: {
          recordingId: recCode,
          sourceType: 'STREAM',
          sourceId: streamCode,
          ownerId: streamerId,
          title: `${title} - VOD`,
          isPublic: body.isPublic !== false,
          fileInfo: {
            format: 'mp4',
            url: `${baseUrl}/uploads/vods/${streamCode}.mp4`,
            status: 'recording',
          },
        },
      });
      recordingId = rec.id;
    }

    const created = await tx.stream.create({
      data: {
        streamId: streamCode,
        streamKey,
        streamerId,
        title,
        description,
        category,
        tags,
        thumbnailUrl: body.thumbnail || body.thumbnailUrl || null,
        status: 'ACTIVE',
        startTime: now,
        recordingId,
        isPublic: body.isPublic !== false,
        isPrivate: body.isPublic === false,
        allowChat: body.allowChat !== false,
        allowDonations: body.allowDonations !== false,
        resolution,
        bitratekbps: Number(body.bitrate) || 4500,
        frameRate: Number(body.frameRate) || 60,
      },
      include: { streamer: true },
    });

    await tx.user.update({
      where: { id: streamerId },
      data: { totalStreams: { increment: 1 } },
    });

    return created;
  });

  analyticsService.trackEvent({
    eventType: 'STREAM_STARTED',
    userId: streamerId,
    metadata: { streamId: stream.streamId, category },
  });

  return serializeStream(stream, true);
};

const endStream = async (streamId, userId, isAdmin = false) => {
  const stream = await findStreamOrThrow(streamId);
  if (stream.streamerId !== userId && !isAdmin) {
    throw new ApiError('Only the streamer can end this stream', 403, 'AUTH_009');
  }

  if (stream.status === 'ENDED') {
    throw new ApiError('Stream has already ended', 400, 'STREAM_002');
  }

  const endTime = new Date();
  const durationSeconds = stream.startTime
    ? Math.max(0, Math.round((endTime.getTime() - new Date(stream.startTime).getTime()) / 1000))
    : 0;
  const durationHours = Number((durationSeconds / 3600).toFixed(2));

  const updated = await prisma.$transaction(async (tx) => {
    if (stream.recordingId) {
      await tx.recording.update({
        where: { id: stream.recordingId },
        data: {
          stoppedAt: endTime,
          durationSeconds,
          fileInfo: {
            ...(stream.recording?.fileInfo || {}),
            status: 'ready',
          },
        },
      });
    }

    await tx.user.update({
      where: { id: stream.streamerId },
      data: {
        totalHoursStreamed: { increment: durationHours },
      },
    });

    return tx.stream.update({
      where: { id: stream.id },
      data: {
        status: 'ENDED',
        endTime,
        durationSeconds,
        concurrentViewers: 0,
      },
      include: { streamer: true, recording: true },
    });
  });

  liveViewersMap.delete(stream.streamId);
  liveViewersMap.delete(stream.id);

  analyticsService.trackEvent({
    eventType: 'STREAM_ENDED',
    userId,
    metadata: { streamId: stream.streamId, durationSeconds, totalViewers: updated.totalViewers },
  });

  return {
    ...serializeStream(updated, false),
    vodUrl: updated.recording?.fileInfo?.url || null,
  };
};

const getStreamDetails = async (streamId, requesterId = null) => {
  const stream = await findStreamOrThrow(streamId);
  const isOwner = requesterId && stream.streamerId === requesterId;
  return serializeStream(stream, isOwner);
};

const updateStream = async (streamId, userId, body, isAdmin = false) => {
  const stream = await findStreamOrThrow(streamId);
  if (stream.streamerId !== userId && !isAdmin) {
    throw new ApiError('Only the streamer can update this stream', 403, 'AUTH_009');
  }

  const data = {};
  if (body.title !== undefined) data.title = sanitizeString(body.title, 200);
  if (body.description !== undefined) data.description = sanitizeString(body.description, 2000);
  if (body.category !== undefined) data.category = sanitizeString(body.category, 50).toLowerCase();
  if (Array.isArray(body.tags)) {
    data.tags = body.tags.map((t) => sanitizeString(String(t), 30)).filter(Boolean).slice(0, 10);
  }
  if (body.thumbnail !== undefined || body.thumbnailUrl !== undefined) {
    data.thumbnailUrl = body.thumbnail ?? body.thumbnailUrl;
  }
  if (typeof body.isPublic === 'boolean') {
    data.isPublic = body.isPublic;
    data.isPrivate = !body.isPublic;
  }
  if (typeof body.allowChat === 'boolean') data.allowChat = body.allowChat;

  const updated = await prisma.stream.update({
    where: { id: stream.id },
    data,
    include: { streamer: true },
  });

  return serializeStream(updated, true);
};

const getLiveStreams = async ({ category = null, search = null, q = null, sort = '-viewers', page = 1, limit = 20, status = 'ACTIVE' } = {}) => {
  const take = Math.min(100, Math.max(1, Number(limit) || 20));
  const currentPage = Math.max(1, Number(page) || 1);
  const query = String(search || q || '').trim();

  const where = {
    isPublic: true,
    ...(status && status !== 'ALL' ? { status: String(status).toUpperCase() } : {}),
    ...(category && category !== 'all' ? { category: String(category).toLowerCase() } : {}),
    ...(query
      ? {
          OR: [
            { title: { contains: query, mode: 'insensitive' } },
            { description: { contains: query, mode: 'insensitive' } },
            { streamer: { username: { contains: query, mode: 'insensitive' } } },
            { streamer: { displayName: { contains: query, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };

  let orderBy = [{ concurrentViewers: 'desc' }, { createdAt: 'desc' }];
  if (sort === 'new' || sort === '-createdAt') {
    orderBy = [{ createdAt: 'desc' }];
  } else if (sort === 'trending') {
    orderBy = [{ concurrentViewers: 'desc' }, { totalViewers: 'desc' }];
  }

  const [streams, totalItems] = await Promise.all([
    prisma.stream.findMany({
      where,
      include: { streamer: true },
      orderBy,
      skip: (currentPage - 1) * take,
      take,
    }),
    prisma.stream.count({ where }),
  ]);

  return {
    streams: streams.map((s) => serializeStream(s, false)),
    pagination: buildPagination({ page: currentPage, limit: take, totalItems }),
  };
};

const getStreamVOD = async (streamId) => {
  const stream = await findStreamOrThrow(streamId);
  if (!stream.recording) {
    throw new ApiError('No VOD recording available for this stream', 404, 'NOT_FOUND');
  }

  await prisma.recording.update({
    where: { id: stream.recording.id },
    data: { views: { increment: 1 } },
  });

  return {
    streamId: stream.streamId,
    recordingId: stream.recording.recordingId,
    title: stream.recording.title || `${stream.title} - VOD`,
    duration: stream.recording.durationSeconds || stream.durationSeconds || 0,
    url: stream.recording.fileInfo?.url || null,
    uploadedAt: stream.recording.stoppedAt || stream.recording.createdAt,
    views: stream.recording.views + 1,
    quality: stream.resolution,
  };
};

const getStreamAnalytics = async (streamId, userId, isAdmin = false) => {
  const stream = await findStreamOrThrow(streamId);
  if (stream.streamerId !== userId && !isAdmin) {
    throw new ApiError('Only the streamer can view detailed analytics', 403, 'AUTH_009');
  }

  const totalWatchTime = stream.totalViewers * (stream.averageWatchTimeMinutes || 15);

  return {
    streamId: stream.streamId,
    peakViewers: stream.peakViewers,
    totalViewers: stream.totalViewers,
    avgViewers: stream.concurrentViewers,
    duration: stream.durationSeconds,
    likes: stream.reactions,
    comments: stream.chatMessages,
    overview: {
      totalViewers: stream.totalViewers,
      concurrentViewers: stream.concurrentViewers,
      peakViewers: stream.peakViewers,
      avgWatchTime: stream.averageWatchTimeMinutes,
      totalWatchTime,
    },
    engagement: {
      chatMessages: stream.chatMessages,
      reactions: stream.reactions,
      subscriptions: stream.subscriptions,
      donations: {
        count: stream.donationsCount,
        total: Number(stream.donationsTotal || 0),
      },
    },
    trafficSources: stream.trafficSources || {},
  };
};

const getStreamViewers = async (streamId) => {
  const stream = await findStreamOrThrow(streamId);
  const viewersMap = liveViewersMap.get(stream.streamId) || liveViewersMap.get(stream.id);
  const viewers = viewersMap ? Array.from(viewersMap.values()) : [];

  return {
    streamId: stream.streamId,
    totalViewers: Math.max(stream.concurrentViewers, viewers.length),
    current: Math.max(stream.concurrentViewers, viewers.length),
    viewers,
    list: viewers,
  };
};

const startStreamRecording = async (streamId, userId) => {
  const stream = await findStreamOrThrow(streamId);
  if (stream.streamerId !== userId) {
    throw new ApiError('Only the streamer can start recording', 403, 'AUTH_009');
  }

  if (stream.recordingId && stream.recording) {
    return {
      streamId: stream.streamId,
      recordingId: stream.recording.recordingId,
      recordingStarted: true,
    };
  }

  const recCode = generateRecordingId();
  const baseUrl = process.env.CDN_URL || `http://${process.env.HOST || 'localhost'}:${process.env.PORT || 5000}`;

  const rec = await prisma.$transaction(async (tx) => {
    const created = await tx.recording.create({
      data: {
        recordingId: recCode,
        sourceType: 'STREAM',
        sourceId: stream.streamId,
        ownerId: userId,
        title: `${stream.title} - Recording`,
        isPublic: stream.isPublic,
        fileInfo: {
          format: 'mp4',
          url: `${baseUrl}/uploads/vods/${stream.streamId}.mp4`,
          status: 'recording',
        },
      },
    });

    await tx.stream.update({
      where: { id: stream.id },
      data: { recordingId: created.id },
    });

    return created;
  });

  return {
    streamId: stream.streamId,
    recordingId: rec.recordingId,
    recordingStarted: true,
  };
};

const scheduleStream = async (streamerId, body) => {
  const title = sanitizeString(body.title, 200);
  if (!title || !body.scheduledTime) {
    throw new ApiError('Title and scheduledTime are required', 400, 'VALIDATION_001');
  }

  const scheduledDate = new Date(body.scheduledTime);
  if (Number.isNaN(scheduledDate.getTime())) {
    throw new ApiError('Invalid scheduledTime date format', 400, 'VALIDATION_008');
  }

  const stream = await prisma.stream.create({
    data: {
      streamId: generateStreamId(),
      streamKey: generateStreamKey(),
      streamerId,
      title,
      description: body.description ? sanitizeString(body.description, 2000) : '',
      category: sanitizeString(body.category || 'just-chatting', 50).toLowerCase(),
      tags: Array.isArray(body.tags) ? body.tags.slice(0, 10) : [],
      thumbnailUrl: body.thumbnail || body.thumbnailUrl || null,
      status: 'SCHEDULED',
      scheduledTime: scheduledDate,
      isPublic: body.isPublic !== false,
    },
    include: { streamer: true },
  });

  return serializeStream(stream, true);
};

const likeStream = async (streamId) => {
  const stream = await findStreamOrThrow(streamId);
  const updated = await prisma.stream.update({
    where: { id: stream.id },
    data: { reactions: { increment: 1 } },
  });
  return {
    streamId: updated.streamId,
    liked: true,
    reactions: updated.reactions,
  };
};

const addStreamComment = async (streamId, user, text) => {
  const stream = await findStreamOrThrow(streamId);
  if (!stream.allowChat) {
    throw new ApiError('Chat is disabled for this stream', 403, 'AUTH_009');
  }

  const cleanText = sanitizeString(text, 500);
  if (!cleanText) {
    throw new ApiError('Comment text is required', 400, 'VALIDATION_001');
  }

  await prisma.stream.update({
    where: { id: stream.id },
    data: { chatMessages: { increment: 1 } },
  });

  return {
    id: `cmt_${Date.now()}`,
    streamId: stream.streamId,
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
    text: cleanText,
    createdAt: new Date().toISOString(),
  };
};

const raidChannel = async (streamId, userId, targetChannelId) => {
  const stream = await findStreamOrThrow(streamId);
  if (stream.streamerId !== userId) {
    throw new ApiError('Only the streamer can initiate a raid', 403, 'AUTH_009');
  }
  const target = await findStreamOrThrow(targetChannelId);
  if (target.status !== 'ACTIVE') {
    throw new ApiError('Target stream is not currently live', 400, 'STREAM_002');
  }

  return {
    fromStreamId: stream.streamId,
    toStreamId: target.streamId,
    raidersCount: stream.concurrentViewers,
    raidedAt: new Date().toISOString(),
  };
};

module.exports = {
  startStream,
  endStream,
  getStreamDetails,
  updateStream,
  getLiveStreams,
  getStreamVOD,
  getStreamAnalytics,
  getStreamViewers,
  startStreamRecording,
  scheduleStream,
  likeStream,
  addStreamComment,
  raidChannel,
  addStreamViewer,
  removeStreamViewer,
};
