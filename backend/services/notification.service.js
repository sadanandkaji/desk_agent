const { prisma } = require('../config/prisma');
const { generateNotificationId } = require('../utils/ids');
const { serializeNotification } = require('../utils/serializers');
const { buildPagination } = require('../utils/response');

let ioInstance = null;

const setSocketIO = (io) => {
  ioInstance = io;
};

const createNotification = async ({
  recipientId,
  type,
  title,
  message,
  priority = 'NORMAL',
  relatedEntity = null,
  sender = null,
  channels = { in_app: true, email: false, push: true },
}) => {
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days TTL per spec

  const notif = await prisma.notification.create({
    data: {
      notificationId: generateNotificationId(),
      recipientId,
      type,
      title,
      message,
      priority: String(priority).toUpperCase(),
      relatedEntity,
      senderId: sender?.id || sender?.userId || null,
      senderUsername: sender?.username || null,
      senderDisplayName: sender?.displayName || null,
      senderAvatarUrl: sender?.avatarUrl || null,
      channels,
      expiresAt,
    },
  });

  const serialized = serializeNotification(notif);

  if (ioInstance) {
    ioInstance.to(`user:${recipientId}`).emit('notification:new', serialized);
  }

  return serialized;
};

const getNotifications = async (userId, { page = 1, limit = 20, unreadOnly = false } = {}) => {
  const take = Math.min(100, Math.max(1, Number(limit) || 20));
  const currentPage = Math.max(1, Number(page) || 1);
  const skip = (currentPage - 1) * take;

  const where = {
    recipientId: userId,
    ...(unreadOnly ? { isRead: false } : {}),
  };

  const [items, totalItems, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { recipientId: userId, isRead: false } }),
  ]);

  return {
    notifications: items.map(serializeNotification),
    unreadCount,
    pagination: buildPagination({ page: currentPage, limit: take, totalItems }),
  };
};

const markAsRead = async (userId, notificationId) => {
  const existing = await prisma.notification.findFirst({
    where: {
      recipientId: userId,
      OR: [{ id: notificationId }, { notificationId }],
    },
  });

  if (!existing) return null;

  const updated = await prisma.notification.update({
    where: { id: existing.id },
    data: { isRead: true, readAt: new Date() },
  });

  return serializeNotification(updated);
};

const markAllAsRead = async (userId) => {
  const result = await prisma.notification.updateMany({
    where: { recipientId: userId, isRead: false },
    data: { isRead: true, readAt: new Date() },
  });
  return { updatedCount: result.count };
};

const deleteNotification = async (userId, notificationId) => {
  const existing = await prisma.notification.findFirst({
    where: {
      recipientId: userId,
      OR: [{ id: notificationId }, { notificationId }],
    },
  });

  if (!existing) return false;

  await prisma.notification.delete({ where: { id: existing.id } });
  return true;
};

const clearAllNotifications = async (userId) => {
  const result = await prisma.notification.deleteMany({
    where: { recipientId: userId },
  });
  return { deletedCount: result.count };
};

module.exports = {
  setSocketIO,
  createNotification,
  getNotifications,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  clearAllNotifications,
};
