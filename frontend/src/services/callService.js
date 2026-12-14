import api from './api';

const callService = {
  initiateCall: async (recipientId, callType = 'one-to-one', mediaType = 'video', extra = {}) => {
    const res = await api.post('/calls/initiate', { recipientId, callType, mediaType, ...extra });
    return res.data;
  },

  acceptCall: async (callId) => {
    const res = await api.post(`/calls/${callId}/accept`);
    return res.data;
  },

  rejectCall: async (callId, reason = 'busy') => {
    const res = await api.post(`/calls/${callId}/reject`, { reason });
    return res.data;
  },

  endCall: async (callId, payload = {}) => {
    const res = await api.post(`/calls/${callId}/end`, payload);
    return res.data;
  },

  getCallHistory: async ({ page = 1, limit = 20, status = null } = {}) => {
    const res = await api.get('/calls/history', {
      params: { page, limit, ...(status && status !== 'all' ? { status } : {}) },
    });
    return res.data || [];
  },

  getIncomingCalls: async () => {
    const res = await api.get('/calls/incoming');
    return res.data || [];
  },

  getActiveCalls: async () => {
    const res = await api.get('/calls/active');
    return res.data || [];
  },

  getCallDetails: async (callId) => {
    const res = await api.get(`/calls/${callId}`);
    return res.data;
  },

  recordCall: async (callId) => {
    const res = await api.post(`/calls/${callId}/record`);
    return res.data;
  },

  stopRecording: async (callId) => {
    const res = await api.post(`/calls/${callId}/stop-record`);
    return res.data;
  },

  getCallRecordings: async (limit = 20, page = 1) => {
    const res = await api.get('/calls/recordings', { params: { limit, page } });
    return res.data || [];
  },

  submitQualityReport: async (callId, report) => {
    const res = await api.post(`/calls/${callId}/quality-report`, report);
    return res.data;
  },

  createGroupCall: async (participants, title = 'Group Call', mediaType = 'video') => {
    const res = await api.post('/calls/group/create', { participants, title, mediaType });
    return res.data;
  },
};

export default callService;
