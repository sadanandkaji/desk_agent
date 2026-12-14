const express = require('express');
const router = express.Router();

const notificationService = require('../services/notification.service');
const { verifyToken } = require('../middleware/auth.middleware');
const { asyncHandler, ApiError } = require('../middleware/errorHandler.middleware');
const { sendSuccess, sendPaginated } = require('../utils/response');

router.use(verifyToken);

// GET /api/notifications
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { page, limit, unreadOnly } = req.query;
    const { notifications, unreadCount, pagination } = await notificationService.getNotifications(
      req.user.id,
      {
        page,
        limit,
        unreadOnly: unreadOnly === 'true',
      }
    );
    return res.status(200).json({
      success: true,
      data: notifications,
      unreadCount,
      pagination,
      message: 'Notifications retrieved',
      timestamp: new Date().toISOString(),
    });
  })
);

// GET /api/notifications/unread-count
router.get(
  '/unread-count',
  asyncHandler(async (req, res) => {
    const { unreadCount } = await notificationService.getNotifications(req.user.id, { limit: 1 });
    return sendSuccess(res, { unreadCount }, 'Unread count retrieved');
  })
);

// POST /api/notifications/read-all
router.post(
  '/read-all',
  asyncHandler(async (req, res) => {
    const data = await notificationService.markAllAsRead(req.user.id);
    return sendSuccess(res, data, 'All notifications marked as read');
  })
);

// POST /api/notifications/:notificationId/read
router.post(
  '/:notificationId/read',
  asyncHandler(async (req, res) => {
    const updated = await notificationService.markAsRead(req.user.id, req.params.notificationId);
    if (!updated) {
      throw new ApiError('Notification not found', 404, 'NOT_FOUND');
    }
    return sendSuccess(res, updated, 'Notification marked as read');
  })
);

// DELETE /api/notifications/:notificationId
router.delete(
  '/:notificationId',
  asyncHandler(async (req, res) => {
    const deleted = await notificationService.deleteNotification(
      req.user.id,
      req.params.notificationId
    );
    if (!deleted) {
      throw new ApiError('Notification not found', 404, 'NOT_FOUND');
    }
    return sendSuccess(res, null, 'Notification deleted');
  })
);

// DELETE /api/notifications
router.delete(
  '/',
  asyncHandler(async (req, res) => {
    const data = await notificationService.clearAllNotifications(req.user.id);
    return sendSuccess(res, data, 'All notifications cleared');
  })
);

module.exports = router;
