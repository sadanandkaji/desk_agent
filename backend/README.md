# Desk — Backend (KapardinLabs)

Node.js + Express 5 + PostgreSQL + Prisma ORM + Socket.io + Redis (with in-memory fallback) backend server for **Desk** by **KapardinLabs**.

## Quick Start

1. Start PostgreSQL (and optionally Redis):
   ```bash
   docker compose up -d
   ```
   (from the repository root)

2. Configure environment variables:
   ```bash
   cp .env.example .env
   ```

3. Install dependencies, generate Prisma Client, and run migrations:
   ```bash
   npm install
   npx prisma generate
   npx prisma migrate dev --name init
   ```

4. Start the development server:
   ```bash
   npm run dev
   ```
   API runs at `http://localhost:5000` (`GET /health` for health check).

## API Modules

- `/api/auth` — Register, login, refresh token rotation, logout, email verification, password reset, 2FA, active sessions
- `/api/users` — Search, profile CRUD, avatar upload, settings, statistics, follow/unfollow, account soft-delete
- `/api/calls` — Initiate, accept, reject, end, group calls, history, call recordings, quality reports
- `/api/streams` — Start, end, update, live listing, search, schedule, VOD, analytics, viewers, record, likes, comments, raid
- `/api/messages` — Direct & group conversations, send/edit/delete messages, reactions, read receipts, typing indicators, file upload, search
- `/api/notifications` — List, unread count, mark read, mark all read, delete, clear all
- Socket.io (`/socket.io`) — Authenticated real-time presence, WebRTC signaling, live stream viewers & chat, instant messaging, and notifications

## Testing

```bash
npm test
```
