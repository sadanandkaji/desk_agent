import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  activeCall: null,
  callHistory: [],
  incomingCall: null,
  isRinging: false,
  callDuration: 0,
  remoteStream: null,
  localStream: null,
  isLoading: false,
  error: null,
  callMetrics: {
    audioQuality: 0,
    videoQuality: 0,
    latency: 0,
    packetLoss: 0,
  },
};

const callSlice = createSlice({
  name: 'call',
  initialState,
  reducers: {
    // Start call
    startCall: (state, action) => {
      state.activeCall = {
        id: action.payload.id,
        recipientId: action.payload.recipientId,
        recipientName: action.payload.recipientName,
        status: 'pending',
        startTime: new Date(),
      };
      state.isRinging = true;
    },

    // Accept call
    acceptCall: (state, action) => {
      state.activeCall = {
        ...state.activeCall,
        status: 'active',
      };
      state.isRinging = false;
    },

    // Reject call
    rejectCall: (state) => {
      state.activeCall = null;
      state.isRinging = false;
      state.incomingCall = null;
    },

    // End call
    endCall: (state) => {
      if (state.activeCall) {
        state.callHistory.unshift({
          ...state.activeCall,
          duration: state.callDuration,
          endTime: new Date(),
        });
      }
      state.activeCall = null;
      state.isRinging = false;
      state.callDuration = 0;
      state.remoteStream = null;
      state.localStream = null;
    },

    // Incoming call
    setIncomingCall: (state, action) => {
      state.incomingCall = action.payload;
      state.isRinging = true;
    },

    // Set streams
    setLocalStream: (state, action) => {
      state.localStream = action.payload;
    },
    setRemoteStream: (state, action) => {
      state.remoteStream = action.payload;
    },

    // Update duration
    updateCallDuration: (state) => {
      if (state.activeCall) {
        state.callDuration += 1;
      }
    },

    // Set call metrics
    setCallMetrics: (state, action) => {
      state.callMetrics = action.payload;
    },

    // Set call history
    setCallHistory: (state, action) => {
      state.callHistory = action.payload;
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
  startCall,
  acceptCall,
  rejectCall,
  endCall,
  setIncomingCall,
  setLocalStream,
  setRemoteStream,
  updateCallDuration,
  setCallMetrics,
  setCallHistory,
  setLoading,
  setError,
} = callSlice.actions;

export default callSlice.reducer;
