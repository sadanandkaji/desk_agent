const express = require('express');
const router = express.Router();

const messageService = require('../services/message.service');
const { verifyToken } = require('../middleware/auth.middleware');
const { asyncHandler } = require('../middleware/errorHandler.middleware');
const { messageFileUpload } = require('../middleware/upload.middleware');
const { sendSuccess, sendPaginated } = require('../utils/response');

router.use(verifyToken);

// Static routes MUST be registered before /:conversationId

// POST /api/messages/send
router.post(
  '/send',
  asyncHandler(async (req, res) => {
    const data = await messageService.sendMessage(req.user, req.body);
    const io = req.app.get('io');
    if (io) {
      const { participantIds, ...publicMsg } = data;
      (participantIds || []).forEach((uid) => {
        if (uid !== req.user.id) {
          io.to(`user:${uid}`).emit('message:received', { ...publicMsg, isOwn: false });
        }
      });
      io.to(`conversation:${data.conversationId}`).emit('message:new', publicMsg);
    }
    return sendSuccess(res, data, 'Message sent', 201);
  })
);

// GET /api/messages/conversations
router.get(
  '/conversations',
  asyncHandler(async (req, res) => {
    const { conversations, pagination } = await messageService.getConversations(req.user.id, req.query);
    return sendPaginated(res, conversations, pagination, 'Conversations retrieved');
  })
);

// POST /api/messages/conversations/start
router.post(
  '/conversations/start',
  asyncHandler(async (req, res) => {
    const targetId = req.body.userId || req.body.recipientId;
    const conv = await messageService.getOrCreateDirectConversation(req.user.id, targetId);
    const { serializeConversation } = require('../utils/serializers');
    return sendSuccess(res, serializeConversation(conv, req.user.id, 0), 'Conversation ready', 201);
  })
);

// POST /api/messages/group/create (+ alias /conversations/create-group)
const createGroupHandler = asyncHandler(async (req, res) => {
  const data = await messageService.createGroupConversation(req.user.id, req.body);
  return sendSuccess(res, data, 'Group chat created', 201);
});
router.post('/group/create', createGroupHandler);
router.post('/conversations/create-group', createGroupHandler);

// GET /api/messages/search
router.get(
  '/search',
  asyncHandler(async (req, res) => {
    const messages = await messageService.searchMessages(req.user.id, req.query);
    return sendSuccess(res, messages, 'Search results');
  })
);

// GET /api/messages/conversations/:conversationId
router.get(
  '/conversations/:conversationId',
  asyncHandler(async (req, res) => {
    const { messages, pagination } = await messageService.getMessages(
      req.params.conversationId,
      req.user.id,
      req.query
    );
    return sendPaginated(res, messages, pagination, 'Messages retrieved');
  })
);

// POST /api/messages/conversations/:conversationId/read
router.post(
  '/conversations/:conversationId/read',
  asyncHandler(async (req, res) => {
    const data = await messageService.markConversationAsRead(req.params.conversationId, req.user.id);
    return sendSuccess(res, data, 'Conversation marked as read');
  })
);

// POST /api/messages/:conversationId/typing
router.post(
  '/:conversationId/typing',
  asyncHandler(async (req, res) => {
    const io = req.app.get('io');
    if (io) {
      io.to(`conversation:${req.params.conversationId}`).emit('message:typing', {
        conversationId: req.params.conversationId,
        userId: req.user.id,
        username: req.user.username,
        isTyping: req.body?.isTyping !== false,
      });
    }
    return sendSuccess(res, null, 'Typing indicator sent');
  })
);

// POST /api/messages/:conversationId/upload (+ alias /file)
const uploadFileHandler = asyncHandler(async (req, res) => {
  const data = await messageService.uploadFileMessage(req.params.conversationId, req.user, req.file);
  const io = req.app.get('io');
  if (io) {
    io.to(`conversation:${data.conversationId}`).emit('message:new', data);
  }
  return sendSuccess(res, data, 'File uploaded and message sent');
});
router.post('/:conversationId/upload', messageFileUpload.single('file'), uploadFileHandler);
router.post('/:conversationId/file', messageFileUpload.single('file'), uploadFileHandler);

// PUT /api/messages/:messageId
router.put(
  '/:messageId',
  asyncHandler(async (req, res) => {
    const data = await messageService.editMessage(req.params.messageId, req.user.id, req.body.content);
    return sendSuccess(res, data, 'Message updated');
  })
);

// DELETE /api/messages/:messageId
router.delete(
  '/:messageId',
  asyncHandler(async (req, res) => {
    const data = await messageService.deleteMessage(
      req.params.messageId,
      req.user.id,
      req.user.role === 'admin'
    );
    return sendSuccess(res, data, 'Message deleted');
  })
);

// POST /api/messages/:messageId/reaction
router.post(
  '/:messageId/reaction',
  asyncHandler(async (req, res) => {
    const data = await messageService.addReaction(req.params.messageId, req.user.id, req.body.emoji);
    return sendSuccess(res, data, 'Reaction added');
  })
);

// DELETE /api/messages/:messageId/reaction
router.delete(
  '/:messageId/reaction',
  asyncHandler(async (req, res) => {
    const emoji = req.query.emoji || req.body?.emoji;
    const data = await messageService.removeReaction(req.params.messageId, req.user.id, emoji);
    return sendSuccess(res, data, 'Reaction removed');
  })
);

// POST /api/messages/:messageId/read
router.post(
  '/:messageId/read',
  asyncHandler(async (req, res) => {
    const data = await messageService.markMessageRead(req.params.messageId, req.user.id);
    return sendSuccess(res, data, 'Message marked as read');
  })
);

// GET /api/messages/:conversationId  (Spec route - kept LAST so it never shadows static routes)
router.get(
  '/:conversationId',
  asyncHandler(async (req, res) => {
    const { messages, pagination } = await messageService.getMessages(
      req.params.conversationId,
      req.user.id,
      req.query
    );
    return sendPaginated(res, messages, pagination, 'Messages retrieved');
  })
);

module.exports = router;
