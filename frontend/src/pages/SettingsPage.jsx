import React, { useEffect, useState } from 'react';
import {
  FiBell,
  FiLock,
  FiShield,
  FiMonitor,
  FiTrash2,
} from 'react-icons/fi';
import { useSelector, useDispatch } from 'react-redux';
import toast from 'react-hot-toast';
import userService from '../services/userService';
import authService from '../services/authService';
import { updateProfileSuccess } from '../redux/slices/authSlice';
import { useTheme } from '../context/ThemeContext';

export default function SettingsPage() {
  const user = useSelector((state) => state.auth.user);
  const dispatch = useDispatch();
  const { theme, setTheme } = useTheme();

  const [preferences, setPreferences] = useState({
    language: 'en',
    timezone: 'UTC',
    theme: 'dark',
    notifications: 'all',
  });
  const [privacy, setPrivacy] = useState({
    profileVisibility: 'public',
    allowDirectMessages: true,
    showOnlineStatus: true,
    allowCallNotifications: true,
    allowAnalyticsTracking: true,
  });
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [backupCodes, setBackupCodes] = useState([]);

  // Password form
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '' });
  const [sessions, setSessions] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    const loadSettings = async () => {
      try {
        const [settingsData, sessionsRes] = await Promise.all([
          userService.getUserSettings(user.id),
          authService.getSessions().catch(() => ({ data: [] })),
        ]);
        if (settingsData?.preferences) setPreferences(settingsData.preferences);
        if (settingsData?.privacySettings) setPrivacy(settingsData.privacySettings);
        setTwoFactorEnabled(Boolean(settingsData?.twoFactorEnabled));
        setSessions(sessionsRes?.data || []);
      } catch {
        // ignore initial error
      }
    };
    loadSettings();
  }, [user?.id]);

  const handleSaveSettings = async (nextPrefs = preferences, nextPrivacy = privacy) => {
    if (!user?.id) return;
    try {
      setSaving(true);
      const updated = await userService.updateUserSettings(user.id, {
        preferences: nextPrefs,
        privacySettings: nextPrivacy,
      });
      dispatch(updateProfileSuccess(updated));
      toast.success('Settings saved');
    } catch (err) {
      toast.error(err.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePrivacy = (key) => {
    const next = { ...privacy, [key]: !privacy[key] };
    setPrivacy(next);
    handleSaveSettings(preferences, next);
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    try {
      await authService.changePassword(pwdForm.currentPassword, pwdForm.newPassword);
      setPwdForm({ currentPassword: '', newPassword: '' });
      toast.success('Password updated successfully');
    } catch (err) {
      toast.error(err.message || 'Failed to change password');
    }
  };

  const handleToggle2FA = async () => {
    try {
      if (!twoFactorEnabled) {
        const res = await authService.enable2FA('email');
        const data = res.data || res;
        setTwoFactorEnabled(true);
        setBackupCodes(data.backupCodes || []);
        toast.success('2FA enabled! Save your backup codes.');
      } else {
        await authService.disable2FA();
        setTwoFactorEnabled(false);
        setBackupCodes([]);
        toast.success('2FA disabled');
      }
    } catch (err) {
      toast.error(err.message || '2FA update failed');
    }
  };

  const handleRevokeSession = async (sessionId) => {
    try {
      await authService.revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      toast.success('Session revoked');
    } catch (err) {
      toast.error(err.message || 'Could not revoke session');
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <h1 className="text-3xl font-bold text-white">Account Settings</h1>

      {/* Preferences & Notifications */}
      <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden">
        <div className="p-6 border-b border-gray-700">
          <h2 className="text-xl font-bold text-white flex items-center space-x-2">
            <FiBell size={22} />
            <span>Notifications &amp; Preferences</span>
          </h2>
        </div>

        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm text-gray-300 mb-2">Notification Level</label>
            <select
              value={preferences.notifications}
              onChange={(e) => {
                const next = { ...preferences, notifications: e.target.value };
                setPreferences(next);
                handleSaveSettings(next, privacy);
              }}
              className="w-full px-3 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white"
            >
              <option value="all">All Notifications</option>
              <option value="important">Important Only</option>
              <option value="none">None (Do Not Disturb)</option>
            </select>
          </div>

          <div>
            <label className="block text-sm text-gray-300 mb-2">Theme</label>
            <select
              value={theme}
              onChange={(e) => {
                const nextTheme = e.target.value;
                setTheme(nextTheme, false);
                const next = { ...preferences, theme: nextTheme };
                setPreferences(next);
                handleSaveSettings(next, privacy);
              }}
              className="w-full px-3 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white"
            >
              <option value="dark">Dark Theme</option>
              <option value="light">Light Theme</option>
            </select>
          </div>
        </div>
      </div>

      {/* Privacy Settings */}
      <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden">
        <div className="p-6 border-b border-gray-700">
          <h2 className="text-xl font-bold text-white flex items-center space-x-2">
            <FiLock size={22} />
            <span>Privacy</span>
          </h2>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <label className="block text-sm text-gray-300 mb-2">Profile Visibility</label>
            <select
              value={privacy.profileVisibility}
              onChange={(e) => {
                const next = { ...privacy, profileVisibility: e.target.value };
                setPrivacy(next);
                handleSaveSettings(preferences, next);
              }}
              className="w-full md:w-64 px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white"
            >
              <option value="public">Public</option>
              <option value="friends">Friends Only</option>
              <option value="private">Private</option>
            </select>
          </div>

          {[
            { key: 'showOnlineStatus', label: 'Show online status', desc: 'Let others see when you are online' },
            { key: 'allowDirectMessages', label: 'Allow direct messages', desc: 'Allow users to send you direct messages' },
            { key: 'allowCallNotifications', label: 'Allow incoming call notifications', desc: 'Receive incoming video call alerts' },
            { key: 'allowAnalyticsTracking', label: 'Allow analytics tracking', desc: 'Help improve platform call & stream quality' },
          ].map((item) => (
            <label key={item.key} className="flex items-start space-x-3 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(privacy[item.key])}
                onChange={() => handleTogglePrivacy(item.key)}
                disabled={saving}
                className="w-4 h-4 mt-1 bg-gray-700 border border-gray-600 rounded"
              />
              <div>
                <p className="text-white font-medium">{item.label}</p>
                <p className="text-sm text-gray-400">{item.desc}</p>
              </div>
            </label>
          ))}
        </div>
      </div>

      {/* Security Settings */}
      <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden">
        <div className="p-6 border-b border-gray-700">
          <h2 className="text-xl font-bold text-white flex items-center space-x-2">
            <FiShield size={22} />
            <span>Security</span>
          </h2>
        </div>

        <div className="p-6 space-y-6">
          {/* Change Password */}
          <form onSubmit={handleChangePassword} className="space-y-3">
            <h3 className="font-semibold text-white">Change Password</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="password"
                placeholder="Current password"
                value={pwdForm.currentPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                className="px-3 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white"
                required
              />
              <input
                type="password"
                placeholder="New strong password"
                value={pwdForm.newPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                className="px-3 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white"
                required
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg"
            >
              Update Password
            </button>
          </form>

          {/* 2FA */}
          <div className="pt-4 border-t border-gray-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-semibold text-white">Two-Factor Authentication</h3>
              <p className="text-sm text-gray-400">
                Status: {twoFactorEnabled ? 'Enabled' : 'Disabled'}
              </p>
            </div>
            <button
              onClick={handleToggle2FA}
              className={`px-4 py-2 rounded-lg text-sm font-semibold text-white ${
                twoFactorEnabled
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-green-600 hover:bg-green-700'
              }`}
            >
              {twoFactorEnabled ? 'Disable 2FA' : 'Enable 2FA'}
            </button>
          </div>

          {backupCodes.length > 0 && (
            <div className="p-4 bg-amber-900/20 border border-amber-500/40 rounded-lg">
              <p className="text-sm font-semibold text-amber-200 mb-2">
                Save your 2FA backup codes (shown once):
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-xs text-white">
                {backupCodes.map((code) => (
                  <code key={code} className="bg-black/40 px-2 py-1 rounded text-center">
                    {code}
                  </code>
                ))}
              </div>
            </div>
          )}

          {/* Active Sessions */}
          <div className="pt-4 border-t border-gray-700 space-y-3">
            <h3 className="font-semibold text-white flex items-center space-x-2">
              <FiMonitor size={18} />
              <span>Active Sessions ({sessions.length})</span>
            </h3>
            {sessions.length > 0 ? (
              <div className="space-y-2">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between p-3 bg-gray-700/60 rounded-lg text-sm"
                  >
                    <div className="min-w-0">
                      <p className="text-white truncate">{s.userAgent || 'Browser Session'}</p>
                      <p className="text-xs text-gray-400">
                        IP: {s.ipAddress || 'unknown'} &bull; Last active:{' '}
                        {new Date(s.lastUsedAt).toLocaleString()}
                      </p>
                    </div>
                    <button
                      onClick={() => handleRevokeSession(s.id)}
                      className="text-red-400 hover:text-red-300 p-2"
                      title="Revoke session"
                    >
                      <FiTrash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-400">No active sessions recorded.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
