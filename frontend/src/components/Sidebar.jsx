import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  FiHome,
  FiPhone,
  FiMessageSquare,
  FiUser,
  FiSettings,
  FiLogOut,
  FiX,
  FiVideo,
} from 'react-icons/fi';
import { logout } from '../redux/slices/authSlice';
import authService from '../services/authService';
import socketService from '../services/socketService';

const navigationItems = [
  { label: 'Home', icon: FiHome, href: '/dashboard' },
  { label: 'Calls', icon: FiPhone, href: '/calls' },
  { label: 'Streams', icon: FiVideo, href: '/streams' },
  { label: 'Messages', icon: FiMessageSquare, href: '/messages' },
  { label: 'Profile', icon: FiUser, href: '/profile' },
  { label: 'Settings', icon: FiSettings, href: '/settings' },
];

export default function Sidebar({ open, setOpen }) {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.user);

  const isActive = (path) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch {
      // ignore if token already expired
    }
    socketService.disconnect();
    dispatch(logout());
    navigate('/login');
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-20 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        className={`${
          open ? 'translate-x-0' : '-translate-x-full'
        } fixed lg:static inset-y-0 left-0 z-30 w-64 bg-gray-800 border-r border-gray-700 transition-transform duration-300 ease-in-out overflow-y-auto flex flex-col`}
      >
        <div className="flex items-center justify-between p-6 border-b border-gray-700">
          <Link to="/dashboard" className="text-2xl font-bold text-white">
            VideoStream
          </Link>
          <button
            onClick={() => setOpen(false)}
            className="lg:hidden text-gray-400 hover:text-white"
            aria-label="Close sidebar"
          >
            <FiX size={24} />
          </button>
        </div>

        {user && (
          <Link
            to="/profile"
            className="p-6 border-b border-gray-700 hover:bg-gray-700/40 transition-colors"
          >
            <div className="flex items-center space-x-4">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.displayName}
                  className="w-10 h-10 rounded-full object-cover"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white font-bold">
                  {(user.displayName || user.username || 'U').charAt(0).toUpperCase()}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-white truncate">
                  {user.displayName || user.username}
                </p>
                <p className="text-xs text-gray-400 truncate">@{user.username}</p>
              </div>
            </div>
          </Link>
        )}

        <nav className="flex-1 p-6 space-y-2 overflow-y-auto">
          {navigationItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                to={item.href}
                onClick={() => {
                  if (window.innerWidth < 1024) setOpen(false);
                }}
                className={`flex items-center space-x-3 px-4 py-3 rounded-lg transition-colors ${
                  isActive(item.href)
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-300 hover:bg-gray-700'
                }`}
              >
                <Icon size={20} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-6 border-t border-gray-700 mt-auto sticky bottom-0 bg-gray-800">
          <button
            onClick={handleLogout}
            className="flex items-center space-x-3 w-full px-4 py-3 text-gray-300 hover:bg-gray-700 hover:text-white rounded-lg transition-colors"
          >
            <FiLogOut size={20} />
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
}
