import React, { useState, useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { FiMenu, FiSearch, FiUser, FiVideo, FiSun, FiMoon } from 'react-icons/fi';
import NotificationDropdown from './NotificationDropdown';
import userService from '../services/userService';
import streamService from '../services/streamService';
import socketService from '../services/socketService';
import { useTheme } from '../context/ThemeContext';

export default function Header({ onMenuClick }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState({ users: [], streams: [] });
  const [searching, setSearching] = useState(false);
  const [socketOnline, setSocketOnline] = useState(() => Boolean(socketService.getSocket()?.connected));
  const containerRef = useRef(null);
  const navigate = useNavigate();

  const { isDark, toggleTheme } = useTheme();
  const unreadCount = useSelector((state) => state.notification.unreadCount);
  const user = useSelector((state) => state.auth.user);

  useEffect(() => {
    const onConnect = () => setSocketOnline(true);
    const onDisconnect = () => setSocketOnline(false);

    const checkInterval = setInterval(() => {
      setSocketOnline(Boolean(socketService.getSocket()?.connected));
    }, 2500);

    socketService.on('connect', onConnect);
    socketService.on('disconnect', onDisconnect);

    return () => {
      clearInterval(checkInterval);
      socketService.off('connect', onConnect);
      socketService.off('disconnect', onDisconnect);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults({ users: [], streams: [] });
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setSearching(true);
        const [users, streams] = await Promise.all([
          userService.searchUsers(q, 5).catch(() => []),
          streamService.searchStreams(q, { limit: 5 }).catch(() => []),
        ]);
        setSearchResults({ users, streams });
      } finally {
        setSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      setSearchOpen(false);
      navigate(`/streams?search=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const userInitial = (user?.displayName || user?.username || 'U').charAt(0).toUpperCase();

  return (
    <header className="bg-white/90 dark:bg-gray-800/95 backdrop-blur-md border-b border-slate-200 dark:border-gray-700 sticky top-0 z-20">
      <div className="flex items-center justify-between h-16 px-3 sm:px-6 gap-2 sm:gap-4">
        <button
          onClick={onMenuClick}
          className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-gray-400 hover:bg-slate-100 dark:hover:bg-gray-700 hover:text-slate-900 dark:hover:text-white transition-colors"
          aria-label="Toggle sidebar"
        >
          <FiMenu size={22} />
        </button>

        {/* Search Bar */}
        <div ref={containerRef} className="flex-1 max-w-md relative">
          <form onSubmit={handleSearchSubmit} className="relative">
            <input
              type="text"
              placeholder="Search users, streams..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => setSearchOpen(true)}
              className="w-full px-3.5 sm:px-4 py-2 pr-9 bg-slate-100 dark:bg-gray-700 border border-slate-200 dark:border-gray-600 rounded-xl text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-400 focus:outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-white"
              aria-label="Search"
            >
              <FiSearch size={18} />
            </button>
          </form>

          {searchOpen && searchQuery.trim().length >= 2 && (
            <div className="absolute left-0 right-0 mt-2 bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 rounded-xl shadow-xl z-50 overflow-hidden animate-fadeIn">
              {searching ? (
                <p className="p-4 text-sm text-slate-500 dark:text-gray-400">Searching...</p>
              ) : searchResults.users.length === 0 && searchResults.streams.length === 0 ? (
                <p className="p-4 text-sm text-slate-500 dark:text-gray-400">No matches found</p>
              ) : (
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-200 dark:divide-gray-700">
                  {searchResults.users.length > 0 && (
                    <div className="p-2">
                      <p className="px-2 py-1 text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase">
                        Users
                      </p>
                      {searchResults.users.map((u) => (
                        <Link
                          key={u.id}
                          to={`/profile/${u.id}`}
                          onClick={() => setSearchOpen(false)}
                          className="flex items-center space-x-3 px-2 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-gray-700"
                        >
                          <FiUser className="text-blue-500 flex-shrink-0" size={16} />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                              {u.displayName}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-gray-400 truncate">
                              @{u.username}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                  {searchResults.streams.length > 0 && (
                    <div className="p-2">
                      <p className="px-2 py-1 text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase">
                        Streams
                      </p>
                      {searchResults.streams.map((s) => (
                        <Link
                          key={s.id}
                          to={`/streams/${s.streamId || s.id}`}
                          onClick={() => setSearchOpen(false)}
                          className="flex items-center space-x-3 px-2 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-gray-700"
                        >
                          <FiVideo className="text-purple-500 flex-shrink-0" size={16} />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                              {s.title}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-gray-400 capitalize">
                              {s.category}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Side Actions */}
        <div className="flex items-center space-x-1.5 sm:space-x-3 ml-auto">
          {/* Real-time status badge */}
          <div
            className="hidden md:flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-gray-700/70 border border-slate-200 dark:border-gray-600 text-xs font-medium"
            title={socketOnline ? 'Real-time connection active' : 'Reconnecting...'}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                socketOnline ? 'bg-green-500 animate-pulse' : 'bg-amber-400'
              }`}
            />
            <span className="text-slate-600 dark:text-gray-300">
              {socketOnline ? 'Live' : 'Syncing'}
            </span>
          </div>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-xl bg-slate-100 dark:bg-gray-700 text-slate-700 dark:text-amber-300 hover:bg-slate-200 dark:hover:bg-gray-600 border border-slate-200 dark:border-gray-600 transition-all active:scale-95"
            title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            aria-label="Toggle theme"
          >
            {isDark ? <FiSun size={18} /> : <FiMoon size={18} />}
          </button>

          {/* Notifications */}
          <NotificationDropdown unreadCount={unreadCount} />

          {/* User Avatar */}
          <Link
            to="/profile"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-r from-blue-500 to-purple-600 flex items-center justify-center text-white font-bold hover:shadow-lg transition-all hover:scale-105 overflow-hidden flex-shrink-0"
            title={user?.displayName || 'Profile'}
          >
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt={user.displayName} className="w-full h-full object-cover" />
            ) : (
              userInitial
            )}
          </Link>
        </div>
      </div>
    </header>
  );
}
