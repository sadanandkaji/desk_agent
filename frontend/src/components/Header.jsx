import React, { useState, useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { FiMenu, FiSearch, FiUser, FiVideo } from 'react-icons/fi';
import NotificationDropdown from './NotificationDropdown';
import userService from '../services/userService';
import streamService from '../services/streamService';

export default function Header({ onMenuClick }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState({ users: [], streams: [] });
  const [searching, setSearching] = useState(false);
  const containerRef = useRef(null);
  const navigate = useNavigate();

  const unreadCount = useSelector((state) => state.notification.unreadCount);
  const user = useSelector((state) => state.auth.user);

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
    <header className="bg-gray-800 border-b border-gray-700 sticky top-0 z-10">
      <div className="flex items-center justify-between h-16 px-6">
        <button
          onClick={onMenuClick}
          className="lg:hidden text-gray-400 hover:text-white transition-colors"
          aria-label="Toggle sidebar"
        >
          <FiMenu size={24} />
        </button>

        {/* Search Bar */}
        <div ref={containerRef} className="flex-1 max-w-md ml-4 relative">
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
              className="w-full px-4 py-2 pr-10 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            />
            <button
              type="submit"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
              aria-label="Search"
            >
              <FiSearch size={20} />
            </button>
          </form>

          {searchOpen && searchQuery.trim().length >= 2 && (
            <div className="absolute left-0 right-0 mt-2 bg-gray-800 border border-gray-700 rounded-lg shadow-xl z-50 overflow-hidden">
              {searching ? (
                <p className="p-4 text-sm text-gray-400">Searching...</p>
              ) : searchResults.users.length === 0 && searchResults.streams.length === 0 ? (
                <p className="p-4 text-sm text-gray-400">No matches found</p>
              ) : (
                <div className="max-h-80 overflow-y-auto divide-y divide-gray-700">
                  {searchResults.users.length > 0 && (
                    <div className="p-2">
                      <p className="px-2 py-1 text-xs font-semibold text-gray-400 uppercase">Users</p>
                      {searchResults.users.map((u) => (
                        <Link
                          key={u.id}
                          to={`/profile/${u.id}`}
                          onClick={() => setSearchOpen(false)}
                          className="flex items-center space-x-3 px-2 py-2 rounded hover:bg-gray-700"
                        >
                          <FiUser className="text-blue-400" size={16} />
                          <div>
                            <p className="text-sm font-medium text-white">{u.displayName}</p>
                            <p className="text-xs text-gray-400">@{u.username}</p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                  {searchResults.streams.length > 0 && (
                    <div className="p-2">
                      <p className="px-2 py-1 text-xs font-semibold text-gray-400 uppercase">Streams</p>
                      {searchResults.streams.map((s) => (
                        <Link
                          key={s.id}
                          to={`/streams/${s.streamId || s.id}`}
                          onClick={() => setSearchOpen(false)}
                          className="flex items-center space-x-3 px-2 py-2 rounded hover:bg-gray-700"
                        >
                          <FiVideo className="text-purple-400" size={16} />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-white truncate">{s.title}</p>
                            <p className="text-xs text-gray-400">{s.category}</p>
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
        <div className="flex items-center space-x-4 ml-auto">
          <NotificationDropdown unreadCount={unreadCount} />

          <Link
            to="/profile"
            className="w-10 h-10 rounded-full bg-gradient-to-r from-blue-500 to-purple-600 flex items-center justify-center text-white font-bold hover:shadow-lg transition-shadow overflow-hidden"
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
