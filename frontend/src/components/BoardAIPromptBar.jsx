import React, { Suspense, useRef, useEffect } from 'react';
import {
  FiBookmark,
  FiSend,
  FiSquare,
  FiX,
  FiZap,
} from 'react-icons/fi';

const BoardAIResponsePanel = React.lazy(() => import('./BoardAIResponsePanel'));

const QUICK_PROMPTS = [
  { label: 'Sketch Formula', prompt: 'Sketch this formula visually right on the board with color-coded boxes, arrows, labels, and sticky notes.' },
  { label: 'Sketch Topic', prompt: 'Sketch a clear visual diagram of this topic on the board using boxes, circles, arrows, pen accents, and sticky notes.' },
  { label: 'Check Math', prompt: 'Verify the math on this board and sketch the step-by-step check visually on the board.' },
  { label: 'Fix Overlaps', prompt: 'Run review_board_layout to cleanly fix any overlapping boxes, text, or arrows on this board.' },
];

export default function BoardAIPromptBar({
  ai,
  selectedCount = 0,
  canEdit = true,
  inputRef: externalInputRef = null,
  onPinToBoard,
  onDrawBoardDiagram,
  onPlaceSvgOnBoard,
}) {
  const localInputRef = useRef(null);
  const inputRef = externalInputRef || localInputRef;
  const lastSubmittedPromptRef = useRef('');

  // Auto-grow prompt textarea vertically as text increases
  useEffect(() => {
    const ta = inputRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(144, Math.max(36, ta.scrollHeight))}px`;
  }, [ai.prompt, ai.isOpen, inputRef]);

  // Global keyboard shortcut: Ctrl+/ opens & focuses bottom-left AI circle; Esc shrinks back to circle
  useEffect(() => {
    const onGlobalKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        ai.setIsOpen(true);
        requestAnimationFrame(() => inputRef.current?.focus());
        return;
      }
      if (e.key === 'Escape' && ai.isOpen) {
        ai.setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [ai, inputRef]);

  const handleSubmit = (e) => {
    e?.preventDefault();
    if (ai.isStreaming) return;
    const text = ai.prompt.trim();
    const effective =
      text ||
      (selectedCount > 0
        ? 'Sketch a clear visual diagram explaining the selected content on the board.'
        : 'Sketch a clear visual diagram explaining what is on this board.');
    lastSubmittedPromptRef.current = effective;
    // Shrinks immediately to the bottom-left circle inside askAi()
    ai.askAi(text ? null : effective);
  };

  const handleQuickPrompt = (q) => {
    if (ai.isStreaming) return;
    lastSubmittedPromptRef.current = q.prompt;
    ai.askAi(q.prompt);
  };

  const handleRetry = () => {
    if (lastSubmittedPromptRef.current) {
      ai.askAi(lastSubmittedPromptRef.current, { forceRescan: true });
    }
  };

  const disabled = !ai.status?.enabled;

  return (
    <div
      className="pointer-events-auto flex flex-col items-start gap-2"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* EXPANDED POPOVER: Only shown when user explicitly clicks the bottom-left round circle */}
      {ai.isOpen && (
        <div className="w-[min(430px,calc(100vw-24px))] flex flex-col gap-2 animate-scaleIn origin-bottom-left">
          {/* Full Chat & Visual History Panel */}
          <Suspense
            fallback={
              <div className="rounded-2xl glass-overlay p-4 text-xs text-slate-600 dark:text-slate-300 text-center">
                Loading Desk AI…
              </div>
            }
          >
            <BoardAIResponsePanel
              messages={ai.messages}
              isStreaming={ai.isStreaming}
              activeStep={ai.activeStep}
              status={ai.status}
              error={ai.error}
              canEdit={canEdit}
              memories={ai.memories}
              totalMemoryCount={ai.totalMemoryCount}
              isMemoryOpen={ai.isMemoryOpen}
              onToggleMemory={() => ai.setIsMemoryOpen((v) => !v)}
              onAddMemory={ai.addMemory}
              onDeleteMemory={ai.removeMemory}
              onClearHistory={ai.clearConversation}
              onClose={() => ai.setIsOpen(false)}
              onRetry={handleRetry}
              onPinToBoard={onPinToBoard}
              onDrawBoardDiagram={onDrawBoardDiagram}
              onPlaceSvgOnBoard={onPlaceSvgOnBoard}
              onExplainFocusedText={ai.askFocusedText}
              onShareMessage={ai.shareMessageToBoard}
            />
          </Suspense>

          {/* Auto-Growing Multiline Prompt Box (grows vertically as text increases, shrinks to circle on Ask AI!) */}
          <div className="glass-overlay rounded-2xl p-2.5 shadow-2xl border border-slate-200/80 dark:border-white/15 space-y-2">
            <form onSubmit={handleSubmit} className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                rows={1}
                value={ai.prompt}
                disabled={disabled}
                onChange={(e) => ai.setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit(e);
                  } else if (e.key === 'Escape') {
                    e.stopPropagation();
                    ai.setIsOpen(false);
                  }
                }}
                placeholder={
                  disabled
                    ? 'AI Agent unavailable — set OPENROUTER_API_KEY on backend'
                    : selectedCount > 0
                    ? `Ask AI to sketch about ${selectedCount} selected item${selectedCount === 1 ? '' : 's'}…`
                    : 'Tell Desk AI what to sketch on the board… (Enter to sketch)'
                }
                aria-label="Ask AI about the board"
                className="board-inline-input flex-1 min-w-0 text-xs sm:text-[13px] font-medium text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-400 bg-transparent border-none outline-none px-1.5 py-1.5 resize-none leading-snug overflow-y-auto"
                style={{
                  background: 'transparent',
                  border: 'none',
                  boxShadow: 'none',
                  minHeight: '36px',
                  maxHeight: '144px',
                }}
              />

              {ai.isStreaming ? (
                <button
                  type="button"
                  onClick={ai.stopStreaming}
                  className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1 shadow-sm flex-shrink-0"
                  title="Stop sketching"
                >
                  <FiSquare size={11} />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={disabled}
                  className="px-3 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1 shadow-sm flex-shrink-0 transition-all"
                  title="Ask AI (shrinks to circle & sketches on board)"
                >
                  <FiSend size={12} />
                  <span>Ask AI</span>
                </button>
              )}
            </form>

            {/* Controls & Quick Chips */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-200/60 dark:border-white/10">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  disabled={disabled || ai.isStreaming}
                  onClick={() => handleQuickPrompt(q)}
                  className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100/90 hover:bg-blue-500/15 dark:bg-white/10 dark:hover:bg-sky-500/20 text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-sky-300 whitespace-nowrap transition-colors disabled:opacity-40"
                >
                  {q.label}
                </button>
              ))}

              <div className="flex items-center gap-1 ml-auto">
                <select
                  value={ai.scope}
                  disabled={disabled || ai.isStreaming}
                  onChange={(e) => ai.setScope(e.target.value)}
                  title="Choose what the AI inspects"
                  className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-white/10 outline-none cursor-pointer"
                >
                  <option value="viewport">View</option>
                  {selectedCount > 0 && <option value="selection">Selected ({selectedCount})</option>}
                  <option value="full">Full Board</option>
                </select>
                <button
                  type="button"
                  onClick={() => ai.setIsMemoryOpen((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                    ai.isMemoryOpen
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
                  }`}
                  title="AI Memory"
                >
                  <FiBookmark size={10} />
                  <span>{ai.totalMemoryCount}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SIMPLE ROUND AI CIRCLE AT BOTTOM-LEFT CORNER (+ compact live status pill while sketching) */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            const next = !ai.isOpen;
            ai.setIsOpen(next);
            if (next) {
              requestAnimationFrame(() => inputRef.current?.focus());
            }
          }}
          className={`relative w-12 h-12 rounded-full flex items-center justify-center text-white shadow-xl transition-all hover:scale-105 active:scale-95 ${
            ai.isOpen
              ? 'bg-slate-900 dark:bg-slate-700 ring-2 ring-white/40'
              : 'bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-600 ring-2 ring-white/70 dark:ring-white/25'
          }`}
          title={ai.isOpen ? 'Shrink Desk AI to circle (Esc)' : 'Open Desk AI (Ctrl+/)'}
          aria-label={ai.isOpen ? 'Close Desk AI' : 'Open Desk AI'}
        >
          {ai.isStreaming && !ai.isOpen && (
            <span className="absolute inset-0 rounded-full bg-sky-400/50 animate-ping pointer-events-none" />
          )}
          {ai.isOpen ? <FiX size={20} /> : <FiZap size={20} className="relative z-10" />}
          {!ai.isOpen && ai.messages.length > 0 && !ai.isStreaming && (
            <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-400 ring-2 ring-white dark:ring-slate-900" />
          )}
        </button>

        {/* Compact live status pill next to the circle while AI is sketching on the board */}
        {!ai.isOpen && ai.isStreaming && (
          <div className="glass-overlay rounded-full px-3 py-1.5 shadow-lg border border-sky-300/60 dark:border-sky-500/30 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-sky-500 animate-pulse" />
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap max-w-[220px] truncate">
              {ai.activeStep?.label || 'Desk AI sketching on board…'}
            </span>
            <button
              type="button"
              onClick={ai.stopStreaming}
              className="p-1 rounded-full bg-rose-600 hover:bg-rose-700 text-white"
              title="Stop sketching"
            >
              <FiSquare size={9} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
