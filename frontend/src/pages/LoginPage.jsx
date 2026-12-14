import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { loginSuccess } from '../redux/slices/authSlice';
import authService from '../services/authService';
import toast from 'react-hot-toast';
import { FiMail, FiLock, FiEye, FiEyeOff, FiArrowRight, FiCheck, FiShield, FiSun, FiMoon } from 'react-icons/fi';
import { useTheme } from '../context/ThemeContext';

export default function LoginPage() {
  const { isDark, toggleTheme } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  // 2FA challenge state
  const [twoFAState, setTwoFAState] = useState(null); // { tempToken, method }
  const [twoFACode, setTwoFACode] = useState('');

  const navigate = useNavigate();
  const dispatch = useDispatch();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const response = await authService.login(email, password, rememberMe);
      const data = response.data || response;

      if (data.requires2FA) {
        setTwoFAState({ tempToken: data.tempToken, method: data.method });
        toast.success(`Enter the 6-digit verification code sent via ${data.method}.`);
        return;
      }

      dispatch(
        loginSuccess({
          user: data.user,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
        })
      );
      toast.success('Login successful!');
      navigate('/dashboard');
    } catch (error) {
      toast.error(error.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2FA = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const response = await authService.verify2FA(twoFACode, twoFAState.tempToken);
      const data = response.data || response;
      dispatch(
        loginSuccess({
          user: data.user,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
        })
      );
      toast.success('2FA verified! Welcome back.');
      navigate('/dashboard');
    } catch (error) {
      toast.error(error.message || 'Invalid 2FA code');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full flex items-center justify-center p-4 overflow-hidden relative bg-gradient-to-br from-slate-100 via-blue-50 to-purple-100 dark:from-slate-950 dark:via-slate-900 dark:to-purple-950">
      {/* Theme Toggle */}
      <button
        type="button"
        onClick={toggleTheme}
        className="fixed top-4 right-4 z-20 p-2.5 rounded-xl bg-white/80 dark:bg-slate-800/80 backdrop-blur-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-amber-300 shadow-md hover:scale-105 transition-all"
        title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
        aria-label="Toggle theme"
      >
        {isDark ? <FiSun size={20} /> : <FiMoon size={20} />}
      </button>

      <div
        className="absolute top-0 left-0 w-72 sm:w-96 h-72 sm:h-96 rounded-full blur-3xl opacity-30 pointer-events-none"
        style={{
          background: 'radial-gradient(circle, rgba(59, 130, 246, 0.4) 0%, transparent 70%)',
          transform: 'translate(-50%, -50%)',
        }}
      />
      <div
        className="absolute bottom-0 right-0 w-72 sm:w-96 h-72 sm:h-96 rounded-full blur-3xl opacity-30 pointer-events-none"
        style={{
          background: 'radial-gradient(circle, rgba(168, 85, 247, 0.4) 0%, transparent 70%)',
          transform: 'translate(50%, 50%)',
        }}
      />

      <div className="w-full max-w-md z-10 animate-slideInUp">
        {/* Header Section */}
        <div className="text-center mb-8 sm:mb-10">
          <div
            className="inline-flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-full mb-4 shadow-lg"
            style={{
              background: 'linear-gradient(135deg, rgb(59, 130, 246), rgb(168, 85, 247))',
            }}
          >
            <svg className="w-8 h-8 text-white" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
            </svg>
          </div>
          <h1
            className="text-3xl sm:text-4xl font-bold mb-2"
            style={{
              background: 'linear-gradient(to right, rgb(59, 130, 246), rgb(147, 51, 234), rgb(236, 72, 153))',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              backgroundClip: 'text',
            }}
          >
            VideoStream
          </h1>
          <p className="text-sm font-medium text-slate-600 dark:text-gray-400">
            Pro Edition - Video Calls &amp; Live Streaming
          </p>
        </div>

        {/* Main Card */}
        <div className="rounded-2xl p-6 sm:p-8 space-y-6 border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-800/70 backdrop-blur-xl shadow-2xl">
          {twoFAState ? (
            <form onSubmit={handleVerify2FA} className="space-y-5">
              <div className="flex items-center space-x-3">
                <FiShield className="text-blue-400" size={24} />
                <div>
                  <h2 className="text-xl font-bold text-white">Two-Factor Verification</h2>
                  <p className="text-xs text-gray-400">
                    Enter your 6-digit code or backup code ({twoFAState.method})
                  </p>
                </div>
              </div>

              <input
                type="text"
                value={twoFACode}
                onChange={(e) => setTwoFACode(e.target.value)}
                placeholder="123456"
                className="w-full px-4 py-3 bg-slate-700/60 border border-slate-600 rounded-xl text-white text-center tracking-widest text-lg focus:outline-none focus:border-blue-500"
                required
              />

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white font-semibold py-3 px-4 rounded-xl transition-all"
              >
                {loading ? 'Verifying...' : 'Verify & Sign In'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setTwoFAState(null);
                  setTwoFACode('');
                }}
                className="w-full text-sm text-gray-400 hover:text-white"
              >
                Back to login
              </button>
            </form>
          ) : (
            <>
              <div>
                <h2 className="text-2xl font-bold text-white mb-1">Welcome Back</h2>
                <p className="text-gray-400 text-sm">Sign in to access your streaming hub</p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="group">
                  <label className="block text-xs font-semibold text-gray-300 mb-2.5 tracking-wider">
                    EMAIL ADDRESS
                  </label>
                  <div className="relative">
                    <FiMail
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 transition-colors group-focus-within:text-blue-400"
                      size={18}
                    />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full pl-12 pr-4 py-3 bg-slate-700/60 border border-slate-600 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
                      required
                    />
                  </div>
                </div>

                <div className="group">
                  <div className="flex items-center justify-between mb-2.5">
                    <label className="block text-xs font-semibold text-gray-300 tracking-wider">
                      PASSWORD
                    </label>
                    <Link
                      to="/forgot-password"
                      className="text-xs text-blue-400 hover:text-blue-300 font-medium transition-colors"
                    >
                      Forgot?
                    </Link>
                  </div>
                  <div className="relative">
                    <FiLock
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 transition-colors group-focus-within:text-blue-400"
                      size={18}
                    />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-12 pr-12 py-3 bg-slate-700/60 border border-slate-600 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 transition-colors"
                    >
                      {showPassword ? <FiEyeOff size={18} /> : <FiEye size={18} />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center">
                  <label className="flex items-center space-x-3 cursor-pointer group">
                    <div className="relative">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-5 h-5 opacity-0 cursor-pointer"
                      />
                      <div
                        className="absolute top-0 left-0 w-5 h-5 rounded-lg flex items-center justify-center"
                        style={{
                          background: rememberMe
                            ? 'linear-gradient(135deg, rgb(59, 130, 246), rgb(168, 85, 247))'
                            : 'rgba(51, 65, 85, 0.6)',
                          border: `1px solid ${rememberMe ? 'rgba(59, 130, 246, 1)' : 'rgba(71, 85, 105, 0.6)'}`,
                        }}
                      >
                        {rememberMe && <FiCheck className="text-white" size={14} />}
                      </div>
                    </div>
                    <span className="text-sm text-gray-400 group-hover:text-gray-300 transition-colors">
                      Remember for 30 days
                    </span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 disabled:opacity-50 text-white font-semibold py-3 px-4 rounded-xl transition-all duration-200 flex items-center justify-center space-x-2 shadow-lg"
                >
                  {loading ? (
                    <span>Signing in...</span>
                  ) : (
                    <>
                      <span>Sign In</span>
                      <FiArrowRight size={18} />
                    </>
                  )}
                </button>

                <div className="relative py-2">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-gray-600/50" />
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="px-2 text-gray-500 bg-slate-800">New to VideoStream?</span>
                  </div>
                </div>

                <Link
                  to="/register"
                  className="w-full font-semibold py-3 px-4 rounded-xl transition-all duration-200 flex items-center justify-center space-x-2 bg-slate-700/40 border border-slate-600/60 text-white hover:bg-slate-700/70"
                >
                  <span>Create an account</span>
                  <FiArrowRight size={18} />
                </Link>
              </form>
            </>
          )}
        </div>

        <div className="mt-8 text-center text-xs text-gray-500">
          <p>&copy; {new Date().getFullYear()} VideoStream Pro. All rights reserved.</p>
        </div>
      </div>
    </div>
  );
}
