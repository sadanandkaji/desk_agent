import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Provider, useSelector, useDispatch } from 'react-redux';
import toast from 'react-hot-toast';
import store from './redux/store';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import { ThemeProvider } from './context/ThemeContext';

// Pages
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import DashboardPage from './pages/DashboardPage';
import CallsPage from './pages/CallsPage';
import CallRoomPage from './pages/CallRoomPage';
import StreamsPage from './pages/StreamsPage';
import StreamStudioPage from './pages/StreamStudioPage';
import StreamWatchPage from './pages/StreamWatchPage';
import MessagesPage from './pages/MessagesPage';
import ProfilePage from './pages/ProfilePage';
import SettingsPage from './pages/SettingsPage';

// Services & Redux
import authService from './services/authService';
import callService from './services/callService';
import notificationService from './services/notificationService';
import socketService from './services/socketService';
import { loginSuccess, logout } from './redux/slices/authSlice';
import { setNotifications, addNotification } from './redux/slices/notificationSlice';
import { setIncomingCall } from './redux/slices/callSlice';

function AppContent() {
  const dispatch = useDispatch();
  const isAuthenticated = useSelector((state) => state.auth.isAuthenticated);
  const accessToken = useSelector((state) => state.auth.accessToken);

  // Restore session from stored JWT on startup
  useEffect(() => {
    const restoreSession = async () => {
      const token = localStorage.getItem('accessToken');
      if (!token) return;

      try {
        const response = await authService.getCurrentUser();
        const user = response.data || response;
        dispatch(
          loginSuccess({
            user,
            accessToken: token,
            refreshToken: localStorage.getItem('refreshToken'),
          })
        );
      } catch {
        dispatch(logout());
      }
    };

    restoreSession();
  }, [dispatch]);

  // Manage Socket.io connection and initial notifications when authenticated
  useEffect(() => {
    if (!isAuthenticated || !accessToken) {
      socketService.disconnect();
      return undefined;
    }

    socketService.connect(accessToken);

    notificationService
      .getNotifications({ limit: 30 })
      .then(({ notifications }) => {
        dispatch(setNotifications(notifications));
      })
      .catch(() => {});

    // Check if there is already a ringing incoming call waiting for this user
    callService
      .getIncomingCalls()
      .then((incomingList) => {
        if (Array.isArray(incomingList) && incomingList.length > 0) {
          dispatch(setIncomingCall(incomingList[0]));
        }
      })
      .catch(() => {});

    const onNotification = (notif) => {
      dispatch(addNotification(notif));
      toast(notif.title ? `${notif.title}: ${notif.message}` : notif.message);
    };

    const onIncomingCall = (callData) => {
      dispatch(setIncomingCall(callData));
      toast(`Incoming call from ${callData.callerName || 'Someone'}`, { icon: '📞' });
    };

    const onCallEnded = ({ callId }) => {
      const currentIncoming = store.getState().call.incomingCall;
      if (currentIncoming && (!callId || currentIncoming.callId === callId)) {
        dispatch(setIncomingCall(null));
      }
    };

    const onCallTimeout = ({ callId }) => {
      const currentIncoming = store.getState().call.incomingCall;
      if (currentIncoming && (!callId || currentIncoming.callId === callId)) {
        dispatch(setIncomingCall(null));
        toast('Missed call (no answer)');
      }
    };

    socketService.on('notification:new', onNotification);
    socketService.on('call:incoming', onIncomingCall);
    socketService.on('call:ended', onCallEnded);
    socketService.on('call:timeout', onCallTimeout);

    return () => {
      socketService.off('notification:new', onNotification);
      socketService.off('call:incoming', onIncomingCall);
      socketService.off('call:ended', onCallEnded);
      socketService.off('call:timeout', onCallTimeout);
    };
  }, [isAuthenticated, accessToken, dispatch]);

  return (
    <Router>
      <Routes>
        {/* Public Auth Routes */}
        <Route
          path="/login"
          element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <LoginPage />}
        />
        <Route
          path="/register"
          element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <RegisterPage />}
        />
        <Route
          path="/forgot-password"
          element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <ForgotPasswordPage />}
        />

        {/* Protected App Routes */}
        <Route element={<Layout />}>
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/calls"
            element={
              <ProtectedRoute>
                <CallsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/call/new"
            element={
              <ProtectedRoute>
                <CallRoomPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/streams"
            element={
              <ProtectedRoute>
                <StreamsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/streams/new"
            element={
              <ProtectedRoute>
                <StreamStudioPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/streams/:streamId"
            element={
              <ProtectedRoute>
                <StreamWatchPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/messages"
            element={
              <ProtectedRoute>
                <MessagesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile/:userId"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute>
                <SettingsPage />
              </ProtectedRoute>
            }
          />
        </Route>

        {/* Fallback */}
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Router>
  );
}

export default function App() {
  return (
    <Provider store={store}>
      <ThemeProvider>
        <AppContent />
      </ThemeProvider>
    </Provider>
  );
}
