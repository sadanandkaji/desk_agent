import React, { useState, useEffect, useCallback } from 'react';
import { useSelector } from 'react-redux';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { FiHome, FiPhone, FiVideo, FiMessageSquare, FiEdit3 } from 'react-icons/fi';
import Sidebar from './Sidebar';
import Header from './Header';
import NotificationCenter from './NotificationCenter';
import IncomingCallModal from './IncomingCallModal';

const mobileNavItems = [
  { label: 'Home', icon: FiHome, href: '/dashboard' },
  { label: 'Calls', icon: FiPhone, href: '/calls' },
  { label: 'Streams', icon: FiVideo, href: '/streams' },
  { label: 'Board', icon: FiEdit3, href: '/board' },
  { label: 'Chat', icon: FiMessageSquare, href: '/messages' },
];

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const isAuthenticated = useSelector((state) => state.auth.isAuthenticated);
  const location = useLocation();

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const handleChange = (e) => setSidebarOpen(e.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const handleMenuClick = useCallback(() => {
    setSidebarOpen((prev) => !prev);
  }, []);

  if (!isAuthenticated) {
    return <Outlet />;
  }

  const isActive = (path) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);
  const isBoardRoute = isActive('/board');

  return (
    <div className="relative flex h-[100dvh] w-screen overflow-hidden">
      {/* Ambient Liquid Droplet Backdrop (disabled on full-bleed /board for 120Hz zero-GPU-overhead drawing) */}
      {!isBoardRoute && (
        <div className="droplet-backdrop" aria-hidden="true">
          <div className="droplet-orb droplet-orb-1" />
          <div className="droplet-orb droplet-orb-2" />
          <div className="droplet-orb droplet-orb-3" />
        </div>
      )}

      {/* Floating Glass Sidebar */}
      <div className="relative z-30 flex">
        <Sidebar open={sidebarOpen} setOpen={setSidebarOpen} />
      </div>

      {/* Main Content Shell */}
      <div className="relative z-10 flex-1 flex flex-col overflow-hidden min-w-0">
        <div className="px-2 sm:px-3 pt-2 sm:pt-3">
          <Header onMenuClick={handleMenuClick} />
        </div>

        <main
          className={
            isBoardRoute
              ? 'flex-1 overflow-hidden p-2 sm:p-3 pb-20 lg:pb-3 flex flex-col min-h-0'
              : 'flex-1 overflow-y-auto overflow-x-hidden overscroll-contain'
          }
        >
          <div
            key={location.pathname}
            className={
              isBoardRoute
                ? 'w-full h-full flex flex-col min-h-0'
                : 'max-w-7xl mx-auto px-2.5 sm:px-5 py-4 sm:py-5 pb-24 lg:pb-8 animate-fadeIn'
            }
          >
            <Outlet />
          </div>
        </main>

        {/* Floating Glass Droplet Mobile Bottom Dock */}
        <nav className="lg:hidden fixed bottom-3 inset-x-3 z-20 glass-panel rounded-full px-2 py-1.5">
          <div className="flex items-center justify-around">
            {mobileNavItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  className={`flex flex-col items-center justify-center px-3.5 py-1.5 rounded-full text-[11px] font-semibold transition-all ${
                    active
                      ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-md scale-105'
                      : 'text-slate-600 dark:text-slate-300 hover:text-blue-500 dark:hover:text-white'
                  }`}
                >
                  <Icon size={18} className="mb-0.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>

      <NotificationCenter />
      <IncomingCallModal />
    </div>
  );
}
