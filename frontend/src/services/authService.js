import api from './api';

const authService = {
  register: async (userData) => api.post('/auth/register', userData),

  login: async (email, password, rememberMe = false) =>
    api.post('/auth/login', { email, password, rememberMe }),

  logout: async () => {
    const refreshToken = localStorage.getItem('refreshToken');
    return api.post('/auth/logout', { refreshToken });
  },

  getCurrentUser: async () => api.get('/auth/me'),

  verifyEmail: async (token) => api.post('/auth/verify-email', { token }),

  resendVerificationEmail: async (email) =>
    api.post('/auth/resend-verification-email', { email }),

  refreshToken: async (refreshToken) => api.post('/auth/refresh-token', { refreshToken }),

  forgotPassword: async (email) => api.post('/auth/forgot-password', { email }),

  resetPassword: async (token, newPassword) =>
    api.post('/auth/reset-password', { token, newPassword }),

  changePassword: async (currentPassword, newPassword) =>
    api.post('/auth/change-password', { currentPassword, newPassword }),

  enable2FA: async (method = 'email') => api.post('/auth/2fa/enable', { method }),

  verify2FA: async (code, tempToken = null) =>
    api.post('/auth/2fa/verify', { code, tempToken }),

  disable2FA: async (password) => api.post('/auth/2fa/disable', { password }),

  getSessions: async () => api.get('/auth/sessions'),

  revokeSession: async (sessionId) => api.delete(`/auth/sessions/${sessionId}`),
};

export default authService;
