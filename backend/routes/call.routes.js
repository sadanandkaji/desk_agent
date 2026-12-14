const express = require('express');
const router = express.Router();

const callService = require('../services/call.service');
const { verifyToken } = require('../middleware/auth.middleware');
const { asyncHandler } = require('../middleware/errorHandler.middleware');
const { sendSuccess, sendPaginated } = require('../utils/response');

// All call routes require authentication
router.use(verifyToken);

// Static routes MUST be registered before /:callId

// POST /api/calls/initiate (+ alias POST /api/calls)
const initiateHandler = asyncHandler(async (req, res) => {
  const mediaType = req.body.mediaType === 'audio' ? 'audio' : 'video';
  const boardId = req.body.boardId || null;
  const boardTitle = req.body.boardTitle || null;
  const data = await callService.initiateCall(req.user.id, req.body);

  const io = req.app.get('io');
  if (io && data.recipientId) {
    io.to(`user:${data.recipientId}`).emit('call:incoming', {
      callId: data.callId,
      id: data.id,
      callerId: req.user.id,
      callerName: req.user.displayName || req.user.username,
      callerUsername: req.user.username,
      type: data.type,
      mediaType,
      boardId,
      boardTitle,
    });
  }

  return sendSuccess(res, { ...data, mediaType, boardId, boardTitle }, 'Call initiated. Waiting for recipient response.', 201);
});
router.post('/initiate', initiateHandler);
router.post('/', initiateHandler);

// GET /api/calls/incoming
router.get(
  '/incoming',
  asyncHandler(async (req, res) => {
    const calls = await callService.getIncomingCalls(req.user.id);
    return sendSuccess(res, calls, 'Incoming calls retrieved');
  })
);

// GET /api/calls/active
router.get(
  '/active',
  asyncHandler(async (req, res) => {
    const calls = await callService.getActiveCalls(req.user.id);
    return sendSuccess(res, calls, 'Active calls retrieved');
  })
);

// POST /api/calls/group/create
router.post(
  '/group/create',
  asyncHandler(async (req, res) => {
    const mediaType = req.body.mediaType === 'audio' ? 'audio' : 'video';
    const data = await callService.createGroupCall(req.user.id, { ...req.body, mediaType });

    const io = req.app.get('io');
    if (io && Array.isArray(data.participants)) {
      data.participants
        .filter((p) => p.userId !== req.user.id)
        .forEach((p) => {
          io.to(`user:${p.userId}`).emit('call:incoming', {
            callId: data.callId,
            id: data.id,
            title: data.title,
            callerId: req.user.id,
            callerName: req.user.displayName || req.user.username,
            callerUsername: req.user.username,
            type: 'group',
            mediaType,
            participantCount: data.participants.length,
          });
        });
    }

    return sendSuccess(res, data, 'Group call created', 201);
  })
);

// GET /api/calls/history
router.get(
  '/history',
  asyncHandler(async (req, res) => {
    const { calls, pagination } = await callService.getCallHistory(req.user.id, req.query);
    return sendPaginated(res, calls, pagination, 'Call history retrieved');
  })
);

// GET /api/calls/recordings
router.get(
  '/recordings',
  asyncHandler(async (req, res) => {
    const { recordings, pagination } = await callService.getRecordings(req.user.id, req.query);
    return sendPaginated(res, recordings, pagination, 'Call recordings retrieved');
  })
);

// Parameterized routes

// GET /api/calls/:callId
router.get(
  '/:callId',
  asyncHandler(async (req, res) => {
    const data = await callService.getCallDetails(req.params.callId, req.user.id);
    return sendSuccess(res, data, 'Call details retrieved');
  })
);

// POST /api/calls/:callId/accept (+ alias /answer)
const acceptHandler = asyncHandler(async (req, res) => {
  const data = await callService.acceptCall(req.params.callId, req.user.id);
  const io = req.app.get('io');
  if (io) {
    io.to(`user:${data.initiatorId}`).emit('call:accepted', {
      callId: data.callId,
      recipientId: req.user.id,
    });
  }
  return sendSuccess(res, data, 'Call accepted');
});
router.post('/:callId/accept', acceptHandler);
router.post('/:callId/answer', acceptHandler);

// POST /api/calls/:callId/reject
router.post(
  '/:callId/reject',
  asyncHandler(async (req, res) => {
    const data = await callService.rejectCall(req.params.callId, req.user.id, req.body);
    const io = req.app.get('io');
    if (io) {
      io.to(`user:${data.initiatorId}`).emit('call:rejected', {
        callId: data.callId,
        reason: data.reason,
      });
    }
    return sendSuccess(res, data, 'Call rejected');
  })
);

// POST /api/calls/:callId/end
router.post(
  '/:callId/end',
  asyncHandler(async (req, res) => {
    const data = await callService.endCall(req.params.callId, req.user.id, req.body);
    const io = req.app.get('io');
    if (io) {
      if (data.leftOnly) {
        io.to(`call:${data.callId}`).emit('call:participant-left', {
          callId: data.callId,
          userId: req.user.id,
        });
      } else {
        const otherId = data.initiatorId === req.user.id ? data.recipientId : data.initiatorId;
        if (otherId) {
          io.to(`user:${otherId}`).emit('call:ended', {
            callId: data.callId,
            duration: data.duration,
          });
        }
        if (Array.isArray(data.participants)) {
          data.participants
            .filter((p) => p.userId !== req.user.id)
            .forEach((p) => {
              io.to(`user:${p.userId}`).emit('call:ended', {
                callId: data.callId,
                duration: data.duration,
              });
            });
        }
        io.to(`call:${data.callId}`).emit('call:ended', {
          callId: data.callId,
          duration: data.duration,
        });
      }
    }
    return sendSuccess(res, data, data.leftOnly ? 'Left group call' : 'Call ended successfully');
  })
);

// POST /api/calls/:callId/record
router.post(
  '/:callId/record',
  asyncHandler(async (req, res) => {
    const data = await callService.startRecording(req.params.callId, req.user.id);
    return sendSuccess(res, data, 'Recording started');
  })
);

// POST /api/calls/:callId/stop-record (+ alias /stop-recording)
const stopRecordHandler = asyncHandler(async (req, res) => {
  const data = await callService.stopRecording(req.params.callId, req.user.id);
  return sendSuccess(res, data, 'Recording stopped and processing');
});
router.post('/:callId/stop-record', stopRecordHandler);
router.post('/:callId/stop-recording', stopRecordHandler);

// POST /api/calls/:callId/quality-report
router.post(
  '/:callId/quality-report',
  asyncHandler(async (req, res) => {
    const data = await callService.submitQualityReport(req.params.callId, req.user.id, req.body);
    return sendSuccess(res, data, 'Quality report submitted');
  })
);

module.exports = router;
