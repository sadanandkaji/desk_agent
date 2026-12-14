import api from './api';

const streamService = {
  getLiveStreams: async ({ category = null, search = null, sort = 'trending', limit = 20, page = 1 } = {}) => {
    const res = await api.get('/streams/live', {
      params: {
        limit,
        page,
        sort,
        ...(category && category !== 'all' ? { category } : {}),
        ...(search ? { search } : {}),
      },
    });
    return res.data || [];
  },

  getUserStreams: async (userId, limit = 20, page = 1) => {
    const res = await api.get(`/users/${userId}/streams`, { params: { limit, page } });
    return res.data || [];
  },

  startStream: async (streamData) => {
    const res = await api.post('/streams/start', streamData);
    return res.data;
  },

  endStream: async (streamId) => {
    const res = await api.post(`/streams/${streamId}/end`);
    return res.data;
  },

  getStreamDetails: async (streamId) => {
    const res = await api.get(`/streams/${streamId}`);
    return res.data;
  },

  updateStreamInfo: async (streamId, streamData) => {
    const res = await api.put(`/streams/${streamId}`, streamData);
    return res.data;
  },

  getStreamViewers: async (streamId) => {
    const res = await api.get(`/streams/${streamId}/viewers`);
    return res.data;
  },

  recordStream: async (streamId) => {
    const res = await api.post(`/streams/${streamId}/record`);
    return res.data;
  },

  getStreamAnalytics: async (streamId, timeRange = '24hours') => {
    const res = await api.get(`/streams/${streamId}/analytics`, { params: { timeRange } });
    return res.data;
  },

  getStreamVOD: async (streamId) => {
    const res = await api.get(`/streams/${streamId}/vod`);
    return res.data;
  },

  scheduleStream: async (streamData) => {
    const res = await api.post('/streams/schedule', streamData);
    return res.data;
  },

  likeStream: async (streamId) => {
    const res = await api.post(`/streams/${streamId}/like`);
    return res.data;
  },

  addStreamComment: async (streamId, text) => {
    const res = await api.post(`/streams/${streamId}/comments`, { text });
    return res.data;
  },

  searchStreams: async (query, filters = {}) => {
    const res = await api.get('/streams/search', { params: { q: query, ...filters } });
    return res.data || [];
  },
};

export default streamService;
