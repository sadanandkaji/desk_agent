# 11. Interactive Teaching Whiteboard Specification

## 1. Overview
The Interactive Teaching Whiteboard enables educators, streamers, and call participants to write, type explanations, draw freehand annotations, insert geometric shapes, place explanation sticky notes, and share their board live with viewers during live streams, video/group calls, or standalone teaching sessions.

## 2. Core Features & Drawing Tools

| Tool | Description |
|------|-------------|
| **Select** | Click, Shift+click, or slide a live marquee box to select one or multiple elements; double-tap empty space (or `Ctrl+A` / `Select All`) to select all; drag or double-tap & slide anywhere inside the unified blue selection box for smooth 60fps moving; press `Delete`/`Backspace` to remove |
| **Pen** | Smooth freehand drawing with configurable stroke color and width (2px–16px) |
| **Highlighter** | Semi-transparent wide marker for highlighting text, equations, and diagrams |
| **Shapes** | Rectangle, Circle/Ellipse, Triangle, Straight Line, and Directional Arrow |
| **Text** | Direct inline blinking-cursor typing right at the clicked position on the canvas (no box or popup modal) |
| **Sticky Note** | Direct inline blinking-cursor typing (no box while typing) that commits as a pastel note card on the canvas |
| **Laser Pointer** | Ephemeral real-time glowing cursor broadcast to all viewers without leaving marks |
| **Eraser** | Click or drag over elements to remove individual strokes, shapes, or text |

## 3. Canvas Controls & Persistence
- **Background Modes**: Clean Light, Dot Grid, Graph Paper Grid, Dark Chalkboard
- **Full View / Full Screen**: One-click full-screen board expansion (`Esc` or Exit Full to return)
- **History**: Full Undo / Redo stack synced across participants
- **Export**: One-click PNG download of the rendered board
- **Sharing**: Shareable `/board/:boardId` URL and one-click live sharing into active Streams and Calls
- **Permissions**: Host can toggle between **Presenter-Only** (read-only for viewers) and **Collaborative** (viewers can co-draw)
- **Persistence**: Stored in PostgreSQL (`whiteboards` table via Prisma) with JSON element array

## 4. Real-Time Synchronization (Socket.io)
- `board:join` / `board:leave`: Join/leave room `board:<boardId>`
- `board:element:add`: Broadcasts a newly committed stroke, shape, text, or sticky note
- `board:element:delete`: Removes a specific element by ID
- `board:sync`: Syncs full element array (undo/redo/background changes)
- `board:clear`: Clears all elements on the board
- `board:cursor`: Streams real-time laser pointer coordinates to viewers
- `stream:board:share`: Notifies all viewers in `stream:<streamId>` when the streamer opens or closes the live teaching board

## 5. REST API Endpoints
- `POST /api/boards` — Create a new whiteboard
- `GET /api/boards` — List user's boards and public boards
- `GET /api/boards/room/:roomId` — Fetch or initialize the whiteboard bound to a live `streamId` or `callId`
- `GET /api/boards/:boardId` — Retrieve a whiteboard by ID
- `PUT /api/boards/:boardId` — Persist elements, title, background, and sharing settings
- `DELETE /api/boards/:boardId` — Delete a whiteboard (owner only)

## 6. Live Streaming & Video Call Integration
- **Stream Studio (`/streams/new`)**: Streamers can click **Share Teaching Board** during a live broadcast to draw, write, and explain while broadcasting.
- **Stream Watch (`/streams/:streamId`)**: Viewers automatically receive the shared board and can toggle **Split View**, **Board Only**, or **Video Only**.
- **Video & Group Calls (`/call/new`)**: Participants can toggle the shared whiteboard directly from the call toolbar.
- **Standalone Teaching Board (`/board`, `/board/:boardId`)**: Create, save, manage, export, and share standalone boards anytime.

## 7. AI Teaching Agent Integration (Anthropic SDK via OpenRouter)
- **Prompt Bar Below Search Box**: Directly beneath the top Header search box, users can type natural-language prompts (e.g., *"Explain this formula"*, *"Solve step by step"*, *"Explain this diagram"*) or use quick-action chips to ask the Board AI Agent about anything drawn or written on the canvas.
- **Vision + Element Understanding**: Captures a clean high-contrast offscreen snapshot of the active viewport, selected bounding box, or full board alongside structured `text` / `sticky` / shape metadata and streams explanations via the Anthropic SDK + OpenRouter backend (`POST /api/boards/:boardId/ai/explain`).
- **Pin & Share**: Explanations render with Markdown + KaTeX math and can be pinned directly back onto the board as synced `sticky` notes or `text` elements (`board:element:add`), or broadcast to board collaborators (`board:ai:share`).
- **Full Specifications**: See `frontend/specs/12-BOARD-AI-AGENT.md`, `backend/specs/09-AI-BOARD-AGENT-ANTHROPIC.md`, and `backend/specs/10-AI-AGENT-HARNESS-GUARDRAILS-MEMORY.md`.
