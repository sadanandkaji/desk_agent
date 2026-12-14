import api from './api';

const notificationService = {
  getNotifications: async ({ page = 1, limit = 30, unreadOnly = false } = {}) => {
    const res = await api.get('/notifications', { params: { page, limit, unreadOnly } });
    return {
      notifications: res.data || [],
      unreadCount: res.unreadCount ?? (res.data || []).filter((n) => !n.isRead).length,
      pagination: res.pagination,
    };
  },

  markAsRead: async (notificationId) => {
    const res = await api.post(`/notifications/${notificationId}/read`);
    return res.data;
  },

  markAllAsRead: async () => {
    const res = await api.post('/notifications/read-all');
    return res.data;
  },

  deleteNotification: async (notificationId) => {
    const res = await api.delete(`/notifications/${notificationId}`);
    return res.data;
  },

  clearAll: async () => {
    const res = await api.delete('/notifications');
    return res.data;
  },
};

export default notificationService;
