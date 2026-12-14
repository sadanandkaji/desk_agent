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
    <header className="glass-panel rounded-2xl sm:rounded-3xl sticky top-0 z-20">
      <div className="flex items-center justify-between h-14 sm:h-16 px-3 sm:px-5 gap-2 sm:gap-4">
        <button
          onClick={onMenuClick}
          className="lg:hidden p-2 rounded-full glass-pill text-slate-700 dark:text-slate-200 hover:scale-105 transition-all"
          aria-label="Toggle sidebar"
        >
          <FiMenu size={20} />
        </button>

        {/* Pill Droplet Search Bar */}
        <div ref={containerRef} className="flex-1 max-w-md relative">
          <form onSubmit={handleSearchSubmit} className="relative">
            <input
              type="text"
              placeholder="Search users, live streams..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => setSearchOpen(true)}
              className="w-full px-4 py-2 pr-10 rounded-full text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-400 border"
            />
            <button
              type="submit"
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-300 hover:text-blue-500"
              aria-label="Search"
            >
              <FiSearch size={17} />
            </button>
          </form>

          {searchOpen && searchQuery.trim().length >= 2 && (
            <div className="absolute left-0 right-0 mt-2.5 glass-panel rounded-2xl z-50 overflow-hidden animate-scaleIn">
              {searching ? (
                <p className="p-4 text-sm text-slate-500 dark:text-slate-300">Searching...</p>
              ) : searchResults.users.length === 0 && searchResults.streams.length === 0 ? (
                <p className="p-4 text-sm text-slate-500 dark:text-slate-300">No matches found</p>
              ) : (
                <div className="max-h-80 overflow-y-auto divide-y divide-white/15 dark:divide-white/10">
                  {searchResults.users.length > 0 && (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">
                        Users
                      </p>
                      {searchResults.users.map((u) => (
                        <Link
                          key={u.id}
                          to={`/profile/${u.id}`}
                          onClick={() => setSearchOpen(false)}
                          className="flex items-center space-x-3 px-2.5 py-2 rounded-xl hover:bg-white/40 dark:hover:bg-white/10"
                        >
                          <FiUser className="text-sky-500 flex-shrink-0" size={16} />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {u.displayName}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              @{u.username}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                  {searchResults.streams.length > 0 && (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">
                        Streams
                      </p>
                      {searchResults.streams.map((s) => (
                        <Link
                          key={s.id}
                          to={`/streams/${s.streamId || s.id}`}
                          onClick={() => setSearchOpen(false)}
                          className="flex items-center space-x-3 px-2.5 py-2 rounded-xl hover:bg-white/40 dark:hover:bg-white/10"
                        >
                          <FiVideo className="text-purple-500 flex-shrink-0" size={16} />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {s.title}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">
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

        {/* Right Side Droplet Controls */}
        <div className="flex items-center space-x-2 sm:space-x-2.5 ml-auto">
          {/* Live Status Droplet */}
          <div
            className="hidden md:flex items-center space-x-1.5 px-3 py-1.5 rounded-full glass-pill text-xs font-semibold"
            title={socketOnline ? 'Real-time connection active' : 'Reconnecting...'}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                socketOnline ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)] animate-pulse' : 'bg-amber-400'
              }`}
            />
            <span className="text-slate-700 dark:text-slate-200">
              {socketOnline ? 'Live' : 'Syncing'}
            </span>
          </div>

          {/* Glass Theme Toggle Droplet */}
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2.5 rounded-full glass-pill text-slate-700 dark:text-amber-300 hover:scale-105 active:scale-95 transition-all"
            title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            aria-label="Toggle theme"
          >
            {isDark ? <FiSun size={18} /> : <FiMoon size={18} />}
          </button>

          {/* Notifications */}
          <NotificationDropdown unreadCount={unreadCount} />

          {/* Glowing Avatar Droplet */}
          <Link
            to="/profile"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-sky-400 via-blue-600 to-purple-600 flex items-center justify-center text-white font-bold ring-2 ring-white/50 hover:scale-105 transition-all shadow-lg overflow-hidden flex-shrink-0"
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
