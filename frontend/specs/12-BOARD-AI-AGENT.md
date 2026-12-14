# 12. Board AI Teaching Agent Specification (Frontend)

## 1. Overview
The **Board AI Teaching Agent** embeds an Anthropic SDK + OpenRouter-powered multimodal tutor (Claude Vision by default, e.g., `anthropic/claude-sonnet-4`) directly into the Desk Interactive Teaching Board (`/board`, `/board/:boardId`, and live-shared boards in Streams and Video/Group Calls).

Positioned **directly below the top Header search box**, the AI Prompt Bar allows presenters, educators, and learners to ask natural-language questions—such as *"Explain this formula"*, *"Solve this equation step by step"*, *"Check my derivation"*, or *"Explain this architecture diagram"*—and receive a real-time streamed explanation grounded in **what is visually drawn and written on the board**.

### Key Goals
- **Visual + Structural Board Understanding**: Capture both an offscreen high-contrast snapshot of the HTML5 `<canvas>` (so handwritten math formulas, graphs, circuits, and freehand sketches are legible) and structured JSON metadata from board elements (`text`, `sticky`, shapes, arrows).
- **Zero-Friction Placement**: Anchor the AI Prompt Bar immediately **below the top Search Box** (`Header.jsx`) on board views so users can type a prompt at any moment without leaving the canvas or hunting through nested menus.
- **120Hz Drawing Integrity**: Preserve the zero-re-render `requestAnimationFrame` canvas pipeline in `WhiteboardCanvas.jsx`; AI UI state is isolated in dedicated sibling/overlay components and never triggers canvas re-renders during active drawing or dragging.
- **Formula & Diagram Excellence**: Render streamed explanations with rich Markdown, LaTeX math equations (KaTeX), variable breakdowns, and one-click insertion back onto the board as synced `sticky` notes or `text` annotations.

---

## 2. UI Placement & Layout Architecture

### 2.1 Position Relative to the Search Box
In `frontend/src/components/Layout.jsx`, authenticated pages render `<Header />` (containing the top-left pill search bar: `"Search users, live streams..."`) above `<main><Outlet /></main>`. On `/board` routes, `WhiteboardPage.jsx` renders the board workspace directly beneath `<Header />`.

```text
+----------------------------------------------------------------------------------+
| [Sidebar] |  [ Header: [ Search users, live streams...     🔍 ]   Live  ☀ 🔔 👤 ] |
|           +----------------------------------------------------------------------+
|  Desk     |  Boards: [My First Teaching Board] [Physics 101]         [+ New]     |
|           +----------------------------------------------------------------------+
| Dashboard |  ┌──────────────────────────────────────────────────────┐            |
| Calls     |  │ ✨ [ Ask AI to explain a formula or anything...  ] ↵ │  (Prompt   |
| Streams   |  │    Scope: [View ▾] [Explain Formula] [Step-by-Step]  │   below    |
| > Board   |  └──────────────────────────────────────────────────────┘   search)  |
| Messages  |  ┌──────────────────────────────────────────────────────┐            |
|           |  │ ✨ AI Explanation (streaming...)     [Pin Note] [—] ×│  (Floating |
|           |  │  Formula detected:  E = mc²                          │   response |
|           |  │  1. E — Energy (Joules) ...                          │   panel)   |
|           |  │  [ Ask a follow-up...                          ] [↵] │            |
|           |  └──────────────────────────────────────────────────────┘            |
|           |                                                                      |
|           |               [  Infinite Interactive Canvas  ]                      |
|           |                                                                      |
|           |  [- 100% +]     [ Select | Pan | Pen | ... | Colors | Undo ]         |
+----------------------------------------------------------------------------------+
```

### 2.2 Layout Rules Across Modes
| Mode | AI Prompt Bar Placement | Behavior |
|------|-------------------------|----------|
| **Standard `/board` View** | Top-left floating bar directly beneath the Header Search Box (`top-[64px]` / right below the compact board title & switcher strip, or integrated cleanly in the top-left stack above the `Colors` pill) | Horizontal width aligned with the Header search bar (`w-full max-w-xl`), glassy droplet styling (`glass-overlay rounded-2xl`), collapses to a compact pill when unfocused on small screens |
| **Full View / Fullscreen (`isFullscreen === true`)** | Anchored at top-center/top-left (`top-16 left-3`) inside `WhiteboardCanvas` wrapper (`wrapperRef`) | Remains accessible inside native browser Fullscreen API without exiting fullscreen |
| **Embedded in Stream Studio / Call Room** | Compact expandable ✨ **Ask AI** pill in top-left below the board title bar; expands into the prompt input on click | Avoids crowding split-screen call/stream layouts |
| **Mobile (`< 640px`)** | Full-width collapsible prompt bar below the header (`inset-x-3`), response opens as a bottom sheet / scrollable overlay | Prevents overlap with the mobile bottom navigation dock |
| **Read-Only / Viewer Mode** | Available for viewers on public/shared boards (if enabled by host) to ask private questions about what the presenter drew; **"Pin to Board"** action is hidden when `readOnly === true` | Viewers can understand formulas without mutating the host's canvas |

### 2.3 Coexistence with Existing Board Overlays
In `frontend/src/components/WhiteboardCanvas.jsx`:
- Existing top floating bar (`top-3 inset-x-3 z-30`) holds the board title pill (left) and avatars / `BoardCallWidget` / Share button (right).
- Existing top-left `Colors` pill sits at `top-[64px] left-3 z-30`.
- **Adjusted Top-Left Layout**:
  - **Option A (Recommended — Prompt Strip right under Header Search Box)**: Place the `BoardAIPromptBar` inside the board workspace directly beneath `<Header />`'s search box (aligned with `max-w-xl` on the left of the top board bar or in a dedicated floating row immediately under the Header search bar), and position the `Colors` pill cleanly below it (or inline next to the board title pill) with zero z-index overlap (`z-35` for AI popover/dropdown, `z-40` for Share/Color menus).
  - Clicking on the `<canvas>` (`onPointerDown`) automatically closes open dropdown menus (`shareMenuOpen`, `shapeMenuOpen`, `colorPickerOpen`) and optionally unfocuses the AI input without discarding an active AI explanation card.

---

## 3. Component Architecture, Isolation & File Structure

### 3.1 Clean Frontend Dataflow & 120Hz Canvas Isolation
To guarantee **zero frame drops** on `WhiteboardCanvas.jsx`'s 60–120Hz `requestAnimationFrame` loop, all AI state lives inside an isolated `useBoardAi` hook and sibling overlay components—**never** inside `WhiteboardCanvas`'s hot drawing state:

```text
[WhiteboardCanvas.jsx] (60–120Hz RAF loop; holds elementsRef, cameraRef, canvasRef)
   │  exposes lightweight imperative refs/callbacks ONLY:
   │    • captureBoardForAi(scope) ──► [utils/boardCapture.js] (offscreen canvas + boardHash)
   │    • insertAiElement(type, text) ─► commits sticky/text + Socket.io board:element:add
   │    • pulseHighlightElements(ids) ─► transient ref glow on canvas (no React re-render)
   │
   └── mounts isolated sibling overlay shell (own React state via useBoardAi):
         ├── [BoardAIPromptBar.jsx]        (always light, mounted below Header search box)
         ├── [BoardAIResponsePanel.jsx]    (React.lazy chunk: react-markdown + KaTeX loaded on demand)
         │     └── [BoardAIMemoryDrawer.jsx] (view/pin/delete BOARD & USER memories)
         └── [services/boardAiService.js]  (SSE fetch stream + AbortController + token refresh)
```

- **Zero Idle Bundle Cost**: `BoardAIResponsePanel` (and `react-markdown`, `remark-math`, `rehype-katex`, `katex`) is loaded via `React.lazy` only when the user first submits a prompt or opens the AI panel.
- **Batched Stream Painting**: Incoming SSE `delta` chunks are buffered and flushed to React state at most once per `50ms` (`requestAnimationFrame`-aligned), keeping DOM repaints smooth even at high token throughput.
- **Zero-Re-Render Canvas Highlights**: `highlight_elements` stores `{ ids, expiresAt }` in a `useRef` read by `renderCanvas()`, triggering a smooth fade-out animation with zero React state updates.

### 3.2 New Frontend Files
| File | Responsibility |
|------|---------------|
| `frontend/src/components/BoardAIPromptBar.jsx` | Prompt input box positioned below the search box, scope selector (`Visible View`, `Selected Area`, `Full Board`), quick prompt chips, keyboard shortcuts, and submit/stop controls |
| `frontend/src/components/BoardAIResponsePanel.jsx` | Floating/collapsible glassy response panel displaying live agent harness step pills, streamed Markdown + KaTeX math formulas, snapshot thumbnail, follow-up thread, copy, share-to-board, and Human-in-the-Loop **Pin to Board** (Sticky Note / Text) actions |
| `frontend/src/components/BoardAIMemoryDrawer.jsx` | Compact slide-over / tab inside the AI panel letting users view, add, pin, or delete saved **Board Memory** (formula definitions, lesson concepts) and **User Preferences**, plus view the rolling session summary |
| `frontend/src/hooks/useBoardAi.js` | Isolated per-board AI state hook managing SSE streaming, 50ms batched token flushing, `boardHash` dedup, history hydration, memory CRUD, and `AbortController` cleanup on board switch |
| `frontend/src/services/boardAiService.js` | Frontend API client handling SSE streaming (`fetch` + `ReadableStream` with JWT auth & refresh retry), history fetch/clear, memory CRUD, status check, and `AbortController` cancellation |
| `frontend/src/utils/boardCapture.js` | Pure offscreen canvas snapshot engine + structured board context serializer + deterministic `boardHash` generator (`captureBoardSnapshot`, `serializeBoardContext`, `computeBoardHash`) |

### 3.3 Modified Frontend Files
| File | Planned Updates |
|------|-----------------|
| `frontend/src/components/WhiteboardCanvas.jsx` | Expose imperative capture handle / helper (`captureSnapshot(scope)`), mount `BoardAIPromptBar` + `BoardAIResponsePanel`, add **"Ask AI"** button to the Selection Quick-Action Pill (`selectedIds.length > 0`), add `insertAiElement(type, text)` callback that commits a `sticky` or `text` element and emits `board:element:add`, and listen for `board:ai:share` Socket.io broadcasts |
| `frontend/src/pages/WhiteboardPage.jsx` | Ensure layout spacing directly under `Header` cleanly accommodates the Board AI Prompt Bar |
| `frontend/package.json` | Add Markdown + math rendering dependencies: `react-markdown`, `remark-math`, `rehype-katex`, `katex` |

---

## 4. Board Capture & Multimodal Context Pipeline

When the user submits a prompt (e.g., *"Explain this formula"*), the frontend builds a **dual-modal payload** so Anthropic Claude can both **see** freehand ink/equations and **read** exact typed text/shapes.

### 4.1 Snapshot Scopes
1. **`selection` (Auto-selected when `selectedIds.length > 0`)**:
   - Computes union bounding box of all elements in `selectedIds` via existing `getElementBounds(el, ctx)`.
   - Adds `36px` world-space padding around the selection.
   - Ideal for *"Explain just this formula"* on a crowded infinite board.
2. **`viewport` (Default when nothing is selected)**:
   - Captures the exact world region currently visible in the user's canvas viewport (`cameraRef.current` + `viewSizeRef.current`).
   - Ensures what the user sees on screen right now is what the AI analyzes.
3. **`full` (Optional toggle — "Entire Board")**:
   - Computes union bounding box of all committed elements in `elementsRef.current` (with `48px` padding).
   - If the board is empty (`elements.length === 0`), sends `imageBase64: null` and notifies Claude that the board is currently blank so it can still answer general formula/concept questions or suggest what to draw.

### 4.2 High-Contrast Offscreen Snapshot Rules (`boardCapture.js`)
- Creates an offscreen `<canvas>` independent of the live `desynchronized` rendering canvas (zero flicker, zero impact on 120Hz frame loop).
- **Resolution Scaling**: Scales the capture so the longest edge is at most **`1568px`** (matching Anthropic Vision's optimal high-clarity, low-token sizing) and at least `400px` when zooming into small handwritten formulas.
- **Clean Background Rendering**:
  - Uses solid `#ffffff` background for `dots`, `grid`, and `blank` modes (omitting noisy grid dots/lines so OCR on subscripts, exponents, and fractions is sharper).
  - Uses solid `#0f172a` background for `dark` chalkboard mode so white/pastel chalk strokes retain high contrast.
- **Clean Element Pass**: Reuses `drawElement(ctx, el)` for the scoped elements only—explicitly excluding selection blue dashed boxes, drag handles, marquee rectangles, and remote laser cursors.
- **Compression & Size Guard**:
  - Exports `image/png` by default; if base64 byte length exceeds `2.5 MB`, re-encodes as `image/webp` (`quality: 0.88`) or downscales to `1280px` max edge.
  - Hard client cap: `3.5 MB` decoded (well under backend `4 MB` and Anthropic `5 MB` limits).

### 4.3 Structured Board Context Summary
Alongside the image, `serializeBoardContext(elements, selectedIds, title, background, scope)` builds a compact JSON summary (capped at 200 elements / 16 KB):
```json
{
  "boardTitle": "Physics 101 — Kinematics",
  "background": "dots",
  "scope": "viewport",
  "totalElements": 24,
  "selectedCount": 0,
  "textElements": [
    { "id": "el_1710_a1", "type": "text", "text": "v^2 = u^2 + 2as", "x": 320, "y": 140 },
    { "id": "el_1710_b2", "type": "sticky", "text": "Constant acceleration only", "x": 640, "y": 120 }
  ],
  "shapeSummary": {
    "rect": 2,
    "arrow": 3,
    "circle": 0,
    "triangle": 1,
    "line": 2,
    "penStrokes": 14,
    "highlighterStrokes": 0
  }
}
```
This hybrid design solves two real-world failure modes:
- **Handwritten formulas / diagrams** (pen strokes) are read via Claude Vision from the PNG snapshot.
- **Typed text & sticky notes** (which might be small when zoomed out) are guaranteed 100% accurate via `textElements`.

---

## 5. User Flows & Interaction Details

### 5.1 Explaining Anything on the Board (Primary Flow)
1. User writes or draws a formula (e.g., $\int_0^\infty e^{-x^2}\,dx = \frac{\sqrt{\pi}}{2}$ or $F = G\frac{m_1 m_2}{r^2}$), diagram, or note on the board.
2. User clicks the **AI Prompt Bar** directly below the top Search Box (or presses `Ctrl+/` / `Cmd+/`).
3. User types a prompt (e.g., *"explain this formula"*, *"what does each symbol mean?"*, *"explain the request flow"*) or clicks a quick chip (`Explain Formula`, `Step-by-Step`, `Check Mistakes`, `Summarize Board`).
4. Frontend triggers `captureBoardSnapshot(scope)` + `serializeBoardContext(...)`:
   - Shows a subtle animated blue/violet highlight pulse over the captured area (or selected bounding box) for 350ms.
   - Opens `BoardAIResponsePanel` immediately below the prompt bar with a compact thumbnail of what the AI is looking at and a `"Analyzing board with Claude..."` indicator.
5. `boardAiService.streamExplain(...)` opens an SSE connection to `POST /api/boards/:boardId/ai/explain`.
6. Tokens stream into `BoardAIResponsePanel` in real time, rendering Markdown and KaTeX formulas smoothly (`60fps` throttled DOM updates via `requestAnimationFrame` / 50ms flush).
7. User can:
   - Click **Stop** during generation to abort the stream cleanly.
   - Ask a **follow-up question** in the same panel (automatically deciding whether the board changed since the last turn—if `elements` mutated since the previous turn, a fresh snapshot is attached automatically!).
   - Click **Pin as Sticky Note** or **Insert as Text** to place a concise summary right onto the canvas near the explained elements.
   - Click **Share with Board** (host/collaborators) to broadcast the explanation card to all connected participants in `board:<boardId>`.

### 5.2 Explain Selected Area Flow
1. User switches to **Select** tool and drags a marquee box around a single formula or diagram section.
2. The existing **Selection Quick-Action Pill** (`WhiteboardCanvas.jsx`) displays:
   - `✨ Ask AI` | `Select All` | `Delete (N)`
3. Clicking `✨ Ask AI`:
   - Sets AI scope to `selection` (`Selected (N items)` badge appears inside the prompt bar).
   - Focuses the AI Prompt Bar with quick chips (`Explain Formula`, `Solve Step-by-Step`, `Verify Work`).
   - Pressing `Enter` with an empty input defaults to `"Explain the selected content on the board clearly step by step."`

### 5.3 Pinning AI Output Back to the Infinite Canvas
When the user clicks **Pin as Sticky Note** or **Insert as Text** on an AI response (or if Claude invokes a structured board annotation action and the user confirms):
- Computes a non-overlapping placement position `(x, y)` just to the right of (or below) the explained selection/viewport center in world coordinates.
- Creates a standard whiteboard element matching existing `WhiteboardCanvas.jsx` schema:
  ```js
  {
    id: createElementId(),
    type: 'sticky', // or 'text'
    x: targetX,
    y: targetY,
    text: concisePlainTextSummary, // LaTeX converted to clean readable Unicode math (e.g., x², √, π, ∑, →) for canvas rendering
    color: '#0f172a',
    bgColor: '#e0f2fe', // Soft sky-blue AI note tint to distinguish from manual yellow #fef08a notes
    size: 4,
    aiGenerated: true,
  }
  ```
- Appends to `elementsRef.current` / `elements`, marks `baseDirtyRef.current = true`, emits `board:element:add` over Socket.io, and calls `scheduleAutoSave(next)` so the note persists in PostgreSQL and appears live for all viewers!

### 5.4 Keyboard Shortcuts & Input Isolation
- Existing `WhiteboardCanvas.jsx` keyboard listener already ignores `INPUT` and `TEXTAREA` focus (`if (tag === 'INPUT' || tag === 'TEXTAREA') return;`).
- Additional shortcuts when canvas has focus (not typing in any input):
  - `Ctrl + /` or `Cmd + /`: Focus the Board AI Prompt Bar below the search box.
- Shortcuts inside the AI Prompt Bar:
  - `Enter`: Submit prompt (while not streaming).
  - `Shift + Enter`: Insert newline for multi-line prompts.
  - `Escape`: Blur input (first press) / collapse `BoardAIResponsePanel` (second press).

---

## 6. Streaming, State Management & Error Handling (Frontend)

### 6.1 Component State (`BoardAIPromptBar` + `BoardAIResponsePanel`)
- Kept in local React state / custom hook `useBoardAi(boardId)` (not global Redux store, since conversations are scoped per `boardId` and unmount cleanly on board switch `key={selectedBoardId}`).
- State shape:
  ```js
  {
    prompt: '',
    scope: 'viewport',          // 'viewport' | 'selection' | 'full'
    isOpen: false,              // response panel expanded/collapsed
    isStreaming: false,
    messages: [                 // hydrated from GET /api/boards/:boardId/ai/history
      {
        id: 'aimsg_...',
        role: 'user' | 'assistant',
        content: '...',
        scope: 'selection',
        thumbnailUrl: 'data:image/webp;base64,...', // local ephemeral preview only
        suggestedNote: '...',   // optional concise sticky-note summary returned by agent
        createdAt: '...',
        sharedBy: null,         // populated if broadcast by presenter via Socket.io
      }
    ],
    error: null,
    aiEnabled: true,
    quotaRemaining: null,
    lastCapturedBoardHash: null, // avoids re-sending identical image on unchanged follow-ups
  }
  ```

### 6.2 SSE Client Streaming (`boardAiService.js`)
- Uses native `fetch()` with `Authorization: Bearer <accessToken>` and `Accept: text/event-stream` (Axios does not natively stream browser SSE chunks).
- On `401 Unauthorized`, invokes the same refresh-token flow as `frontend/src/services/api.js` and retries once before surfacing an auth error.
- Parses Server-Sent Events:
  - `event: meta` — `{ messageId, sessionId, provider, model }`
  - `event: agent_step` — `{ step, phase, toolName, label, status, durationMs? }` (renders compact live progress chip inside the response header, e.g., *"Verifying equation…"*, *"Checking board memory…"*)
  - `event: highlight_elements` — `{ elementIds, label }` (temporarily pulses a non-destructive soft sky-blue glow outline around matching elements on `WhiteboardCanvas.jsx` for 2.5s so the user sees exactly which formula or diagram node the AI is referring to)
  - `event: delta` — `{ text }` (appended to active assistant message)
  - `event: tool_suggestion` — `{ type: 'sticky' | 'text', title, content, anchorElementIds }` (renders an explicit Human-in-the-Loop preview card with **Pin to Board** and **Dismiss** buttons; never auto-mutates the board and is hidden when `readOnly === true`)
  - `event: done` — `{ messageId, stepsUsed, toolUsage, usage, latencyMs, quotaRemaining }`
  - `event: error` — `{ code, message, retryAfter }`
- **Live Loop & Tool Usage Transparency UI**:
  - While the agent loop runs across steps (`1..4`), `BoardAIResponsePanel.jsx` displays a compact animated step chip (`Reasoning (step 1/4)` → `Verifying equation…` → `Explanation ready`).
  - Once completed, if `toolUsage.length > 0`, a subtle collapsible badge (`Used N tools · M steps`) appears at the top of the assistant bubble; expanding it lists each tool used (`evaluate_math_expression`, `inspect_board_elements`, `recall_board_memory`, `highlight_board_elements`, `suggest_board_note`), its status (`ALLOWED` / `BLOCKED`), duration (`ms`), and human-readable summary.
- **Smart Vision Snapshot Deduplication**: Before calling `POST /ai/explain`, `computeBoardHash(scope, selectedIds, elements)` compares against `lastCapturedBoardHash`. If unchanged on a follow-up turn (and the user didn't toggle *"Re-scan Board"*), the client sends `boardHash` without re-uploading the base64 PNG, keeping follow-ups fast and token-efficient.
- Cleanly cancels via `AbortController.abort()` when the user clicks **Stop**, switches boards, or unmounts the page.

### 6.2.1 Memory Transparency & Frontend Output Guardrails
- **Memory Indicator & Drawer (`BoardAIMemoryDrawer.jsx`)**:
  - A subtle **Memory (`N`)** badge in the `BoardAIResponsePanel` header shows how many lesson facts / preferences are active for the current board.
  - Opening the drawer calls `GET /api/boards/:boardId/ai/memory` so users can inspect, pin, manually add (e.g., *"Always explain with SI units"*), or delete any board/user memory item (`DELETE /api/boards/:boardId/ai/memory/:memoryId`).
- **Strict Client-Side Output Guardrails**:
  - Render Markdown with `react-markdown` **without `rehype-raw`** so raw HTML tags (`<script>`, `<iframe>`, `<img>` trackers) are never executed.
  - Configure KaTeX with `{ strict: 'warn', trust: false, maxExpand: 500 }` to block malicious LaTeX macros (`\href{javascript:...}`, `\htmlClass`, infinite macro expansion).
  - Restrict rendered Markdown link protocols strictly to `https:` and `http:` (`rel="noopener noreferrer"`).
  - Never allow any SSE event to mutate `WhiteboardCanvas` elements automatically; `tool_suggestion` always requires an explicit user click (**Pin as Sticky Note** / **Insert as Text**).

### 6.3 User-Facing Error States
| Error Code | UI Treatment |
|------------|-------------|
| `AI_001` (Empty prompt) | Inline validation hint in prompt bar |
| `AI_002` (Image too large / invalid) | Auto-retry once with lower WebP resolution (`1024px`, `0.75` quality); if still failing, show toast |
| `AI_004` (Rate limit / quota exceeded) | Inline amber banner inside panel with countdown (`retryAfter` seconds) |
| `AI_005` (OpenRouter API key not configured) | Disabled prompt bar with subtle tooltip: *"AI Agent unavailable — server OpenRouter API key not configured"* |
| `AI_006` / `AI_007` (Upstream OpenRouter / provider timeout or error) | Error bubble inside thread with one-click **Retry** button |
| `AI_010` (OpenRouter credits exhausted — HTTP `402`) | Non-retryable warning banner: *"AI temporarily unavailable — provider credit limit reached"* |
| `GUARD_008` / `GUARD_009` (Guardrail block or harness step cap) | Neutral inline notice explaining the safety limit or step cap while keeping any synthesized explanation visible |
| Network disconnect | Graceful message preserving partial streamed text + **Retry** button |

---

## 7. Real-Time Collaboration Integration (Socket.io)
- **Default Behavior (Private Tutor)**: Asking the AI a question is private to the asking user so viewers don't interrupt a presenter's screen.
- **Presenter Broadcast (`board:ai:share`)**:
  - Presenters (board owner or collaborative editor) can click **"Share to Board"** on any AI explanation message.
  - Emits `board:ai:share` with `{ boardId, messageId, prompt, answer, sharedBy }`.
  - Other users in room `board:<boardId>` receive a non-intrusive toast/badge (`✨ <username> shared an AI explanation`) and can expand the shared explanation card in their `BoardAIResponsePanel`.
- **Pinned Notes**: Any AI explanation pinned as a `sticky` or `text` element uses the existing `board:element:add` Socket.io event and `PUT /api/boards/:boardId` persistence—requiring zero breaking changes to whiteboard sync.

---

## 8. Accessibility, Theme & Performance Targets
- **Light & Dark Theme**: Full parity with `ThemeContext.jsx` using existing `glass-overlay`, `dark:bg-slate-900`, high-contrast KaTeX text colors, and readable code block backgrounds.
- **Accessibility**:
  - `aria-label="Ask AI about the board"` on prompt input.
  - `aria-live="polite"` on the streaming response container (throttled announcements).
  - Full keyboard operability (`Tab`, `Enter`, `Esc`).
- **Performance Budgets**:
  - Offscreen board snapshot capture: **< 60 ms** for up to 300 elements.
  - First streamed token display (TTFT): **< 1.5 s** typical (network dependent).
  - Zero frame drops on the 60–120fps `WhiteboardCanvas` draw/drag loop while the AI panel is open or streaming.
  - Bundle impact: `react-markdown`, `remark-math`, `rehype-katex`, and `katex` loaded via lazy chunk splitting (`React.lazy` on `BoardAIResponsePanel`) so initial app load on non-board routes has **0 KB** overhead.

---

## 9. Frontend Acceptance Criteria
1. Navigating to `/board` displays the **AI Prompt Bar** cleanly positioned directly below the Header search box without overlapping the search dropdown or board toolbar.
2. Writing a handwritten formula with the **Pen** tool (e.g., quadratic formula or integral) and entering *"explain this formula"* produces a streamed, KaTeX-rendered step-by-step explanation accurately reading the handwritten formula.
3. Typing text or drawing a flowchart/diagram and asking *"explain this"* accurately explains the diagram using both the visual snapshot and structured element text.
4. Selecting a subset of elements with the **Select** marquee shows `✨ Ask AI` in the Selection Quick-Action Pill and scopes the AI capture strictly to the selected bounding box.
5. Clicking **Pin as Sticky Note** places the AI summary onto the infinite canvas, broadcasts it in real time via Socket.io (`board:element:add`), and persists it in PostgreSQL.
6. Typing inside the AI Prompt Bar never triggers canvas hotkeys (`Space`, `Delete`, `Backspace`, `Ctrl+A`).
7. Follow-up questions maintain board conversation context and automatically re-capture the board if the user draws new elements between turns.
8. Switching boards (`WhiteboardPage` switcher) cleanly aborts any active stream and loads the newly selected board's AI history.
