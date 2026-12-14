const { prisma } = require('../config/prisma');
const { ApiError } = require('../middleware/errorHandler.middleware');
const { generateConversationId, generateMessageId, makeDirectKey } = require('../utils/ids');
const { serializeConversation, serializeMessage } = require('../utils/serializers');
const { buildPagination } = require('../utils/response');
const { sanitizeString } = require('../utils/validators');
const notificationService = require('./notification.service');

const MAX_MESSAGE_LENGTH = 4000;

const findConversationForUser = async (conversationId, userId) => {
  const conv = await prisma.conversation.findFirst({
    where: {
      OR: [{ id: conversationId }, { conversationId }],
      participants: { some: { userId } },
    },
    include: {
      participants: { include: { user: true } },
    },
  });

  if (!conv) {
    throw new ApiError('Conversation not found', 404, 'MSG_004');
  }
  return conv;
};

const getOrCreateDirectConversation = async (senderId, recipientId) => {
  if (senderId === recipientId) {
    throw new ApiError('Cannot start a direct conversation with yourself', 400, 'VALIDATION_ERROR');
  }

  const recipient = await prisma.user.findFirst({
    where: {
      isDeleted: false,
      OR: [{ id: recipientId }, { username: recipientId }],
    },
  });

  if (!recipient) {
    throw new ApiError('Recipient not found', 404, 'MSG_002');
  }

  if (!recipient.allowDirectMessages) {
    throw new ApiError('Recipient does not accept direct messages', 403, 'MSG_003');
  }

  const directKey = makeDirectKey(senderId, recipient.id);
  let conv = await prisma.conversation.findUnique({
    where: { directKey },
    include: { participants: { include: { user: true } } },
  });

  if (!conv) {
    conv = await prisma.conversation.create({
      data: {
        conversationId: generateConversationId(),
        type: 'DIRECT',
        directKey,
        directMembers: [senderId, recipient.id],
        createdById: senderId,
        participants: {
          create: [
            { userId: senderId, role: 'OWNER', lastReadAt: new Date() },
            { userId: recipient.id, role: 'MEMBER' },
          ],
        },
      },
      include: { participants: { include: { user: true } } },
    });
  }

  return conv;
};

const sendMessage = async (sender, { conversationId = null, recipientId = null, content, type = 'text', attachments = [], metadata = null }) => {
  const cleanContent = sanitizeString(content, MAX_MESSAGE_LENGTH + 1);
  if (!cleanContent && (!attachments || attachments.length === 0)) {
    throw new ApiError('Message content is required', 400, 'VALIDATION_001');
  }
  if (cleanContent.length > MAX_MESSAGE_LENGTH) {
    throw new ApiError(`Message exceeds maximum length of ${MAX_MESSAGE_LENGTH} characters`, 400, 'MSG_001');
  }

  let conv;
  if (conversationId) {
    conv = await findConversationForUser(conversationId, sender.id);
  } else if (recipientId) {
    conv = await getOrCreateDirectConversation(sender.id, recipientId);
  } else {
    throw new ApiError('Either conversationId or recipientId is required', 400, 'VALIDATION_001');
  }

  const validTypes = ['TEXT', 'IMAGE', 'VIDEO', 'AUDIO', 'FILE', 'LINK', 'EMOJI', 'SYSTEM'];
  const normalizedType = validTypes.includes(String(type).toUpperCase())
    ? String(type).toUpperCase()
    : 'TEXT';

  const now = new Date();
  const message = await prisma.$transaction(async (tx) => {
    const created = await tx.message.create({
      data: {
        messageId: generateMessageId(),
        conversationId: conv.id,
        senderId: sender.id,
        content: cleanContent,
        type: normalizedType,
        attachments: Array.isArray(attachments) ? attachments : [],
        metadata,
        status: 'SENT',
        readBy: [{ userId: sender.id, readAt: now.toISOString() }],
      },
      include: { sender: true },
    });

    await tx.conversation.update({
      where: { id: conv.id },
      data: {
        lastMessageId: created.id,
        lastMessageText: cleanContent || `[${normalizedType.toLowerCase()}]`,
        lastMessageTimestamp: now,
        lastMessageSenderUsername: sender.username,
      },
    });

    await tx.conversationParticipant.update({
      where: { conversationId_userId: { conversationId: conv.id, userId: sender.id } },
      data: { lastReadAt: now },
    });

    return created;
  });

  // Notify other participants
  const recipients = conv.participants.filter((p) => p.userId !== sender.id);
  recipients.forEach((p) => {
    notificationService
      .createNotification({
        recipientId: p.userId,
        type: 'NEW_MESSAGE',
        title: `New message from ${sender.displayName}`,
        message: cleanContent.slice(0, 120) || 'Sent an attachment',
        sender,
        relatedEntity: { type: 'conversation', id: conv.id },
      })
      .catch(() => {});
  });

  return {
    ...serializeMessage(message, sender.id),
    recipientId: recipients[0]?.userId || null,
    conversationRef: conv.conversationId,
    participantIds: conv.participants.map((p) => p.userId),
  };
};

const getConversations = async (userId, { page = 1, limit = 20, offset = null } = {}) => {
  const take = Math.min(100, Math.max(1, Number(limit) || 20));
  const currentPage = Math.max(1, Number(page) || 1);
  const skip = offset !== null && offset !== undefined ? Math.max(0, Number(offset)) : (currentPage - 1) * take;

  const where = {
    participants: { some: { userId } },
  };

  const [conversations, totalItems] = await Promise.all([
    prisma.conversation.findMany({
      where,
      include: {
        participants: { include: { user: true } },
      },
      orderBy: [{ lastMessageTimestamp: 'desc' }, { updatedAt: 'desc' }],
      skip,
      take,
    }),
    prisma.conversation.count({ where }),
  ]);

  // Compute unread counts per conversation
  const results = await Promise.all(
    conversations.map(async (conv) => {
      const selfPart = conv.participants.find((p) => p.userId === userId);
      const unreadCount = await prisma.message.count({
        where: {
          conversationId: conv.id,
          senderId: { not: userId },
          isDeleted: false,
          ...(selfPart?.lastReadAt ? { createdAt: { gt: selfPart.lastReadAt } } : {}),
        },
      });
      return serializeConversation(conv, userId, unreadCount);
    })
  );

  return {
    conversations: results,
    pagination: buildPagination({ page: currentPage, limit: take, totalItems }),
  };
};

const getMessages = async (conversationId, userId, { page = 1, limit = 50, offset = null } = {}) => {
  const conv = await findConversationForUser(conversationId, userId);
  const take = Math.min(100, Math.max(1, Number(limit) || 50));
  const currentPage = Math.max(1, Number(page) || 1);
  const skip = offset !== null && offset !== undefined ? Math.max(0, Number(offset)) : (currentPage - 1) * take;

  const where = { conversationId: conv.id };

  const [messages, totalItems] = await Promise.all([
    prisma.message.findMany({
      where,
      include: { sender: true },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.message.count({ where }),
  ]);

  // Return oldest -> newest for chat display
  const chronological = messages.reverse().map((m) => serializeMessage(m, userId));

  return {
    messages: chronological,
    pagination: buildPagination({ page: currentPage, limit: take, totalItems }),
  };
};

const editMessage = async (messageId, userId, content) => {
  const cleanContent = sanitizeString(content, MAX_MESSAGE_LENGTH + 1);
  if (!cleanContent) {
    throw new ApiError('Message content is required', 400, 'VALIDATION_001');
  }
  if (cleanContent.length > MAX_MESSAGE_LENGTH) {
    throw new ApiError('Message too long', 400, 'MSG_001');
  }

  const msg = await prisma.message.findFirst({
    where: { OR: [{ id: messageId }, { messageId }] },
  });
  if (!msg || msg.isDeleted) {
    throw new ApiError('Message not found', 404, 'MSG_009');
  }
  if (msg.senderId !== userId) {
    throw new ApiError('You can only edit your own messages', 403, 'MSG_010');
  }

  const updated = await prisma.message.update({
    where: { id: msg.id },
    data: {
      content: cleanContent,
      isEdited: true,
      editedAt: new Date(),
    },
    include: { sender: true },
  });

  return serializeMessage(updated, userId);
};

const deleteMessage = async (messageId, userId, isAdmin = false) => {
  const msg = await prisma.message.findFirst({
    where: { OR: [{ id: messageId }, { messageId }] },
  });
  if (!msg) {
    throw new ApiError('Message not found', 404, 'MSG_009');
  }
  if (msg.senderId !== userId && !isAdmin) {
    throw new ApiError('You can only delete your own messages', 403, 'MSG_010');
  }

  await prisma.message.update({
    where: { id: msg.id },
    data: {
      isDeleted: true,
      deletedAt: new Date(),
      deletedBy: userId,
    },
  });

  return { messageId: msg.messageId, id: msg.id, deleted: true };
};

const addReaction = async (messageId, userId, emoji) => {
  if (!emoji) {
    throw new ApiError('Emoji is required', 400, 'VALIDATION_001');
  }

  const msg = await prisma.message.findFirst({
    where: { OR: [{ id: messageId }, { messageId }] },
  });
  if (!msg || msg.isDeleted) {
    throw new ApiError('Message not found', 404, 'MSG_009');
  }

  const reactions = { ...(msg.reactions || {}) };
  const users = new Set(Array.isArray(reactions[emoji]) ? reactions[emoji] : []);
  users.add(userId);
  reactions[emoji] = Array.from(users);

  const updated = await prisma.message.update({
    where: { id: msg.id },
    data: { reactions },
  });

  return {
    id: updated.id,
    messageId: updated.messageId,
    reactions: updated.reactions,
  };
};

const removeReaction = async (messageId, userId, emoji) => {
  const msg = await prisma.message.findFirst({
    where: { OR: [{ id: messageId }, { messageId }] },
  });
  if (!msg) {
    throw new ApiError('Message not found', 404, 'MSG_009');
  }

  const reactions = { ...(msg.reactions || {}) };
  if (Array.isArray(reactions[emoji])) {
    reactions[emoji] = reactions[emoji].filter((id) => id !== userId);
    if (reactions[emoji].length === 0) {
      delete reactions[emoji];
    }
  }

  const updated = await prisma.message.update({
    where: { id: msg.id },
    data: { reactions },
  });

  return {
    id: updated.id,
    messageId: updated.messageId,
    reactions: updated.reactions,
  };
};

const markMessageRead = async (messageId, userId) => {
  const msg = await prisma.message.findFirst({
    where: { OR: [{ id: messageId }, { messageId }] },
  });
  if (!msg) {
    throw new ApiError('Message not found', 404, 'MSG_009');
  }

  const now = new Date();
  const readBy = Array.isArray(msg.readBy) ? [...msg.readBy] : [];
  if (!readBy.some((r) => r.userId === userId)) {
    readBy.push({ userId, readAt: now.toISOString() });
  }

  const updated = await prisma.message.update({
    where: { id: msg.id },
    data: {
      status: 'READ',
      readAt: now,
      readBy,
    },
  });

  return {
    id: updated.id,
    messageId: updated.messageId,
    status: 'read',
    readAt: updated.readAt,
  };
};

const markConversationAsRead = async (conversationId, userId) => {
  const conv = await findConversationForUser(conversationId, userId);
  const now = new Date();

  await prisma.$transaction([
    prisma.conversationParticipant.update({
      where: { conversationId_userId: { conversationId: conv.id, userId } },
      data: { lastReadAt: now },
    }),
    prisma.message.updateMany({
      where: {
        conversationId: conv.id,
        senderId: { not: userId },
        status: { not: 'READ' },
      },
      data: { status: 'READ', readAt: now },
    }),
  ]);

  return { conversationId: conv.id, readAt: now };
};

const createGroupConversation = async (creatorId, { groupName, name, members = [], memberIds = [] }) => {
  const title = sanitizeString(groupName || name || 'Group Chat', 100);
  const rawMembers = members.length ? members : memberIds;
  if (!Array.isArray(rawMembers) || rawMembers.length === 0) {
    throw new ApiError('At least one member is required for a group chat', 400, 'VALIDATION_001');
  }

  const uniqueIds = [...new Set(rawMembers.filter((id) => id && id !== creatorId))];
  const validUsers = await prisma.user.findMany({
    where: { id: { in: uniqueIds }, isDeleted: false },
    select: { id: true },
  });

  const conv = await prisma.conversation.create({
    data: {
      conversationId: generateConversationId(),
      type: 'GROUP',
      createdById: creatorId,
      groupInfo: { name: title },
      participants: {
        create: [
          { userId: creatorId, role: 'OWNER', lastReadAt: new Date() },
          ...validUsers.map((u) => ({ userId: u.id, role: 'MEMBER' })),
        ],
      },
    },
    include: {
      participants: { include: { user: true } },
    },
  });

  return serializeConversation(conv, creatorId, 0);
};

const uploadFileMessage = async (conversationId, sender, file) => {
  if (!file) {
    throw new ApiError('File is required', 400, 'VALIDATION_001');
  }

  const conv = await findConversationForUser(conversationId, sender.id);
  const baseUrl = process.env.CDN_URL || `http://${process.env.HOST || 'localhost'}:${process.env.PORT || 5000}`;
  const downloadUrl = `${baseUrl}/uploads/messages/${file.filename}`;
  const isImage = (file.mimetype || '').startsWith('image/');
  const isVideo = (file.mimetype || '').startsWith('video/');
  const isAudio = (file.mimetype || '').startsWith('audio/');
  const msgType = isImage ? 'IMAGE' : isVideo ? 'VIDEO' : isAudio ? 'AUDIO' : 'FILE';

  const attachment = {
    fileId: `file_${file.filename.split('.')[0]}`,
    fileName: file.originalname,
    fileSize: file.size,
    fileType: file.mimetype,
    downloadUrl,
  };

  const sent = await sendMessage(sender, {
    conversationId: conv.id,
    content: file.originalname,
    type: msgType,
    attachments: [attachment],
  });

  return {
    ...sent,
    ...attachment,
  };
};

const searchMessages = async (userId, { conversationId = null, q = '', limit = 30 } = {}) => {
  const query = String(q || '').trim();
  if (!query) return [];

  const where = {
    isDeleted: false,
    content: { contains: query, mode: 'insensitive' },
    conversation: {
      participants: { some: { userId } },
      ...(conversationId
        ? { OR: [{ id: conversationId }, { conversationId }] }
        : {}),
    },
  };

  const messages = await prisma.message.findMany({
    where,
    include: { sender: true },
    orderBy: { createdAt: 'desc' },
    take: Math.min(100, Math.max(1, Number(limit) || 30)),
  });

  return messages.map((m) => serializeMessage(m, userId));
};

module.exports = {
  getOrCreateDirectConversation,
  sendMessage,
  getConversations,
  getMessages,
  editMessage,
  deleteMessage,
  addReaction,
  removeReaction,
  markMessageRead,
  markConversationAsRead,
  createGroupConversation,
  uploadFileMessage,
  searchMessages,
};
