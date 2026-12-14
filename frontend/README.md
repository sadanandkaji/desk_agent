# Desk — Frontend (KapardinLabs)

React 18 + Vite + Tailwind CSS + Redux Toolkit frontend for **Desk** by **KapardinLabs** (Interactive Teaching Board, WebRTC 1-to-1 & Group Calls, Live Streaming, Real-Time Messaging, and Notifications).

## Configuration

Copy `.env.example` to `.env.local` (already configured for local backend on port `5000`):

```env
VITE_API_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
VITE_SOCKET_PATH=/socket.io
VITE_STUN_SERVER=stun:stun.l.google.com:19302
```

## Development

```bash
npm install
npm run dev
```

Open `http://localhost:5173`.

## Production Build

```bash
npm run build
npm run preview
```

## Features

- Authentication (Register, Login, 2FA, Forgot/Reset Password, JWT refresh token rotation)
- WebRTC Video Calls (`/calls`, `/call/new`) with camera/mic toggles, screen sharing, and recording
- Live Streaming (`/streams`, `/streams/new`, `/streams/:streamId`) with RTMP key generation, viewer count, likes, and live chat
- Real-Time Messaging (`/messages`) with conversations, typing indicators, file uploads, and message deletion
- User Profiles (`/profile`, `/profile/:userId`) with profile editing, avatar upload, and follow/unfollow
- Settings (`/settings`) with notification preferences, privacy controls, password change, 2FA, and active session management
- Real-time notifications via Socket.io
