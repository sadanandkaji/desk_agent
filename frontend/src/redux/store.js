import { configureStore } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import userReducer from './slices/userSlice';
import callReducer from './slices/callSlice';
import streamReducer from './slices/streamSlice';
import messageReducer from './slices/messageSlice';
import notificationReducer from './slices/notificationSlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    user: userReducer,
    call: callReducer,
    stream: streamReducer,
    message: messageReducer,
    notification: notificationReducer,
  },
});

export default store;
