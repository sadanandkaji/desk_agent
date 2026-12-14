const { prisma } = require('../config/prisma');
const { ApiError } = require('../middleware/errorHandler.middleware');
const { generateCallId, generateRecordingId } = require('../utils/ids');
const { serializeCall } = require('../utils/serializers');
const { buildPagination } = require('../utils/response');
const notificationService = require('./notification.service');
const analyticsService = require('./analytics.service');

const RING_TIMEOUT_MS = Number(process.env.CALL_RING_TIMEOUT_MS) || 2 * 60 * 1000; // 2 minutes
const ringTimers = new Map();
let ioInstance = null;

const setSocketIO = (io) => {
  ioInstance = io;
};

const clearRingTimeout = (callId) => {
  const timer = ringTimers.get(callId);
  if (timer) {
    clearTimeout(timer);
    ringTimers.delete(callId);
  }
};

const expireStaleRingingCalls = async () => {
  try {
    const cutoff = new Date(Date.now() - RING_TIMEOUT_MS);
    const stale = await prisma.call.findMany({
      where: { status: 'RINGING', createdAt: { lt: cutoff } },
      select: { id: true, callId: true, initiatorId: true, recipientId: true },
    });

    if (stale.length === 0) return 0;

    const now = new Date();
    const ids = stale.map((c) => c.id);
    await prisma.$transaction([
      prisma.call.updateMany({
        where: { id: { in: ids }, status: 'RINGING' },
        data: {
          status: 'NO_ANSWER',
          endTime: now,
          failureReason: 'No answer (timed out after 2 minutes)',
          failureCode: 'CALL_004',
        },
      }),
      prisma.callParticipant.updateMany({
        where: { callId: { in: ids }, leftAt: null },
        data: { status: 'LEFT', leftAt: now },
      }),
    ]);

    stale.forEach((c) => {
      clearRingTimeout(c.callId);
      if (ioInstance) {
        const payload = { callId: c.callId, reason: 'no_answer', message: 'Call timed out after 2 minutes' };
        ioInstance.to(`user:${c.initiatorId}`).emit('call:timeout', payload);
        if (c.recipientId) {
          ioInstance.to(`user:${c.recipientId}`).emit('call:timeout', payload);
          ioInstance.to(`user:${c.recipientId}`).emit('call:ended', { callId: c.callId, duration: 0, reason: 'no_answer' });
        }
        ioInstance.to(`call:${c.callId}`).emit('call:timeout', payload);
      }
    });

    return stale.length;
  } catch {
    return 0;
  }
};

const scheduleRingTimeout = (call) => {
  clearRingTimeout(call.callId);

  const timer = setTimeout(async () => {
    ringTimers.delete(call.callId);
    try {
      const current = await prisma.call.findUnique({
        where: { id: call.id },
        select: { id: true, callId: true, status: true, initiatorId: true, recipientId: true },
      });

      if (!current || current.status !== 'RINGING') return;

      const now = new Date();
      await prisma.$transaction([
        prisma.call.update({
          where: { id: current.id },
          data: {
            status: 'NO_ANSWER',
            endTime: now,
            failureReason: 'No answer (timed out after 2 minutes)',
            failureCode: 'CALL_004',
          },
        }),
        prisma.callParticipant.updateMany({
          where: { callId: current.id, leftAt: null },
          data: { status: 'LEFT', leftAt: now },
        }),
      ]);

      if (ioInstance) {
        const payload = {
          callId: current.callId,
          reason: 'no_answer',
          message: 'No answer — call timed out after 2 minutes',
        };
        ioInstance.to(`user:${current.initiatorId}`).emit('call:timeout', payload);
        if (current.recipientId) {
          ioInstance.to(`user:${current.recipientId}`).emit('call:timeout', payload);
          ioInstance.to(`user:${current.recipientId}`).emit('call:ended', {
            callId: current.callId,
            duration: 0,
            reason: 'no_answer',
          });
        }
        ioInstance.to(`call:${current.callId}`).emit('call:timeout', payload);
      }
    } catch {
      // ignore timeout cleanup error
    }
  }, RING_TIMEOUT_MS);

  if (typeof timer.unref === 'function') {
    timer.unref();
  }
  ringTimers.set(call.callId, timer);
};

const getIceServers = () => {
  const servers = [
    { urls: [process.env.STUN_SERVER_URL || 'stun:stun.l.google.com:19302'] },
  ];
  if (process.env.TURN_SERVER_URL) {
    servers.push({
      urls: [process.env.TURN_SERVER_URL],
      username: process.env.TURN_USERNAME || undefined,
      credential: process.env.TURN_PASSWORD || undefined,
    });
  }
  return servers;
};

const findCallOrThrow = async (callId) => {
  const call = await prisma.call.findFirst({
    where: {
      OR: [{ id: callId }, { callId }],
    },
    include: {
      initiator: true,
      recipient: true,
      participants: { include: { user: true } },
      recording: true,
    },
  });

  if (!call) {
    throw new ApiError('Call not found', 404, 'CALL_010');
  }
  return call;
};

const assertCallParticipant = (call, userId) => {
  const isMember =
    call.initiatorId === userId ||
    call.recipientId === userId ||
    (call.participants || []).some((p) => p.userId === userId);
  if (!isMember) {
    throw new ApiError('Not authorized to access this call', 403, 'CALL_006');
  }
};

const initiateCall = async (initiatorId, { recipientId, callType = 'one-to-one', title = null }) => {
  if (!recipientId) {
    throw new ApiError('Recipient ID is required', 400, 'VALIDATION_001');
  }

  const recipient = await prisma.user.findFirst({
    where: {
      isDeleted: false,
      OR: [{ id: recipientId }, { username: recipientId }],
    },
  });

  if (!recipient) {
    throw new ApiError('Recipient user not found', 404, 'CALL_001');
  }

  if (recipient.id === initiatorId) {
    throw new ApiError('Cannot call yourself', 400, 'VALIDATION_ERROR');
  }

  // Expire any stale ringing calls (> 2 min) before checking for active/ringing duplicates
  await expireStaleRingingCalls();

  // Block duplicate calls if already ringing or in an active call with the same person
  const existingCall = await prisma.call.findFirst({
    where: {
      status: { in: ['PENDING', 'RINGING', 'ACTIVE', 'ON_HOLD'] },
      OR: [
        { initiatorId, recipientId: recipient.id },
        { initiatorId: recipient.id, recipientId: initiatorId },
      ],
    },
  });

  if (existingCall) {
    const msg =
      existingCall.status === 'ACTIVE' || existingCall.status === 'ON_HOLD'
        ? `You are already on an active call with ${recipient.displayName}`
        : `A call with ${recipient.displayName} is already ringing`;
    throw new ApiError(msg, 409, 'CALL_011');
  }

  const normalizedType = String(callType).toUpperCase().replace('-', '_') === 'GROUP' ? 'GROUP' : 'ONE_TO_ONE';

  const call = await prisma.$transaction(async (tx) => {
    const created = await tx.call.create({
      data: {
        callId: generateCallId(),
        title,
        initiatorId,
        recipientId: recipient.id,
        type: normalizedType,
        status: 'RINGING',
        startTime: new Date(),
        participants: {
          create: [
            { userId: initiatorId, status: 'ACTIVE', joinedAt: new Date() },
            { userId: recipient.id, status: 'INVITED' },
          ],
        },
      },
      include: {
        initiator: true,
        recipient: true,
        participants: { include: { user: true } },
      },
    });

    await tx.user.update({
      where: { id: initiatorId },
      data: { totalCalls: { increment: 1 } },
    });

    return created;
  });

  notificationService
    .createNotification({
      recipientId: recipient.id,
      type: 'INCOMING_CALL',
      title: 'Incoming Video Call',
      message: `${call.initiator.displayName} is calling you.`,
      priority: 'HIGH',
      sender: call.initiator,
      relatedEntity: { type: 'call', id: call.callId },
    })
    .catch(() => {});

  analyticsService.trackEvent({
    eventType: 'CALL_INITIATED',
    userId: initiatorId,
    metadata: { callId: call.callId, type: normalizedType },
  });

  // Auto-stop call if not picked up within 2 minutes
  scheduleRingTimeout(call);

  return {
    ...serializeCall(call, initiatorId),
    signalingServer: process.env.SIGNALING_URL || `ws://${process.env.HOST || 'localhost'}:${process.env.PORT || 5000}`,
    iceServers: getIceServers(),
  };
};

const acceptCall = async (callId, userId) => {
  const call = await findCallOrThrow(callId);
  assertCallParticipant(call, userId);

  if (['ENDED', 'FAILED', 'CANCELLED', 'REJECTED', 'NO_ANSWER'].includes(call.status)) {
    throw new ApiError('Call has already ended', 400, 'CALL_003');
  }

  clearRingTimeout(call.callId);

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    await tx.callParticipant.upsert({
      where: { callId_userId: { callId: call.id, userId } },
      update: { status: 'ACTIVE', joinedAt: now },
      create: { callId: call.id, userId, status: 'ACTIVE', joinedAt: now },
    });

    return tx.call.update({
      where: { id: call.id },
      data: {
        status: 'ACTIVE',
        startTime: call.status === 'RINGING' || call.status === 'PENDING' ? now : call.startTime,
      },
      include: {
        initiator: true,
        recipient: true,
        participants: { include: { user: true } },
      },
    });
  });

  return {
    ...serializeCall(updated, userId),
    iceCandidates: getIceServers(),
    iceServers: getIceServers(),
  };
};

const rejectCall = async (callId, userId, { reason = 'busy' } = {}) => {
  const call = await findCallOrThrow(callId);
  assertCallParticipant(call, userId);

  if (['ENDED', 'REJECTED', 'CANCELLED', 'NO_ANSWER'].includes(call.status)) {
    throw new ApiError('Call has already ended', 400, 'CALL_003');
  }

  clearRingTimeout(call.callId);

  const now = new Date();
  if (call.type === 'GROUP') {
    await prisma.callParticipant.updateMany({
      where: { callId: call.id, userId },
      data: { status: 'DECLINED', leftAt: now },
    });
    return {
      ...serializeCall(call, userId),
      rejectedAt: now.toISOString(),
      reason,
    };
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.callParticipant.updateMany({
      where: { callId: call.id, userId },
      data: { status: 'DECLINED', leftAt: now },
    });

    return tx.call.update({
      where: { id: call.id },
      data: {
        status: 'REJECTED',
        endTime: now,
        failureReason: String(reason).slice(0, 255),
      },
      include: { initiator: true, recipient: true },
    });
  });

  return {
    ...serializeCall(updated, userId),
    rejectedAt: now.toISOString(),
    reason,
  };
};

const endCall = async (callId, userId, { quality = null, screenShared = undefined, leaveOnly = false } = {}) => {
  const call = await findCallOrThrow(callId);
  assertCallParticipant(call, userId);

  if (call.status === 'ENDED' || call.status === 'NO_ANSWER') {
    clearRingTimeout(call.callId);
    return serializeCall(call, userId);
  }

  const endTime = new Date();

  // For group calls, allow a participant to leave without ending the call for everyone else
  if (call.type === 'GROUP' && leaveOnly) {
    await prisma.callParticipant.updateMany({
      where: { callId: call.id, userId },
      data: { status: 'LEFT', leftAt: endTime },
    });

    const remainingActive = await prisma.callParticipant.count({
      where: { callId: call.id, status: 'ACTIVE' },
    });

    if (remainingActive > 0) {
      const refreshed = await findCallOrThrow(call.id);
      return { ...serializeCall(refreshed, userId), leftOnly: true };
    }
  }

  clearRingTimeout(call.callId);
  const durationSeconds = call.startTime
    ? Math.max(0, Math.round((endTime.getTime() - new Date(call.startTime).getTime()) / 1000))
    : 0;

  const updateData = {
    status: 'ENDED',
    endTime,
    durationSeconds,
    isRecording: false,
  };

  if (typeof screenShared === 'boolean') {
    updateData.screenShared = screenShared;
  }

  if (quality && typeof quality === 'object') {
    const audio = quality.audioScore ?? quality.audioQualityScore;
    const video = quality.videoScore ?? quality.videoQualityScore;
    if (audio !== undefined) updateData.audioQualityScore = Number(audio);
    if (video !== undefined) updateData.videoQualityScore = Number(video);
    if (audio !== undefined && video !== undefined) {
      updateData.overallQualityScore = Number(((Number(audio) + Number(video)) / 2).toFixed(1));
    }
    if (quality.latency !== undefined || quality.averageLatency !== undefined) {
      updateData.averageLatencyMs = Number(quality.latency ?? quality.averageLatency);
    }
    if (quality.packetLoss !== undefined) {
      updateData.packetLossPercentage = Number(quality.packetLoss);
    }
    if (quality.jitter !== undefined) {
      updateData.jitterMs = Number(quality.jitter);
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.callParticipant.updateMany({
      where: { callId: call.id, leftAt: null },
      data: { status: 'LEFT', leftAt: endTime },
    });

    if (call.recordingId && call.isRecording) {
      await tx.recording.update({
        where: { id: call.recordingId },
        data: { stoppedAt: endTime, durationSeconds },
      });
    }

    return tx.call.update({
      where: { id: call.id },
      data: updateData,
      include: { initiator: true, recipient: true, participants: { include: { user: true } } },
    });
  });

  analyticsService.trackEvent({
    eventType: 'CALL_ENDED',
    userId,
    metadata: { callId: call.callId, durationSeconds },
  });

  return serializeCall(updated, userId);
};

const getCallDetails = async (callId, userId) => {
  const call = await findCallOrThrow(callId);
  assertCallParticipant(call, userId);
  return serializeCall(call, userId);
};

const getCallHistory = async (userId, { page = 1, limit = 20, offset = null, status = null, startDate = null, endDate = null } = {}) => {
  await expireStaleRingingCalls();
  const take = Math.min(100, Math.max(1, Number(limit) || 20));
  const currentPage = Math.max(1, Number(page) || 1);
  const skip = offset !== null && offset !== undefined ? Math.max(0, Number(offset)) : (currentPage - 1) * take;

  const where = {
    OR: [
      { initiatorId: userId },
      { recipientId: userId },
      { participants: { some: { userId } } },
    ],
  };

  if (status && status !== 'all') {
    const mapped = {
      completed: 'ENDED',
      ended: 'ENDED',
      missed: 'NO_ANSWER',
      ongoing: 'ACTIVE',
      active: 'ACTIVE',
      rejected: 'REJECTED',
      ringing: 'RINGING',
    }[String(status).toLowerCase()];
    if (mapped) {
      where.status = mapped;
    }
  }

  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) where.createdAt.gte = new Date(startDate);
    if (endDate) where.createdAt.lte = new Date(endDate);
  }

  const [calls, totalItems] = await Promise.all([
    prisma.call.findMany({
      where,
      include: {
        initiator: true,
        recipient: true,
        participants: { include: { user: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.call.count({ where }),
  ]);

  return {
    calls: calls.map((c) => serializeCall(c, userId)),
    pagination: buildPagination({ page: currentPage, limit: take, totalItems }),
  };
};

const startRecording = async (callId, userId) => {
  const call = await findCallOrThrow(callId);
  assertCallParticipant(call, userId);

  if (['ENDED', 'FAILED', 'REJECTED', 'CANCELLED'].includes(call.status)) {
    throw new ApiError('Cannot record an ended call', 400, 'CALL_003');
  }

  if (call.isRecording && call.recordingId) {
    return {
      callId: call.callId,
      recordingId: call.recording?.recordingId || call.recordingId,
      recordingStarted: true,
      startTime: call.recording?.startedAt || new Date(),
    };
  }

  const recCode = generateRecordingId();
  const baseUrl = process.env.CDN_URL || `http://${process.env.HOST || 'localhost'}:${process.env.PORT || 5000}`;

  const recording = await prisma.$transaction(async (tx) => {
    const rec = await tx.recording.create({
      data: {
        recordingId: recCode,
        sourceType: 'CALL',
        sourceId: call.callId,
        ownerId: userId,
        title: call.title || `Call Recording ${call.callId}`,
        fileInfo: {
          format: 'mp4',
          downloadUrl: `${baseUrl}/uploads/recordings/${recCode}.mp4`,
          status: 'recording',
        },
      },
    });

    await tx.call.update({
      where: { id: call.id },
      data: { recordingId: rec.id, isRecording: true },
    });

    return rec;
  });

  return {
    callId: call.callId,
    recordingId: recording.recordingId,
    recordingStarted: true,
    startTime: recording.startedAt,
  };
};

const stopRecording = async (callId, userId) => {
  const call = await findCallOrThrow(callId);
  assertCallParticipant(call, userId);

  if (!call.recordingId) {
    throw new ApiError('No active recording found for this call', 400, 'CALL_007');
  }

  const now = new Date();
  const recording = await prisma.recording.findUnique({ where: { id: call.recordingId } });
  const duration = recording?.startedAt
    ? Math.max(1, Math.round((now.getTime() - new Date(recording.startedAt).getTime()) / 1000))
    : 0;

  const updated = await prisma.$transaction(async (tx) => {
    const rec = await tx.recording.update({
      where: { id: call.recordingId },
      data: {
        stoppedAt: now,
        durationSeconds: duration,
        fileInfo: {
          ...(recording?.fileInfo || {}),
          status: 'ready',
        },
      },
    });

    await tx.call.update({
      where: { id: call.id },
      data: { isRecording: false },
    });

    return rec;
  });

  return {
    callId: call.callId,
    recordingId: updated.recordingId,
    recordingStopped: true,
    duration,
    downloadUrl: updated.fileInfo?.downloadUrl || null,
  };
};

const getRecordings = async (userId, { page = 1, limit = 20 } = {}) => {
  const take = Math.min(100, Math.max(1, Number(limit) || 20));
  const currentPage = Math.max(1, Number(page) || 1);

  const [recordings, totalItems] = await Promise.all([
    prisma.recording.findMany({
      where: { ownerId: userId, sourceType: 'CALL', deletedAt: null },
      orderBy: { createdAt: 'desc' },
      skip: (currentPage - 1) * take,
      take,
    }),
    prisma.recording.count({ where: { ownerId: userId, sourceType: 'CALL', deletedAt: null } }),
  ]);

  return {
    recordings: recordings.map((r) => ({
      id: r.id,
      recordingId: r.recordingId,
      callId: r.sourceId,
      title: r.title,
      duration: r.durationSeconds || 0,
      url: r.fileInfo?.downloadUrl || null,
      createdAt: r.createdAt,
    })),
    pagination: buildPagination({ page: currentPage, limit: take, totalItems }),
  };
};

const submitQualityReport = async (callId, userId, { quality = {}, network = null, device = null }) => {
  const call = await findCallOrThrow(callId);
  assertCallParticipant(call, userId);

  const audio = quality.audioQualityScore ?? quality.audioScore;
  const video = quality.videoQualityScore ?? quality.videoScore;
  const overall =
    audio !== undefined && video !== undefined
      ? Number(((Number(audio) + Number(video)) / 2).toFixed(1))
      : undefined;

  await prisma.call.update({
    where: { id: call.id },
    data: {
      ...(audio !== undefined ? { audioQualityScore: Number(audio) } : {}),
      ...(video !== undefined ? { videoQualityScore: Number(video) } : {}),
      ...(overall !== undefined ? { overallQualityScore: overall } : {}),
      ...(quality.averageLatency !== undefined ? { averageLatencyMs: Number(quality.averageLatency) } : {}),
      ...(quality.packetLoss !== undefined ? { packetLossPercentage: Number(quality.packetLoss) } : {}),
      ...(quality.jitter !== undefined ? { jitterMs: Number(quality.jitter) } : {}),
      ...(network ? { networkInfo: network } : {}),
      ...(device ? { deviceInfo: device } : {}),
    },
  });

  return {
    callId: call.callId,
    qualityReportId: `qr_${call.id.slice(0, 8)}`,
    recorded: true,
  };
};

const createGroupCall = async (initiatorId, { participants = [], title = 'Group Call', mediaType = 'video' }) => {
  if (!Array.isArray(participants) || participants.length === 0) {
    throw new ApiError('At least one participant is required', 400, 'VALIDATION_001');
  }
  if (participants.length > 9) {
    throw new ApiError('Group calls support up to 10 participants total', 400, 'CALL_009');
  }

  const uniqueIds = [...new Set(participants.filter((id) => id && id !== initiatorId))];
  const existingUsers = await prisma.user.findMany({
    where: { id: { in: uniqueIds }, isDeleted: false },
    select: { id: true },
  });

  const validIds = existingUsers.map((u) => u.id);
  if (validIds.length === 0) {
    throw new ApiError('No valid participants found', 404, 'CALL_001');
  }

  const call = await prisma.$transaction(async (tx) => {
    const created = await tx.call.create({
      data: {
        callId: generateCallId(),
        title: String(title || 'Group Call').slice(0, 200),
        initiatorId,
        recipientId: validIds[0] || null,
        type: 'GROUP',
        status: 'ACTIVE',
        startTime: new Date(),
        participants: {
          create: [
            { userId: initiatorId, status: 'ACTIVE', joinedAt: new Date() },
            ...validIds.map((uid) => ({ userId: uid, status: 'INVITED' })),
          ],
        },
      },
      include: {
        initiator: true,
        recipient: true,
        participants: { include: { user: true } },
      },
    });

    await tx.user.update({
      where: { id: initiatorId },
      data: { totalCalls: { increment: 1 } },
    });

    return created;
  });

  validIds.forEach((uid) => {
    notificationService
      .createNotification({
        recipientId: uid,
        type: 'INCOMING_CALL',
        title: `Group Call: ${call.title}`,
        message: `${call.initiator.displayName} invited you to a group call.`,
        priority: 'HIGH',
        sender: call.initiator,
        relatedEntity: { type: 'call', id: call.callId },
      })
      .catch(() => {});
  });

  analyticsService.trackEvent({
    eventType: 'GROUP_CALL_CREATED',
    userId: initiatorId,
    metadata: { callId: call.callId, participantCount: validIds.length + 1 },
  });

  return {
    ...serializeCall(call, initiatorId),
    mediaType: mediaType === 'audio' ? 'audio' : 'video',
    iceServers: getIceServers(),
  };
};

const getIncomingCalls = async (userId) => {
  await expireStaleRingingCalls();
  const recentCutoff = new Date(Date.now() - RING_TIMEOUT_MS);
  const groupCutoff = new Date(Date.now() - 30 * 60 * 1000);

  const calls = await prisma.call.findMany({
    where: {
      OR: [
        {
          type: 'ONE_TO_ONE',
          recipientId: userId,
          status: 'RINGING',
          createdAt: { gte: recentCutoff },
        },
        {
          type: 'GROUP',
          status: 'ACTIVE',
          createdAt: { gte: groupCutoff },
          participants: { some: { userId, status: 'INVITED' } },
        },
      ],
    },
    include: { initiator: true, recipient: true, participants: true },
    orderBy: { createdAt: 'desc' },
    take: 5,
  });

  return calls.map((c) => ({
    callId: c.callId,
    id: c.id,
    title: c.title || null,
    callerId: c.initiatorId,
    callerName: c.initiator?.displayName || c.initiator?.username || 'Someone',
    callerUsername: c.initiator?.username || '',
    type: (c.type || 'ONE_TO_ONE').toLowerCase().replace('_', '-'),
    mediaType: 'video',
    participantCount: c.participants?.length || 2,
    createdAt: c.createdAt,
  }));
};

const getActiveCalls = async (userId) => {
  await expireStaleRingingCalls();
  const calls = await prisma.call.findMany({
    where: {
      status: { in: ['PENDING', 'RINGING', 'ACTIVE', 'ON_HOLD'] },
      OR: [
        { initiatorId: userId },
        { recipientId: userId },
        { participants: { some: { userId } } },
      ],
    },
    include: { initiator: true, recipient: true },
    orderBy: { createdAt: 'desc' },
  });

  return calls.map((c) => serializeCall(c, userId));
};

module.exports = {
  setSocketIO,
  expireStaleRingingCalls,
  initiateCall,
  acceptCall,
  rejectCall,
  endCall,
  getCallDetails,
  getCallHistory,
  getIncomingCalls,
  getActiveCalls,
  startRecording,
  stopRecording,
  getRecordings,
  submitQualityReport,
  createGroupCall,
};
