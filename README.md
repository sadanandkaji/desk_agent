# VideoStream Pro

A full-stack real-time **Video Calling, Group Calling, Live Streaming, and Messaging** platform built with **React, Tailwind CSS, WebRTC, Node.js, Express 5, PostgreSQL, Prisma ORM, Redis, and Socket.io**.

## Key Features

- **1-to-1 & Group Video/Voice Calls (up to 10 participants)**
  - Real-time incoming call popup (on any page) with **Pick Up (Video)**, **Pick Up (Audio)**, and **Decline** actions
  - Inline pickup/join buttons directly beside ringing & active calls on `/calls`
  - Automatic 2-minute unanswered call timeout (`NO_ANSWER`)
  - Duplicate call prevention while already ringing or on an active call with the same user
  - Multi-peer WebRTC mesh with screen sharing, camera/mic mute toggles, call recording, and leave/end controls
- **Live Streaming**
  - Creator Studio (`/streams/new`) with RTMP server URL, stream key generation, quality settings, and VOD recording
  - Live Stream directory (`/streams`) with category filtering, search, sorting, real-time viewer count, likes, and live chat (`/streams/:streamId`)
- **Real-Time Messaging**
  - Direct & group conversations, instant delivery via Socket.io, typing indicators, read receipts, file uploads, and message deletion
- **Authentication & Security**
  - JWT access tokens with refresh token rotation, account lockout protection, 2FA (email/SMS/TOTP + backup codes), password reset, active session management, and tier-based rate limiting
- **Responsive Light & Dark UI**
  - Instant Light / Dark theme switching (persisted to `localStorage` and user settings)
  - Mobile-first responsive layouts with collapsible sidebar, mobile bottom navigation bar, and split-pane messaging

---

## Tech Stack

| Layer | Technologies |
|-------|-------------|
| **Frontend** | React 18, Vite 5, Redux Toolkit, React Router 6, Tailwind CSS, Socket.io Client, WebRTC |
| **Backend** | Node.js 20+, Express 5, Prisma ORM 6, Socket.io 4, JWT, Bcrypt, Multer, Helmet |
| **Database & Cache** | PostgreSQL 16, Redis 7 (with automatic in-memory fallback) |
| **Containers** | Docker & Docker Compose (Nginx serving built React SPA) |

---

## Quick Start (Docker — Recommended)

Ensure [Docker Desktop](https://www.docker.com/products/docker-desktop/) is running, then run from the repository root:

```bash
docker compose up -d --build
```

This launches all 4 services automatically (syncing the Prisma schema to PostgreSQL on startup):

| Service | Container | URL / Port |
|---------|-----------|------------|
| Frontend | `videostream-frontend` | `http://localhost:5173` |
| Backend API & Socket.io | `videostream-backend` | `http://localhost:5000` (`GET /health`) |
| PostgreSQL 16 | `videostream-postgres` | `localhost:5432` |
| Redis 7 | `videostream-redis` | `localhost:6379` |

Stop containers anytime with:

```bash
docker compose down
```

---

## Local Development (Without Full Docker)

### 1. Start PostgreSQL & Redis

```bash
docker compose up -d postgres redis
```

### 2. Backend

```bash
cd backend
cp .env.example .env
npm install
npx prisma generate
npx prisma db push
npm run dev
```

### 3. Frontend

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:5173` and create an account on `/register`.

---

## Project Structure

```text
├── docker-compose.yml        # Full-stack PostgreSQL, Redis, Backend & Frontend containers
├── backend/
│   ├── app.js                # Express app setup, security headers, CORS, rate limiting, routes
│   ├── server.js             # HTTP server + Socket.io bootstrap & graceful shutdown
│   ├── prisma/schema.prisma  # PostgreSQL data model (Users, Calls, Streams, Messages, etc.)
│   ├── config/               # Prisma client singleton & Redis client with memory fallback
│   ├── middleware/           # Auth, RBAC/tier checks, error handling, rate limiter, uploads
│   ├── routes/               # REST API routes (/auth, /users, /calls, /streams, /messages, /notifications)
│   ├── services/             # Business logic layer
│   ├── socket/               # Authenticated Socket.io presence, WebRTC signaling & live chat
│   ├── tests/                # Jest + Supertest API test suite
│   └── specs/                # Backend API, database, security & error specifications
└── frontend/
    ├── Dockerfile            # Multi-stage Vite build + Nginx SPA server
    ├── src/
    │   ├── context/          # ThemeContext (Light / Dark mode)
    │   ├── components/       # Layout, Header, Sidebar, NotificationDropdown, IncomingCallModal
    │   ├── pages/            # Dashboard, Calls, CallRoom, Streams, StreamStudio, StreamWatch, Messages, Profile, Settings, Auth
    │   ├── redux/            # Redux Toolkit store & slices
    │   └── services/         # Axios API client, Socket.io service, WebRTC mesh service & domain APIs
    └── specs/                # Frontend & feature specifications
```

---

## Running Tests & Builds

```bash
# Backend unit & API tests
cd backend && npm test

# Frontend production build
cd frontend && npm run build
```
