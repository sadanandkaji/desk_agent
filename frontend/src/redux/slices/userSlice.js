import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  profile: null,
  users: [],
  searchResults: [],
  followers: [],
  following: [],
  stats: null,
  isLoading: false,
  error: null,
};

const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {
    setProfile: (state, action) => {
      state.profile = action.payload;
    },
    setUsers: (state, action) => {
      state.users = action.payload;
    },
    setSearchResults: (state, action) => {
      state.searchResults = action.payload;
    },
    setFollowers: (state, action) => {
      state.followers = action.payload;
    },
    setFollowing: (state, action) => {
      state.following = action.payload;
    },
    setStats: (state, action) => {
      state.stats = action.payload;
    },
    setLoading: (state, action) => {
      state.isLoading = action.payload;
    },
    setError: (state, action) => {
      state.error = action.payload;
    },
    addFollower: (state, action) => {
      state.followers.push(action.payload);
      if (state.stats) state.stats.totalFollowers += 1;
    },
    removeFollower: (state, action) => {
      state.followers = state.followers.filter(f => f.id !== action.payload);
      if (state.stats) state.stats.totalFollowers -= 1;
    },
  },
});

export const {
  setProfile,
  setUsers,
  setSearchResults,
  setFollowers,
  setFollowing,
  setStats,
  setLoading,
  setError,
  addFollower,
  removeFollower,
} = userSlice.actions;

export default userSlice.reducer;
