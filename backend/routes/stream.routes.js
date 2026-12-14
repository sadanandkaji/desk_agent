const express = require('express');
const router = express.Router();

const streamService = require('../services/stream.service');
const { verifyToken, optionalAuth } = require('../middleware/auth.middleware');
const { asyncHandler } = require('../middleware/errorHandler.middleware');
const { sendSuccess, sendPaginated } = require('../utils/response');

// Static routes MUST be registered before /:streamId

// GET /api/streams/live (+ alias /active)
const liveStreamsHandler = asyncHandler(async (req, res) => {
  const { streams, pagination } = await streamService.getLiveStreams(req.query);
  return sendPaginated(res, streams, pagination, 'Live streams retrieved');
});
router.get('/live', optionalAuth, liveStreamsHandler);
router.get('/active', optionalAuth, liveStreamsHandler);

// GET /api/streams/search
router.get(
  '/search',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const { streams, pagination } = await streamService.getLiveStreams({
      ...req.query,
      status: req.query.status || 'ALL',
    });
    return sendPaginated(res, streams, pagination, 'Stream search results');
  })
);

// POST /api/streams/start
router.post(
  '/start',
  verifyToken,
  asyncHandler(async (req, res) => {
    const data = await streamService.startStream(req.user.id, req.body);
    const io = req.app.get('io');
    if (io && data.isPublic) {
      io.emit('stream:live', {
        streamId: data.streamId,
        id: data.id,
        streamerId: req.user.id,
        streamer: data.streamer,
        title: data.title,
        category: data.category,
        thumbnail: data.thumbnailUrl,
      });
    }
    return sendSuccess(res, data, 'Stream started', 201);
  })
);

// POST /api/streams/schedule
router.post(
  '/schedule',
  verifyToken,
  asyncHandler(async (req, res) => {
    const data = await streamService.scheduleStream(req.user.id, req.body);
    return sendSuccess(res, data, 'Stream scheduled', 201);
  })
);

// Parameterized routes

// GET /api/streams/:streamId
router.get(
  '/:streamId',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const data = await streamService.getStreamDetails(req.params.streamId, req.user?.id || null);
    return sendSuccess(res, data, 'Stream details retrieved');
  })
);

// PUT /api/streams/:streamId
router.put(
  '/:streamId',
  verifyToken,
  asyncHandler(async (req, res) => {
    const data = await streamService.updateStream(
      req.params.streamId,
      req.user.id,
      req.body,
      req.user.role === 'admin'
    );
    return sendSuccess(res, data, 'Stream updated');
  })
);

// POST /api/streams/:streamId/end
router.post(
  '/:streamId/end',
  verifyToken,
  asyncHandler(async (req, res) => {
    const data = await streamService.endStream(
      req.params.streamId,
      req.user.id,
      req.user.role === 'admin'
    );
    const io = req.app.get('io');
    if (io) {
      io.emit('stream:ended', {
        streamId: data.streamId,
        streamerId: req.user.id,
      });
    }
    return sendSuccess(res, data, 'Stream ended successfully');
  })
);

// GET /api/streams/:streamId/vod
router.get(
  '/:streamId/vod',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const data = await streamService.getStreamVOD(req.params.streamId);
    return sendSuccess(res, data, 'VOD retrieved');
  })
);

// GET /api/streams/:streamId/analytics (+ alias /stats)
const analyticsHandler = asyncHandler(async (req, res) => {
  const data = await streamService.getStreamAnalytics(
    req.params.streamId,
    req.user.id,
    req.user.role === 'admin'
  );
  return sendSuccess(res, data, 'Analytics retrieved');
});
router.get('/:streamId/analytics', verifyToken, analyticsHandler);
router.get('/:streamId/stats', verifyToken, analyticsHandler);

// GET /api/streams/:streamId/viewers
router.get(
  '/:streamId/viewers',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const data = await streamService.getStreamViewers(req.params.streamId);
    return sendSuccess(res, data, 'Viewers list retrieved');
  })
);

// POST /api/streams/:streamId/record
router.post(
  '/:streamId/record',
  verifyToken,
  asyncHandler(async (req, res) => {
    const data = await streamService.startStreamRecording(req.params.streamId, req.user.id);
    return sendSuccess(res, data, 'Stream recording started');
  })
);

// POST /api/streams/:streamId/like
router.post(
  '/:streamId/like',
  verifyToken,
  asyncHandler(async (req, res) => {
    const data = await streamService.likeStream(req.params.streamId);
    const io = req.app.get('io');
    if (io) {
      io.to(`stream:${data.streamId}`).emit('stream:reaction', {
        streamId: data.streamId,
        reactions: data.reactions,
      });
    }
    return sendSuccess(res, data, 'Stream liked');
  })
);

// POST /api/streams/:streamId/comments
router.post(
  '/:streamId/comments',
  verifyToken,
  asyncHandler(async (req, res) => {
    const data = await streamService.addStreamComment(
      req.params.streamId,
      req.user,
      req.body.text || req.body.message
    );
    const io = req.app.get('io');
    if (io) {
      io.to(`stream:${data.streamId}`).emit('chat:message', {
        ...data,
        message: data.text,
        timestamp: data.createdAt,
      });
    }
    return sendSuccess(res, data, 'Comment posted', 201);
  })
);

// POST /api/streams/:streamId/raid
router.post(
  '/:streamId/raid',
  verifyToken,
  asyncHandler(async (req, res) => {
    const data = await streamService.raidChannel(
      req.params.streamId,
      req.user.id,
      req.body.targetChannelId || req.body.targetStreamId
    );
    const io = req.app.get('io');
    if (io) {
      io.to(`stream:${data.fromStreamId}`).emit('stream:raid', data);
      io.to(`stream:${data.toStreamId}`).emit('stream:raided', data);
    }
    return sendSuccess(res, data, 'Raid initiated');
  })
);

module.exports = router;
