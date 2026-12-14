import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  conversations: [],
  currentConversation: null,
  messages: [],
  activeUsers: [],
  unreadCount: 0,
  isLoading: false,
  error: null,
  typingUsers: [],
};

const messageSlice = createSlice({
  name: 'message',
  initialState,
  reducers: {
    // Set conversations
    setConversations: (state, action) => {
      state.conversations = action.payload;
    },

    // Set current conversation
    setCurrentConversation: (state, action) => {
      state.currentConversation = action.payload;
      state.unreadCount = 0;
    },

    // Add message
    addMessage: (state, action) => {
      state.messages.push(action.payload);
      if (state.currentConversation) {
        state.currentConversation.lastMessage = action.payload.content;
        state.currentConversation.lastMessageTimestamp = new Date();
      }
    },

    // Set messages
    setMessages: (state, action) => {
      state.messages = action.payload;
    },

    // Update message (edit/delete)
    updateMessage: (state, action) => {
      const index = state.messages.findIndex(m => m.id === action.payload.id);
      if (index > -1) {
        state.messages[index] = action.payload;
      }
    },

    // Delete message
    deleteMessage: (state, action) => {
      state.messages = state.messages.filter(m => m.id !== action.payload);
    },

    // Add reaction
    addReaction: (state, action) => {
      const { messageId, emoji, userId } = action.payload;
      const message = state.messages.find(m => m.id === messageId);
      if (message) {
        if (!message.reactions) message.reactions = {};
        if (!message.reactions[emoji]) message.reactions[emoji] = [];
        if (!message.reactions[emoji].includes(userId)) {
          message.reactions[emoji].push(userId);
        }
      }
    },

    // Remove reaction
    removeReaction: (state, action) => {
      const { messageId, emoji, userId } = action.payload;
      const message = state.messages.find(m => m.id === messageId);
      if (message && message.reactions && message.reactions[emoji]) {
        message.reactions[emoji] = message.reactions[emoji].filter(id => id !== userId);
        if (message.reactions[emoji].length === 0) {
          delete message.reactions[emoji];
        }
      }
    },

    // Set active users
    setActiveUsers: (state, action) => {
      state.activeUsers = action.payload;
    },

    // Update unread count
    updateUnreadCount: (state, action) => {
      state.unreadCount = action.payload;
    },

    // Set typing users
    setTypingUsers: (state, action) => {
      state.typingUsers = action.payload;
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
  setConversations,
  setCurrentConversation,
  addMessage,
  setMessages,
  updateMessage,
  deleteMessage,
  addReaction,
  removeReaction,
  setActiveUsers,
  updateUnreadCount,
  setTypingUsers,
  setLoading,
  setError,
} = messageSlice.actions;

export default messageSlice.reducer;
