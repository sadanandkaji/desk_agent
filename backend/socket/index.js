const { verifyAccessToken } = require('../utils/jwt');
const logger = require('../utils/logger');
const streamService = require('../services/stream.service');
const notificationService = require('../services/notification.service');
const callService = require('../services/call.service');

// Map<userId, Set<socketId>>
const onlineUsers = new Map();
// Map<callId, Map<userId, { userId, username, displayName }>>
const callRooms = new Map();
// Map<streamId, { boardId, active, sharedBy }>
const activeStreamBoards = new Map();

const getOnlineUserIds = () => Array.from(onlineUsers.keys());

const initSocket = (io) => {
  notificationService.setSocketIO(io);
  callService.setSocketIO(io);

  // JWT authentication middleware for Socket.io
  io.use((socket, next) => {
    try {
      const authHeader = socket.handshake.headers?.authorization;
      const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
      const token = socket.handshake.auth?.token || bearerToken;

      if (!token) {
        return next(new Error('AUTH_REQUIRED'));
      }

      const decoded = verifyAccessToken(token);
      if (!decoded?.userId) {
        return next(new Error('INVALID_TOKEN'));
      }

      socket.user = {
        id: decoded.userId,
        userId: decoded.userId,
        email: decoded.email,
        username: decoded.username,
        tier: decoded.tier,
        role: decoded.role,
      };
      return next();
    } catch (err) {
      return next(new Error('INVALID_TOKEN'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.user.id;
    const joinedStreams = new Set();
    const joinedCalls = new Set();

    // Join personal room
    socket.join(`user:${userId}`);

    // Track presence
    if (!onlineUsers.has(userId)) {
      onlineUsers.set(userId, new Set());
      socket.broadcast.emit('presence:online', { userId, username: socket.user.username });
    }
    onlineUsers.get(userId).add(socket.id);

    logger.debug(`Socket connected: ${socket.id} (user ${userId})`);

    // Send initial online list
    socket.emit('presence:list', { onlineUserIds: getOnlineUserIds() });

    socket.on('presence:get', () => {
      socket.emit('presence:list', { onlineUserIds: getOnlineUserIds() });
    });

    // =========================================================================
    // CALL & WEBRTC SIGNALING
    // =========================================================================

    socket.on('call:join', ({ callId, displayName } = {}) => {
      if (!callId) return;
      socket.join(`call:${callId}`);
      joinedCalls.add(callId);

      if (!callRooms.has(callId)) {
        callRooms.set(callId, new Map());
      }
      const roomMembers = callRooms.get(callId);
      const existingPeers = Array.from(roomMembers.values()).filter((m) => m.userId !== userId);

      const selfInfo = {
        userId,
        username: socket.user.username,
        displayName: displayName || socket.user.username,
      };
      roomMembers.set(userId, selfInfo);

      // Tell the joining user who is already in this call room (for WebRTC mesh offers)
      socket.emit('call:peers', { callId, peers: existingPeers });

      // Tell existing room members that a new participant joined
      socket.to(`call:${callId}`).emit('call:participant-joined', {
        callId,
        ...selfInfo,
      });
    });

    socket.on('call:leave', ({ callId } = {}) => {
      if (!callId) return;
      socket.leave(`call:${callId}`);
      joinedCalls.delete(callId);

      const roomMembers = callRooms.get(callId);
      if (roomMembers) {
        roomMembers.delete(userId);
        if (roomMembers.size === 0) {
          callRooms.delete(callId);
        }
      }

      socket.to(`call:${callId}`).emit('call:participant-left', {
        callId,
        userId,
      });
    });

    socket.on('call:initiate', (data = {}) => {
      if (!data.recipientId) return;
      io.to(`user:${data.recipientId}`).emit('call:incoming', {
        callId: data.callId,
        callerId: userId,
        callerName: data.callerName || socket.user.username,
        type: data.callType || 'one-to-one',
        mediaType: data.mediaType || 'video',
        boardId: data.boardId || null,
        boardTitle: data.boardTitle || null,
        offer: data.offer || null,
      });
    });

    socket.on('call:accept', (data = {}) => {
      if (!data.callerId) return;
      io.to(`user:${data.callerId}`).emit('call:accepted', {
        callId: data.callId,
        recipientId: userId,
        answer: data.answer || null,
      });
    });

    socket.on('call:ready', (data = {}) => {
      if (!data.peerId) return;
      io.to(`user:${data.peerId}`).emit('call:ready', {
        callId: data.callId,
        peerId: userId,
        mediaType: data.mediaType || 'video',
      });
    });

    socket.on('call:answer', (data = {}) => {
      if (!data.callerId) return;
      io.to(`user:${data.callerId}`).emit('call:answer', {
        callId: data.callId,
        recipientId: userId,
        answer: data.answer,
      });
    });

    socket.on('call:reject', (data = {}) => {
      if (!data.callerId) return;
      io.to(`user:${data.callerId}`).emit('call:rejected', {
        callId: data.callId,
        recipientId: userId,
        reason: data.reason || 'declined',
      });
    });

    socket.on('call:end', (data = {}) => {
      if (data.participantId) {
        io.to(`user:${data.participantId}`).emit('call:ended', {
          callId: data.callId,
          endedBy: userId,
          duration: data.duration || 0,
        });
      }
      if (data.callId) {
        socket.to(`call:${data.callId}`).emit('call:ended', {
          callId: data.callId,
          endedBy: userId,
          duration: data.duration || 0,
        });
      }
    });

    socket.on('webrtc:offer', ({ peerId, callId, offer, senderName } = {}) => {
      if (!peerId || !offer) return;
      io.to(`user:${peerId}`).emit('webrtc:offer', {
        fromUserId: userId,
        fromUsername: socket.user.username,
        fromDisplayName: senderName || socket.user.username,
        callId,
        offer,
      });
    });

    socket.on('webrtc:answer', ({ peerId, callId, answer } = {}) => {
      if (!peerId || !answer) return;
      io.to(`user:${peerId}`).emit('webrtc:answer', {
        fromUserId: userId,
        callId,
        answer,
      });
    });

    socket.on('ice:candidate', ({ peerId, callId, candidate } = {}) => {
      if (!peerId || !candidate) return;
      io.to(`user:${peerId}`).emit('ice:candidate', {
        fromUserId: userId,
        callId,
        candidate,
      });
    });

    socket.on('screen:share:start', ({ callId } = {}) => {
      if (!callId) return;
      socket.to(`call:${callId}`).emit('screen:share:start', { callId, userId });
    });

    socket.on('screen:share:stop', ({ callId } = {}) => {
      if (!callId) return;
      socket.to(`call:${callId}`).emit('screen:share:stop', { callId, userId });
    });

    // =========================================================================
    // CONVERSATIONS & MESSAGING
    // =========================================================================

    socket.on('conversation:join', ({ conversationId } = {}) => {
      if (!conversationId) return;
      socket.join(`conversation:${conversationId}`);
    });

    socket.on('conversation:leave', ({ conversationId } = {}) => {
      if (!conversationId) return;
      socket.leave(`conversation:${conversationId}`);
    });

    socket.on('message:typing', ({ conversationId, isTyping = true } = {}) => {
      if (!conversationId) return;
      socket.to(`conversation:${conversationId}`).emit('message:typing', {
        conversationId,
        userId,
        username: socket.user.username,
        isTyping,
      });
    });

    // =========================================================================
    // LIVE STREAMING & STREAM CHAT
    // =========================================================================

    socket.on('stream:join', async ({ streamId } = {}) => {
      if (!streamId) return;
      socket.join(`stream:${streamId}`);
      joinedStreams.add(streamId);

      const viewerCount = await streamService.addStreamViewer(streamId, {
        userId,
        username: socket.user.username,
      });
      io.to(`stream:${streamId}`).emit('stream:viewers', { streamId, viewerCount });

      // If streamer is actively sharing a teaching board, notify joining viewer immediately
      const sharedBoard = activeStreamBoards.get(streamId);
      if (sharedBoard && sharedBoard.active) {
        socket.emit('stream:board:share', {
          streamId,
          boardId: sharedBoard.boardId,
          active: true,
          sharedBy: sharedBoard.sharedBy,
        });
      }
    });

    socket.on('stream:leave', async ({ streamId } = {}) => {
      if (!streamId) return;
      socket.leave(`stream:${streamId}`);
      joinedStreams.delete(streamId);

      const viewerCount = await streamService.removeStreamViewer(streamId, userId);
      io.to(`stream:${streamId}`).emit('stream:viewers', { streamId, viewerCount });
    });

    socket.on('chat:message', ({ streamId, roomId, message } = {}) => {
      const targetStream = streamId || roomId;
      if (!targetStream || !message) return;
      io.to(`stream:${targetStream}`).emit('chat:message', {
        id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        streamId: targetStream,
        userId,
        username: socket.user.username,
        message: String(message).slice(0, 500),
        timestamp: new Date().toISOString(),
      });
    });

    // =========================================================================
    // INTERACTIVE TEACHING WHITEBOARD (REAL-TIME COLLABORATION & STREAM SHARING)
    // =========================================================================

    socket.on('board:join', ({ boardId } = {}) => {
      if (!boardId) return;
      socket.join(`board:${boardId}`);
      socket.to(`board:${boardId}`).emit('board:user-joined', {
        boardId,
        userId,
        username: socket.user.username,
      });
    });

    socket.on('board:leave', ({ boardId } = {}) => {
      if (!boardId) return;
      socket.leave(`board:${boardId}`);
    });

    socket.on('board:element:add', ({ boardId, element } = {}) => {
      if (!boardId || !element) return;
      socket.to(`board:${boardId}`).emit('board:element:add', {
        boardId,
        element,
        userId,
      });
    });

    socket.on('board:element:live', ({ boardId, element } = {}) => {
      if (!boardId) return;
      socket.to(`board:${boardId}`).emit('board:element:live', {
        boardId,
        element: element || null,
        userId,
        username: socket.user.username,
      });
    });

    socket.on('board:drag:live', ({ boardId, selectedIds, dx, dy } = {}) => {
      if (!boardId) return;
      socket.to(`board:${boardId}`).emit('board:drag:live', {
        boardId,
        selectedIds: Array.isArray(selectedIds) ? selectedIds : [],
        dx: Number(dx) || 0,
        dy: Number(dy) || 0,
        userId,
      });
    });

    socket.on('board:element:delete', ({ boardId, elementId } = {}) => {
      if (!boardId || !elementId) return;
      socket.to(`board:${boardId}`).emit('board:element:delete', {
        boardId,
        elementId,
        userId,
      });
    });

    socket.on('board:sync', ({ boardId, elements, background, allowEditing } = {}) => {
      if (!boardId) return;
      socket.to(`board:${boardId}`).emit('board:sync', {
        boardId,
        elements,
        background,
        allowEditing,
        userId,
      });
    });

    socket.on('board:clear', ({ boardId } = {}) => {
      if (!boardId) return;
      socket.to(`board:${boardId}`).emit('board:clear', {
        boardId,
        userId,
      });
    });

    socket.on('board:cursor', ({ boardId, x, y, color, active = true } = {}) => {
      if (!boardId) return;
      socket.to(`board:${boardId}`).emit('board:cursor', {
        boardId,
        userId,
        username: socket.user.username,
        x,
        y,
        color,
        active,
      });
    });

    socket.on('board:ai:thinking', ({ boardId, active = true } = {}) => {
      if (!boardId) return;
      socket.to(`board:${boardId}`).emit('board:ai:thinking', {
        boardId,
        userId,
        username: socket.user.username,
        active: Boolean(active),
      });
    });

    socket.on('board:ai:share', ({ boardId, messageId, prompt, answer, suggestedNote = null } = {}) => {
      if (!boardId || !answer) return;
      socket.to(`board:${boardId}`).emit('board:ai:share', {
        boardId,
        messageId: String(messageId || `share_${Date.now()}`).slice(0, 64),
        prompt: String(prompt || '').slice(0, 500),
        answer: String(answer).slice(0, 8000),
        suggestedNote: suggestedNote && typeof suggestedNote === 'object' ? suggestedNote : null,
        sharedBy: socket.user.username,
        userId,
        timestamp: new Date().toISOString(),
      });
    });

    socket.on('stream:board:share', ({ streamId, boardId, active = true } = {}) => {
      if (!streamId) return;
      if (active && boardId) {
        activeStreamBoards.set(streamId, {
          boardId,
          active: true,
          sharedBy: socket.user.username,
        });
      } else {
        activeStreamBoards.delete(streamId);
      }
      io.to(`stream:${streamId}`).emit('stream:board:share', {
        streamId,
        boardId: active ? boardId : null,
        active: Boolean(active),
        sharedBy: socket.user.username,
      });
    });

    // =========================================================================
    // DISCONNECT CLEANUP
    // =========================================================================

    socket.on('disconnect', async () => {
      const sockets = onlineUsers.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineUsers.delete(userId);
          socket.broadcast.emit('presence:offline', { userId });
        }
      }

      for (const callId of joinedCalls) {
        const roomMembers = callRooms.get(callId);
        if (roomMembers) {
          roomMembers.delete(userId);
          if (roomMembers.size === 0) callRooms.delete(callId);
        }
        io.to(`call:${callId}`).emit('call:participant-left', { callId, userId });
      }
      joinedCalls.clear();

      for (const streamId of joinedStreams) {
        const viewerCount = await streamService.removeStreamViewer(streamId, userId);
        io.to(`stream:${streamId}`).emit('stream:viewers', { streamId, viewerCount });
      }
      joinedStreams.clear();

      logger.debug(`Socket disconnected: ${socket.id} (user ${userId})`);
    });
  });

  return { getOnlineUserIds };
};

module.exports = {
  initSocket,
  getOnlineUserIds,
};
