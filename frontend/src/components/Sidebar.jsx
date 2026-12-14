import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  FiGrid,
  FiPhone,
  FiRadio,
  FiEdit,
  FiMessageCircle,
  FiSettings,
  FiLogOut,
  FiX,
} from 'react-icons/fi';
import { logout } from '../redux/slices/authSlice';
import authService from '../services/authService';
import socketService from '../services/socketService';
import DeskLogo from './DeskLogo';

const primaryNavItems = [
  { label: 'Dashboard', icon: FiGrid, href: '/dashboard' },
  { label: 'Calls', icon: FiPhone, href: '/calls' },
  { label: 'Streams', icon: FiRadio, href: '/streams' },
  { label: 'Board', icon: FiEdit, href: '/board' },
  { label: 'Messages', icon: FiMessageCircle, href: '/messages' },
];

function Sidebar({ open, setOpen }) {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.user);

  const isActive = (path) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  const closeOnMobile = () => {
    if (window.innerWidth < 1024) setOpen(false);
  };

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
        } fixed lg:static inset-y-2 left-2 lg:my-3 lg:ml-3 z-30 w-60 glass-panel rounded-3xl transition-transform duration-300 ease-out overflow-hidden flex flex-col`}
      >
        {/* Brand Header — Desk by KapardinLabs */}
        <div className="flex items-center justify-between px-5 pt-5 pb-4">
          <Link to="/dashboard" onClick={closeOnMobile} className="group">
            <DeskLogo size={38} subtitle="by KapardinLabs" />
          </Link>
          <button
            onClick={() => setOpen(false)}
            className="lg:hidden p-1.5 rounded-full glass-pill text-slate-600 dark:text-gray-300 hover:text-blue-500"
            aria-label="Close sidebar"
          >
            <FiX size={18} />
          </button>
        </div>

        {/* Primary Navigation */}
        <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
          {primaryNavItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                to={item.href}
                onClick={closeOnMobile}
                className={`flex items-center space-x-3 px-4 py-2.5 rounded-2xl text-[14px] font-medium transition-all ${
                  active
                    ? 'bg-white/90 dark:bg-white/15 text-slate-900 dark:text-white shadow-[0_6px_20px_rgba(15,23,42,0.08)] border border-white/90 dark:border-white/20 font-semibold'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/50 dark:hover:bg-white/10'
                }`}
              >
                <Icon size={18} strokeWidth={active ? 2.2 : 1.9} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Bottom Anchored Settings + User Profile + Logout (Matches Showcase Layout) */}
        <div className="px-3 pb-4 pt-2 space-y-2 border-t border-white/20 dark:border-white/10 mt-auto">
          <Link
            to="/settings"
            onClick={closeOnMobile}
            className={`flex items-center space-x-3 px-4 py-2.5 rounded-2xl text-[14px] font-medium transition-all ${
              isActive('/settings')
                ? 'bg-white/90 dark:bg-white/15 text-slate-900 dark:text-white shadow-sm border border-white/90 dark:border-white/20 font-semibold'
                : 'text-slate-700 dark:text-slate-300 hover:bg-white/50 dark:hover:bg-white/10'
            }`}
          >
            <FiSettings size={18} />
            <span>Settings</span>
          </Link>

          {user && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl glass-pill">
              <Link
                to="/profile"
                onClick={closeOnMobile}
                className="flex items-center space-x-2.5 min-w-0 flex-1"
              >
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.displayName}
                    className="w-8 h-8 rounded-full object-cover ring-2 ring-white/60 flex-shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-sky-500 via-blue-600 to-purple-600 flex items-center justify-center text-white text-xs font-bold shadow flex-shrink-0">
                    {(user.displayName || user.username || 'U').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {user.displayName || user.username}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    @{user.username}
                  </p>
                </div>
              </Link>
              <button
                onClick={handleLogout}
                className="p-1.5 rounded-xl text-slate-500 dark:text-slate-300 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-500/10 transition-all flex-shrink-0"
                title="Logout"
                aria-label="Logout"
              >
                <FiLogOut size={16} />
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}

export default React.memo(Sidebar);
