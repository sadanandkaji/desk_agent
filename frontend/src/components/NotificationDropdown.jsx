import React, { useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { FiBell, FiX, FiCheck } from 'react-icons/fi';
import {
  markAsRead,
  markAllAsRead,
  deleteNotification,
} from '../redux/slices/notificationSlice';
import notificationService from '../services/notificationService';

export default function NotificationDropdown({ unreadCount }) {
  const [open, setOpen] = useState(false);
  const dispatch = useDispatch();
  const notifications = useSelector((state) => state.notification.notifications);

  const handleMarkAsRead = async (id) => {
    dispatch(markAsRead(id));
    try {
      await notificationService.markAsRead(id);
    } catch {
      // ignore network errors
    }
  };

  const handleMarkAllAsRead = async () => {
    dispatch(markAllAsRead());
    try {
      await notificationService.markAllAsRead();
    } catch {
      // ignore
    }
  };

  const handleDelete = async (id) => {
    dispatch(deleteNotification(id));
    try {
      await notificationService.deleteNotification(id);
    } catch {
      // ignore
    }
  };

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="relative p-2.5 rounded-full glass-pill text-slate-700 dark:text-slate-200 hover:scale-105 transition-all"
        aria-label="Notifications"
      >
        <FiBell size={18} />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold text-white bg-gradient-to-r from-rose-500 to-pink-600 rounded-full shadow-md">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-auto sm:mt-2.5 w-[calc(100vw-1.5rem)] sm:w-96 max-w-md glass-overlay rounded-3xl shadow-2xl z-50 overflow-hidden animate-scaleIn">
          <div className="flex items-center justify-between p-4 border-b border-slate-200/80 dark:border-white/10">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Notifications</h3>
            <div className="flex items-center space-x-2">
              {unreadCount > 0 && (
                <button
                  onClick={handleMarkAllAsRead}
                  className="text-xs font-semibold text-blue-600 dark:text-sky-400 hover:underline transition-colors"
                >
                  Mark all as read
                </button>
              )}
              <button
                onClick={() => setOpen(false)}
                className="p-1 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10"
              >
                <FiX size={18} />
              </button>
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto">
            {notifications && notifications.length > 0 ? (
              notifications.map((notification) => (
                <div
                  key={notification.id}
                  onClick={() => !notification.isRead && handleMarkAsRead(notification.id)}
                  className={`p-4 border-b border-slate-200/70 dark:border-white/10 hover:bg-slate-100/80 dark:hover:bg-white/10 transition-colors cursor-pointer ${
                    !notification.isRead ? 'bg-blue-50/70 dark:bg-sky-500/10' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        {!notification.isRead && (
                          <span className="w-2 h-2 rounded-full bg-blue-600 flex-shrink-0" />
                        )}
                        <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                          {notification.title}
                        </p>
                      </div>
                      <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                        {notification.message}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                        {notification.createdAt
                          ? new Date(notification.createdAt).toLocaleString()
                          : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      {!notification.isRead && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMarkAsRead(notification.id);
                          }}
                          className="text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 p-1"
                          title="Mark as read"
                        >
                          <FiCheck size={14} />
                        </button>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(notification.id);
                        }}
                        className="text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-1"
                        title="Delete"
                      >
                        <FiX size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-slate-500 dark:text-slate-400">
                <p>No notifications yet</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
