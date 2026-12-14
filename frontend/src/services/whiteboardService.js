import api from './api';

const whiteboardService = {
  createBoard: async (payload = {}) => {
    const res = await api.post('/boards', payload);
    return res.data;
  },

  listBoards: async (limit = 30) => {
    const res = await api.get('/boards', { params: { limit } });
    return res.data || [];
  },

  getBoard: async (boardId) => {
    const res = await api.get(`/boards/${boardId}`);
    return res.data;
  },

  getOrCreateRoomBoard: async (roomId, { title = null, allowEditing = false } = {}) => {
    const res = await api.get(`/boards/room/${encodeURIComponent(roomId)}`, {
      params: {
        ...(title ? { title } : {}),
        allowEditing,
      },
    });
    return res.data;
  },

  saveBoard: async (boardId, payload) => {
    const res = await api.put(`/boards/${boardId}`, payload);
    return res.data;
  },

  deleteBoard: async (boardId) => {
    const res = await api.delete(`/boards/${boardId}`);
    return res.data;
  },
};

export default whiteboardService;
