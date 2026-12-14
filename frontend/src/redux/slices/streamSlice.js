import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  activeStream: null,
  streams: [],
  viewingStream: null,
  streamMetrics: {
    viewers: 0,
    peakViewers: 0,
    duration: 0,
    quality: '720p',
  },
  isStreaming: false,
  isLoading: false,
  error: null,
  streamSettings: {
    title: '',
    description: '',
    category: 'gaming',
    isPublic: true,
    allowChat: true,
  },
};

const streamSlice = createSlice({
  name: 'stream',
  initialState,
  reducers: {
    // Start streaming
    startStreamingStart: (state) => {
      state.isLoading = true;
    },
    startStreamingSuccess: (state, action) => {
      state.isLoading = false;
      state.activeStream = action.payload;
      state.isStreaming = true;
      state.streamMetrics = {
        viewers: 0,
        peakViewers: 0,
        duration: 0,
        quality: '720p',
      };
    },
    startStreamingFailure: (state, action) => {
      state.isLoading = false;
      state.error = action.payload;
    },

    // Stop streaming
    stopStreaming: (state) => {
      state.activeStream = null;
      state.isStreaming = false;
      state.streamMetrics = {
        viewers: 0,
        peakViewers: 0,
        duration: 0,
        quality: '720p',
      };
    },

    // Set viewing stream
    setViewingStream: (state, action) => {
      state.viewingStream = action.payload;
    },

    // Update stream metrics
    updateStreamMetrics: (state, action) => {
      state.streamMetrics = {
        ...state.streamMetrics,
        ...action.payload,
      };
    },

    // Set streams
    setStreams: (state, action) => {
      state.streams = action.payload;
    },

    // Set stream settings
    setStreamSettings: (state, action) => {
      state.streamSettings = {
        ...state.streamSettings,
        ...action.payload,
      };
    },

    // Set loading
    setLoading: (state, action) => {
      state.isLoading = action.payload;
    },

    // Set error
    setError: (state, action) => {
      state.error = action.payload;
    },
  },
});

export const {
  startStreamingStart,
  startStreamingSuccess,
  startStreamingFailure,
  stopStreaming,
  setViewingStream,
  updateStreamMetrics,
  setStreams,
  setStreamSettings,
  setLoading,
  setError,
} = streamSlice.actions;

export default streamSlice.reducer;
