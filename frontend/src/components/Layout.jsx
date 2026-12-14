import React, { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { FiHome, FiPhone, FiVideo, FiMessageSquare, FiUser } from 'react-icons/fi';
import Sidebar from './Sidebar';
import Header from './Header';
import NotificationCenter from './NotificationCenter';
import IncomingCallModal from './IncomingCallModal';

const mobileNavItems = [
  { label: 'Home', icon: FiHome, href: '/dashboard' },
  { label: 'Calls', icon: FiPhone, href: '/calls' },
  { label: 'Streams', icon: FiVideo, href: '/streams' },
  { label: 'Chat', icon: FiMessageSquare, href: '/messages' },
  { label: 'Profile', icon: FiUser, href: '/profile' },
];

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const isAuthenticated = useSelector((state) => state.auth.isAuthenticated);
  const location = useLocation();

  // Keep sidebar responsive on window resize
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setSidebarOpen(true);
      } else {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  if (!isAuthenticated) {
    return <Outlet />;
  }

  const isActive = (path) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  return (
    <div className="flex h-[100dvh] w-screen bg-slate-100 dark:bg-gray-900 overflow-hidden">
      <Sidebar open={sidebarOpen} setOpen={setSidebarOpen} />

      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <Header onMenuClick={() => setSidebarOpen((prev) => !prev)} />

        <main className="flex-1 overflow-y-auto overflow-x-hidden">
          <div
            key={location.pathname}
            className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 lg:pb-8 animate-fadeIn"
          >
            <Outlet />
          </div>
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-white/95 dark:bg-gray-800/95 backdrop-blur-md border-t border-slate-200 dark:border-gray-700 px-2 py-1.5">
          <div className="flex items-center justify-around">
            {mobileNavItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  className={`flex flex-col items-center justify-center px-3 py-1.5 rounded-xl text-[11px] font-medium transition-colors ${
                    active
                      ? 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10'
                      : 'text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon size={20} className="mb-0.5" />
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
