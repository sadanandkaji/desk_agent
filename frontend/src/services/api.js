import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const API_TIMEOUT = Number(import.meta.env.VITE_API_TIMEOUT) || 15000;

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: API_TIMEOUT,
});

// Attach JWT access token to outgoing requests
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('accessToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

const AUTH_SKIP_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh-token',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/2fa/verify',
];

let refreshPromise = null;

api.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    const originalRequest = error.config || {};
    const status = error.response?.status;
    const url = originalRequest.url || '';
    const shouldSkipRefresh = AUTH_SKIP_REFRESH_PATHS.some((p) => url.includes(p));

    if (status === 401 && !originalRequest._retry && !shouldSkipRefresh) {
      const refreshToken = localStorage.getItem('refreshToken');
      if (refreshToken) {
        originalRequest._retry = true;
        try {
          if (!refreshPromise) {
            refreshPromise = axios
              .post(`${API_BASE_URL}/auth/refresh-token`, { refreshToken })
              .finally(() => {
                refreshPromise = null;
              });
          }

          const refreshRes = await refreshPromise;
          const payload = refreshRes.data?.data || refreshRes.data || {};
          const newAccessToken = payload.accessToken;
          const newRefreshToken = payload.refreshToken;

          if (newAccessToken) {
            localStorage.setItem('accessToken', newAccessToken);
            if (newRefreshToken) {
              localStorage.setItem('refreshToken', newRefreshToken);
            }
            originalRequest.headers = originalRequest.headers || {};
            originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
            return api(originalRequest);
          }
        } catch {
          localStorage.removeItem('accessToken');
          localStorage.removeItem('refreshToken');
          if (window.location.pathname !== '/login') {
            window.location.href = '/login';
          }
        }
      }
    }

    const serverError = error.response?.data;
    const normalizedError = new Error(
      serverError?.message || error.message || 'An unexpected error occurred'
    );
    normalizedError.status = status;
    normalizedError.code = serverError?.code || 'NETWORK_ERROR';
    normalizedError.errors = serverError?.errors || [];
    normalizedError.response = error.response;

    return Promise.reject(normalizedError);
  }
);

export default api;
export { API_BASE_URL };
