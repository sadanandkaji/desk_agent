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
  FiDroplet,
  FiEdit3,
} from 'react-icons/fi';
import { logout } from '../redux/slices/authSlice';
import authService from '../services/authService';
import socketService from '../services/socketService';

const navigationItems = [
  { label: 'Home', icon: FiHome, href: '/dashboard' },
  { label: 'Calls', icon: FiPhone, href: '/calls' },
  { label: 'Streams', icon: FiVideo, href: '/streams' },
  { label: 'Board', icon: FiEdit3, href: '/board' },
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
          className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-20 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        className={`${
          open ? 'translate-x-0' : '-translate-x-[110%]'
        } fixed lg:static inset-y-2 left-2 lg:my-3 lg:ml-3 z-30 w-64 glass-panel rounded-3xl transition-transform duration-300 ease-out overflow-hidden flex flex-col`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between px-5 py-5 border-b border-white/15 dark:border-white/10">
          <Link to="/dashboard" className="flex items-center space-x-2.5 group">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-sky-400 via-blue-600 to-purple-600 flex items-center justify-center text-white shadow-lg glass-droplet-btn">
              <FiDroplet size={18} />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight bg-gradient-to-r from-sky-500 via-blue-500 to-purple-500 bg-clip-text text-transparent">
                Desk
              </span>
              <span className="block text-[10px] font-semibold tracking-wider text-slate-500 dark:text-slate-400 -mt-1">
                from KapardinLabs
              </span>
            </div>
          </Link>
          <button
            onClick={() => setOpen(false)}
            className="lg:hidden p-1.5 rounded-full glass-pill text-slate-600 dark:text-gray-300 hover:text-blue-500"
            aria-label="Close sidebar"
          >
            <FiX size={18} />
          </button>
        </div>

        {/* User Glass Pill */}
        {user && (
          <div className="px-4 pt-4">
            <Link
              to="/profile"
              onClick={() => {
                if (window.innerWidth < 1024) setOpen(false);
              }}
              className="flex items-center space-x-3 p-3 rounded-2xl glass-pill hover:scale-[1.01] transition-all"
            >
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.displayName}
                  className="w-10 h-10 rounded-full object-cover ring-2 ring-white/50"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-sky-400 via-blue-600 to-purple-600 flex items-center justify-center text-white font-bold shadow-md ring-2 ring-white/40 flex-shrink-0">
                  {(user.displayName || user.username || 'U').charAt(0).toUpperCase()}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {user.displayName || user.username}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  @{user.username}
                </p>
              </div>
            </Link>
          </div>
        )}

        {/* Navigation Pills */}
        <nav className="flex-1 px-4 py-4 space-y-1.5 overflow-y-auto">
          {navigationItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                to={item.href}
                onClick={() => {
                  if (window.innerWidth < 1024) setOpen(false);
                }}
                className={`flex items-center space-x-3 px-4 py-3 rounded-2xl font-medium transition-all ${
                  active
                    ? 'bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 text-white glass-droplet-btn'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-white/50 dark:hover:bg-white/10'
                }`}
              >
                <Icon size={19} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Logout Capsule */}
        <div className="p-4 border-t border-white/15 dark:border-white/10 mt-auto">
          <button
            onClick={handleLogout}
            className="flex items-center space-x-3 w-full px-4 py-3 rounded-2xl glass-pill text-slate-700 dark:text-slate-200 hover:text-red-500 dark:hover:text-red-400 font-medium transition-all"
          >
            <FiLogOut size={19} />
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
}
