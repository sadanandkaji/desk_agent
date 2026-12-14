# Desk

**from KapardinLabs**

A high-performance, real-time **Interactive Teaching Board, Video & Group Calling, Live Streaming, and Messaging** workspace built with **React, Tailwind CSS, WebRTC, Node.js, Express 5, PostgreSQL, Prisma ORM, Redis, and Socket.io**.

![Desk — Interactive Teaching Board by KapardinLabs](docs/images/desk-board.jpg)

---

## Key Features

### Interactive Teaching Board (`/board`)
- **Full Teaching & Diagramming Toolkit**: Smooth freehand **Pen**, **Highlighter**, **Shapes** (Rectangle, Circle/Ellipse, Triangle, Line, Arrow), **Laser Pointer**, **Eraser**, **Undo/Redo**, **Backgrounds** (Dots, Grid, Clean White, Dark Chalkboard), and **PNG Export**
- **Direct Blinking-Cursor Text & Notes**: Click anywhere on the board with the **Text** or **Note** tool to start typing directly with a clean blinking cursor (no popup modal or input box)
- **File-Explorer-Style Selection & Smooth 60fps Movement**:
  - Click, **Shift + click**, or **slide** a live marquee box across items to select one or multiple elements in real time
  - **Double-tap empty space** (or press `Ctrl+A` / `Cmd+A`, or click **Select All**) to select everything on the board
  - Drag or **double-tap & slide** anywhere inside the unified blue selection box to move smoothly at 60fps; press `Delete` / `Backspace` or click **Delete** to remove
- **Full View / Full Screen Mode**: Expand the board to fill the entire screen with one click (`Esc` to exit)
- **Real-Time Collaboration & Persistence**: Powered by Socket.io + PostgreSQL (`whiteboards` table), with shareable `/board/:boardId` URLs and **Presenter-Only vs. Collaborative** mode toggle
- **Live Board Sharing in Streams & Calls**: Share your teaching board live during **Live Streams** (viewers can toggle Split View, Board Only, or Video Only) and during **1-to-1 / Group Calls**

### 1-to-1 & Group Video / Voice Calls (`/calls`, `/call/new`)
- Multi-peer WebRTC mesh supporting up to **10 participants** per group call
- Global incoming call modal (from any page) with **Pick Up (Video)**, **Pick Up (Audio)**, and **Decline**
- Inline pickup & join buttons directly beside ringing and active calls on `/calls`
- Automatic **2-minute unanswered call timeout** (`NO_ANSWER`) and duplicate-call prevention while already ringing or on a call with the same user
- Screen sharing, mic/camera toggles, call recording, and leave/end controls

### Live Streaming (`/streams`, `/streams/new`, `/streams/:streamId`)
- Creator Studio with RTMP server URL, stream key generation, quality settings, VOD recording, and one-click live **Teaching Board** sharing
- Live stream directory with category filtering, search, sorting, viewer count, likes, and live Socket.io chat

### Real-Time Messaging & Security (`/messages`, `/settings`)
- Direct & group conversations with instant delivery via Socket.io, typing indicators, read receipts, file uploads, and message deletion
- JWT access tokens with refresh token rotation, account lockout protection, 2FA (email/SMS/TOTP + backup codes), password reset, active session management, and rate limiting

### Smooth Glassy Droplet UI & Performance
- **Glassy Droplet (Liquid Glass) Design System** with instant **Light & Dark** theme switching and responsive mobile/tablet/desktop layouts
- **Offscreen-Cached 60–120fps Whiteboard Engine** with `requestAnimationFrame` rendering and zero React re-renders during active drawing/dragging
- **Route-Level Code Splitting & Idle Prefetching** (`React.lazy` + Vite vendor `manualChunks`) with Nginx gzip compression and immutable asset caching

---

## Tech Stack

| Layer | Technologies |
|-------|-------------|
| **Frontend** | React 18, Vite 5, Redux Toolkit, React Router 6, Tailwind CSS, Socket.io Client, WebRTC |
| **Backend** | Node.js 20+, Express 5, Prisma ORM 6, Socket.io 4, JWT, Bcrypt, Multer, Helmet |
| **Database & Cache** | PostgreSQL 16, Redis 7 (with automatic in-memory fallback) |
| **Containers** | Docker & Docker Compose (Nginx serving code-split React SPA) |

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
├── docs/images/              # Product showcase images (Desk Interactive Teaching Board)
├── backend/
│   ├── app.js                # Express app setup, security headers, CORS, rate limiting, routes
│   ├── server.js             # HTTP server + Socket.io bootstrap & graceful shutdown
│   ├── prisma/schema.prisma  # PostgreSQL data model (Users, Whiteboards, Calls, Streams, Messages, etc.)
│   ├── config/               # Prisma client singleton & Redis client with memory fallback
│   ├── middleware/           # Auth, RBAC/tier checks, error handling, rate limiter, uploads
│   ├── routes/               # REST API routes (/auth, /users, /boards, /calls, /streams, /messages, /notifications)
│   ├── services/             # Business logic layer
│   ├── socket/               # Authenticated Socket.io presence, board sync, WebRTC signaling & live chat
│   ├── tests/                # Jest + Supertest API test suite
│   └── specs/                # Backend API, database, security & error specifications
└── frontend/
    ├── Dockerfile            # Multi-stage Vite build + Nginx SPA server
    ├── nginx.conf            # Gzip compression & immutable asset caching
    ├── src/
    │   ├── context/          # ThemeContext (Light / Dark mode)
    │   ├── components/       # Layout, Header, Sidebar, WhiteboardCanvas, IncomingCallModal, NotificationCenter
    │   ├── pages/            # Dashboard, Whiteboard, Calls, CallRoom, Streams, StreamStudio, StreamWatch, Messages, Profile, Settings, Auth
    │   ├── redux/            # Redux Toolkit store & slices
    │   └── services/         # Axios API client, Socket.io service, WebRTC mesh service & domain APIs
    └── specs/                # Frontend & Interactive Whiteboard specifications
```

---

## Running Tests & Builds

```bash
# Backend unit & API tests
cd backend && npm test

# Frontend production build
cd frontend && npm run build
```

---

Built by **KapardinLabs**.
