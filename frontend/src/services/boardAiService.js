import axios from 'axios';
import api from './api';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const refreshAccessToken = async () => {
  const refreshToken = localStorage.getItem('refreshToken');
  if (!refreshToken) return null;
  const res = await axios.post(`${API_BASE_URL}/auth/refresh-token`, { refreshToken });
  const payload = res.data?.data || res.data || {};
  if (payload.accessToken) {
    localStorage.setItem('accessToken', payload.accessToken);
    if (payload.refreshToken) {
      localStorage.setItem('refreshToken', payload.refreshToken);
    }
    return payload.accessToken;
  }
  return null;
};

const parseSseBuffer = (buffer, onEvent) => {
  const frames = buffer.split('\n\n');
  const remainder = frames.pop() || '';

  for (const frame of frames) {
    if (!frame.trim()) continue;
    let eventName = 'message';
    const dataLines = [];
    for (const line of frame.split('\n')) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length === 0) continue;
    const rawData = dataLines.join('\n');
    try {
      onEvent(eventName, JSON.parse(rawData));
    } catch {
      onEvent(eventName, { text: rawData });
    }
  }

  return remainder;
};

const boardAiService = {
  getStatus: async (boardId) => {
    const res = await api.get(`/boards/${encodeURIComponent(boardId)}/ai/status`);
    return res.data;
  },

  getHistory: async (boardId, limit = 30) => {
    const res = await api.get(`/boards/${encodeURIComponent(boardId)}/ai/history`, {
      params: { limit },
    });
    return res.data || { sessionId: null, messages: [], runningSummary: null };
  },

  clearHistory: async (boardId) => {
    const res = await api.delete(`/boards/${encodeURIComponent(boardId)}/ai/history`);
    return res.data;
  },

  getMemories: async (boardId) => {
    const res = await api.get(`/boards/${encodeURIComponent(boardId)}/ai/memory`);
    return res.data || { boardMemories: [], userMemories: [], runningSummary: null };
  },

  createMemory: async (boardId, payload) => {
    const res = await api.post(`/boards/${encodeURIComponent(boardId)}/ai/memory`, payload);
    return res.data;
  },

  deleteMemory: async (boardId, memoryId) => {
    const res = await api.delete(
      `/boards/${encodeURIComponent(boardId)}/ai/memory/${encodeURIComponent(memoryId)}`
    );
    return res.data;
  },

  clearMemories: async (boardId, scope = 'board') => {
    const res = await api.delete(`/boards/${encodeURIComponent(boardId)}/ai/memory`, {
      params: { scope },
    });
    return res.data;
  },

  streamExplain: async (boardId, payload, { onEvent, signal } = {}) => {
    const url = `${API_BASE_URL}/boards/${encodeURIComponent(boardId)}/ai/explain`;

    const doFetch = (token) =>
      fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ ...payload, stream: true }),
        signal,
      });

    let token = localStorage.getItem('accessToken');
    let response = await doFetch(token);

    // Retry once on 401 after refreshing token
    if (response.status === 401) {
      const nextToken = await refreshAccessToken().catch(() => null);
      if (nextToken) {
        response = await doFetch(nextToken);
      }
    }

    if (!response.ok) {
      let errBody = {};
      try {
        errBody = await response.json();
      } catch {
        // non-JSON error
      }
      const err = new Error(errBody.message || `AI request failed (${response.status})`);
      err.code = errBody.code || 'AI_007';
      err.statusCode = response.status;
      err.retryAfter = errBody.retryAfter;
      throw err;
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('text/event-stream') || !response.body) {
      const json = await response.json();
      const data = json.data || json;
      if (onEvent) {
        if (data.answer) onEvent('delta', { text: data.answer });
        if (data.suggestedNote) onEvent('tool_suggestion', data.suggestedNote);
        onEvent('done', data);
      }
      return data;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      buffer = parseSseBuffer(buffer, (eventName, data) => {
        if (onEvent) onEvent(eventName, data);
      });
    }

    if (buffer.trim()) {
      parseSseBuffer(`${buffer}\n\n`, (eventName, data) => {
        if (onEvent) onEvent(eventName, data);
      });
    }

    return null;
  },
};

export default boardAiService;
