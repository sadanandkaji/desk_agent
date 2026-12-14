import api from './api';

const messageService = {
  getConversations: async (limit = 20, offset = 0) => {
    const res = await api.get('/messages/conversations', { params: { limit, offset } });
    return res.data || [];
  },

  getMessages: async (conversationId, limit = 50, offset = 0) => {
    const res = await api.get(`/messages/conversations/${conversationId}`, {
      params: { limit, offset },
    });
    return res.data || [];
  },

  sendMessage: async (conversationId, messageData) => {
    const res = await api.post('/messages/send', {
      conversationId,
      ...messageData,
    });
    return res.data;
  },

  editMessage: async (messageId, content) => {
    const res = await api.put(`/messages/${messageId}`, { content });
    return res.data;
  },

  deleteMessage: async (messageId) => {
    const res = await api.delete(`/messages/${messageId}`);
    return res.data;
  },

  addReaction: async (messageId, emoji) => {
    const res = await api.post(`/messages/${messageId}/reaction`, { emoji });
    return res.data;
  },

  removeReaction: async (messageId, emoji) => {
    const res = await api.delete(`/messages/${messageId}/reaction`, { params: { emoji } });
    return res.data;
  },

  startConversation: async (userId) => {
    const res = await api.post('/messages/conversations/start', { userId });
    return res.data;
  },

  createGroupConversation: async (groupName, members) => {
    const res = await api.post('/messages/group/create', { groupName, members });
    return res.data;
  },

  sendFile: async (conversationId, file) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await api.post(`/messages/${conversationId}/upload`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  markConversationAsRead: async (conversationId) => {
    const res = await api.post(`/messages/conversations/${conversationId}/read`);
    return res.data;
  },

  sendTypingIndicator: async (conversationId, isTyping = true) => {
    const res = await api.post(`/messages/${conversationId}/typing`, { isTyping });
    return res.data;
  },

  searchMessages: async (conversationId, query) => {
    const res = await api.get('/messages/search', {
      params: { conversationId, q: query },
    });
    return res.data || [];
  },
};

export default messageService;
