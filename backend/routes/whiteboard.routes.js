const express = require('express');
const router = express.Router();

const whiteboardService = require('../services/whiteboard.service');
const boardAiRoutes = require('./boardAi.routes');
const { verifyToken, optionalAuth } = require('../middleware/auth.middleware');
const { asyncHandler } = require('../middleware/errorHandler.middleware');
const { sendSuccess } = require('../utils/response');

// POST /api/boards
router.post(
  '/',
  verifyToken,
  asyncHandler(async (req, res) => {
    const board = await whiteboardService.createBoard(req.user.id, req.body);
    return sendSuccess(res, board, 'Whiteboard created', 201);
  })
);

// GET /api/boards
router.get(
  '/',
  verifyToken,
  asyncHandler(async (req, res) => {
    const boards = await whiteboardService.listBoards(req.user.id, req.query);
    return sendSuccess(res, boards, 'Whiteboards retrieved');
  })
);

// GET /api/boards/room/:roomId  (MUST be before /:boardId)
router.get(
  '/room/:roomId',
  verifyToken,
  asyncHandler(async (req, res) => {
    const board = await whiteboardService.getOrCreateRoomBoard(req.params.roomId, req.user.id, {
      title: req.query.title || null,
      allowEditing: req.query.allowEditing === 'true',
    });
    return sendSuccess(res, board, 'Room whiteboard ready');
  })
);

// Board AI Teaching Agent sub-routes (/api/boards/:boardId/ai/*)
router.use('/:boardId/ai', boardAiRoutes);

// GET /api/boards/:boardId
router.get(
  '/:boardId',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const board = await whiteboardService.getBoardById(req.params.boardId);
    return sendSuccess(res, board, 'Whiteboard retrieved');
  })
);

// PUT /api/boards/:boardId
router.put(
  '/:boardId',
  verifyToken,
  asyncHandler(async (req, res) => {
    const board = await whiteboardService.updateBoard(req.params.boardId, req.user, req.body);
    return sendSuccess(res, board, 'Whiteboard saved');
  })
);

// DELETE /api/boards/:boardId
router.delete(
  '/:boardId',
  verifyToken,
  asyncHandler(async (req, res) => {
    const result = await whiteboardService.deleteBoard(req.params.boardId, req.user);
    return sendSuccess(res, result, 'Whiteboard deleted');
  })
);

module.exports = router;
