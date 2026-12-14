# Desk

**from KapardinLabs**

A high-performance, real-time **AI-Powered Interactive Teaching Board, Video & Group Calling, Live Streaming, and Messaging** workspace built with **React, Tailwind CSS, WebRTC, Node.js, Express 5, PostgreSQL, Prisma ORM, Redis, Socket.io, and the Anthropic SDK via OpenRouter**.

![Desk — AI-Powered Interactive Teaching Board by KapardinLabs](docs/images/desk-board.jpg)

---

## Key Features

### Autonomous Board AI Teaching Agent (Anthropic SDK via OpenRouter)
- **Live Native Board Sketching**: Uses the board's own real tools (`rect`, `circle`, `triangle`, `arrow`, `line`, `pen`, `highlighter`, `text`, and pastel `sticky` notes) to sketch formulas, concepts, and architectures **directly onto the infinite board** with an animated `✨ Desk AI` cursor — synced live over Socket.io and persisted to PostgreSQL
- **Unified Shape + Content Elements**: Boxes, circles, triangles, and arrows carry their `label` directly on the single element with real `ctx.measureText` auto-fitting, rounded card styling, arrow pill badges, and double-click inline editing — content and boxes never separate or overflow
- **Zero-Overlap Layout Reviewer Agent**: Automatically audits every sketch before drawing, auto-fits shapes to wrapped text, resolves all shape/sticky/text collisions (`64px` spacing), snaps arrows cleanly to outer shape borders, and exposes one-click **`Fix Overlaps`** (`review_board_layout`) for existing boards
- **Bottom-Left Round AI Circle & Auto-Shrink UX**: Lives as a compact round circle at the bottom-left corner (zero overlap with the Board Title or Colors bar); click (or press `Ctrl+/`) to open the chat with a vertically auto-growing prompt textarea, and submitting immediately shrinks it back to the circle so the board stays 100% open while AI sketches
- **Select Any 1 Word or 1 Sentence to Explain Visually**: Tap **`Pick Word / Sentence`** on any selected text, sticky note, or labeled shape on the board—or drag-highlight any word/sentence inline or inside AI responses/SVG diagrams—to sketch a dedicated visual breakdown
- **Production Agent Harness, Guardrails, Context & Memory**:
  - **Bounded Multi-Step Tool Loop**: Parallel read-only tools (`inspect_board_elements`, zero-`eval` AST `evaluate_math_expression`, `recall_board_memory`, `highlight_board_elements`) + sequential board/memory tools (`board_sketch_scene`, `board_move_elements`, `board_update_elements`, `board_delete_elements`, `review_board_layout`, `render_visual_diagram`, `save_board_memory`), `max_tokens` auto-recovery, and ephemeral prompt caching
  - **4-Layer Guardrails**: Board RBAC, image magic-byte validation, XML boundary escaping & prompt-injection detection, strict SVG/Mermaid allowlists, AST math sandbox, duplicate-call loop breaker, and streaming secret redaction
  - **3-Tier Memory & Smart Vision Context**: Ephemeral Working Memory, rolling episodic session summaries (`BoardAiSession` + `BoardAiMessage`), long-term `BOARD` / `USER` memories (`BoardAiMemory` with UI Memory Drawer), tool audit trail (`BoardAiToolRun`), and `boardHash` Vision snapshot deduplication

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
| **Frontend** | React 18, Vite 5, Redux Toolkit, React Router 6, Tailwind CSS, Socket.io Client, WebRTC, Mermaid, KaTeX, React Markdown |
| **Backend** | Node.js 20+, Express 5, Prisma ORM 6, Socket.io 4, JWT, Bcrypt, Multer, Helmet |
| **AI Agent** | `@anthropic-ai/sdk` via OpenRouter (`anthropic/claude-haiku-4.5`), Multimodal Vision, SSE Streaming, Custom Agent Harness, Guardrails & Layout Reviewer |
| **Database & Cache** | PostgreSQL 16, Redis 7 (with automatic in-memory fallback) |
| **Containers** | Docker & Docker Compose (Nginx serving code-split React SPA) |

---

## Board AI Agent Setup (OpenRouter + Anthropic SDK)

To enable the Desk Board AI Agent, add your OpenRouter API key to `backend/.env` (loaded automatically by `docker-compose.yml` and local dev):

```dotenv
ANTHROPIC_BASE_URL=https://openrouter.ai/api
OPENROUTER_API_KEY=sk-or-v1-your_openrouter_api_key
ANTHROPIC_API_KEY=
ANTHROPIC_MODEL=anthropic/claude-haiku-4.5
```

> **Note**: Do **not** append `/v1` to `ANTHROPIC_BASE_URL` (`@anthropic-ai/sdk` appends `/v1/messages` automatically), and leave `ANTHROPIC_API_KEY` empty when routing through OpenRouter so the SDK authenticates exclusively via `authToken` (`Authorization: Bearer`). Check readiness anytime via `GET http://localhost:5000/health` (`aiAgent: "Ready (openrouter: anthropic/claude-haiku-4.5)"`).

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
│   ├── app.js                # Express app setup, security headers, CORS, SSE compression bypass, routes
│   ├── server.js             # HTTP server + Socket.io bootstrap & graceful shutdown
│   ├── agent/                # AI Agent harness, native board tools, 4-layer guardrails, context manager, memory & Layout Reviewer
│   ├── prisma/schema.prisma  # PostgreSQL data model (Users, Whiteboards, BoardAi*, Calls, Streams, Messages, etc.)
│   ├── config/               # Prisma singleton, Redis client (with fallback) & OpenRouter Anthropic SDK client
│   ├── middleware/           # Auth, RBAC/tier checks, error handling, API/AI rate limiters, uploads
│   ├── routes/               # REST & SSE API routes (/auth, /users, /boards, /boards/:id/ai, /calls, /streams, /messages, /notifications)
│   ├── services/             # Business logic layer (including Board AI facade)
│   ├── socket/               # Authenticated Socket.io presence, live board sync, AI sharing, WebRTC signaling & chat
│   ├── tests/                # Jest + Supertest API & Board AI Agent harness/guardrail/reviewer test suites
│   └── specs/                # Backend API, DB, security, AI Agent (09) & Harness/Guardrails/Memory (10) specs
└── frontend/
    ├── Dockerfile            # Multi-stage Vite build + Nginx SPA server
    ├── nginx.conf            # Gzip compression, SSE proxy config & immutable asset caching
    ├── src/
    │   ├── context/          # ThemeContext (Light / Dark mode)
    │   ├── components/       # Layout, Header, Sidebar, WhiteboardCanvas, BoardAiOverlay, BoardAIPromptBar, BoardAIResponsePanel, BoardVisualDiagram, BoardAIMemoryDrawer
    │   ├── hooks/            # useBoardAi (isolated SSE streaming, boardHash dedup & memory hook)
    │   ├── pages/            # Dashboard, Whiteboard, Calls, CallRoom, Streams, StreamStudio, StreamWatch, Messages, Profile, Settings, Auth
    │   ├── redux/            # Redux Toolkit store & slices
    │   ├── services/         # Axios API client, SSE boardAiService, Socket.io, WebRTC mesh & domain APIs
    │   └── utils/            # Offscreen high-contrast boardCapture & context serializer
    └── specs/                # Frontend, Interactive Whiteboard (11) & Board AI Agent (12) specifications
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
