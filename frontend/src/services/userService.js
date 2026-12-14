import api from './api';

const userService = {
  searchUsers: async (q = '', limit = 20, offset = 0) => {
    const res = await api.get('/users/search', { params: { q, limit, offset } });
    return res.data || [];
  },

  getUserProfile: async (userId) => {
    const res = await api.get(`/users/${userId}`);
    return res.data;
  },

  updateUserProfile: async (userId, profileData) => {
    const res = await api.put(`/users/${userId}`, profileData);
    return res.data;
  },

  uploadAvatar: async (userId, file) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await api.put(`/users/${userId}/avatar`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  getUserStats: async (userId, timeRange = '30days') => {
    const res = await api.get(`/users/${userId}/statistics`, { params: { timeRange } });
    return res.data;
  },

  getUserSettings: async (userId) => {
    const res = await api.get(`/users/${userId}/settings`);
    return res.data;
  },

  updateUserSettings: async (userId, settings) => {
    const res = await api.put(`/users/${userId}/settings`, settings);
    return res.data;
  },

  getUserFollowers: async (userId, limit = 20, page = 1) => {
    const res = await api.get(`/users/${userId}/followers`, { params: { limit, page } });
    return res.data || [];
  },

  getUserFollowing: async (userId, limit = 20, page = 1) => {
    const res = await api.get(`/users/${userId}/following`, { params: { limit, page } });
    return res.data || [];
  },

  followUser: async (userId) => {
    const res = await api.post(`/users/${userId}/follow`);
    return res.data;
  },

  unfollowUser: async (userId) => {
    const res = await api.delete(`/users/${userId}/follow`);
    return res.data;
  },

  deleteAccount: async (userId, password, reason = '') => {
    const res = await api.delete(`/users/${userId}`, { data: { password, reason } });
    return res.data;
  },
};

export default userService;
