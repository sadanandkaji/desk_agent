import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import {
  FiBookmark,
  FiCheck,
  FiChevronDown,
  FiChevronUp,
  FiCopy,
  FiCpu,
  FiFileText,
  FiRefreshCw,
  FiShare2,
  FiTrash2,
  FiType,
  FiX,
  FiAlertTriangle,
  FiZap,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import BoardAIMemoryDrawer from './BoardAIMemoryDrawer';
import BoardVisualDiagram, { BoardDiagramProposalCard } from './BoardVisualDiagram';
import { formatExplanationForBoard } from '../utils/boardCapture';

const SAFE_KATEX_OPTIONS = {
  strict: 'warn',
  trust: false,
  maxExpand: 500,
  throwOnError: false,
};

const safeUrlTransform = (url) => {
  try {
    const parsed = new URL(url, window.location.origin);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    // ignore invalid URLs
  }
  return '';
};

function ToolUsageTrace({ toolUsage = [], stepsUsed = 1 }) {
  const [expanded, setExpanded] = useState(false);
  if (!Array.isArray(toolUsage) || toolUsage.length === 0) return null;

  return (
    <div className="mb-2">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/10 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 transition-colors"
      >
        <FiCpu size={10} />
        <span>
          Used {toolUsage.length} tool{toolUsage.length === 1 ? '' : 's'} · {stepsUsed || 1} step
          {(stepsUsed || 1) === 1 ? '' : 's'}
        </span>
        {expanded ? <FiChevronUp size={11} /> : <FiChevronDown size={11} />}
      </button>

      {expanded && (
        <div className="mt-1.5 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 p-2 space-y-1">
          {toolUsage.map((t, idx) => (
            <div
              key={`${t.toolName}_${idx}`}
              className="flex items-start justify-between gap-2 text-[11px]"
            >
              <div className="min-w-0">
                <span
                  className={`inline-block px-1.5 py-0.2 rounded font-mono text-[10px] font-bold mr-1.5 ${
                    t.status === 'BLOCKED'
                      ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      : t.status === 'ERROR' || t.status === 'TIMEOUT'
                      ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {t.toolName}
                </span>
                <span className="text-slate-600 dark:text-slate-300 break-words">{t.summary}</span>
              </div>
              {t.durationMs != null && (
                <span className="text-[10px] text-slate-400 font-mono flex-shrink-0">
                  {t.durationMs}ms
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function BoardAIResponsePanel({
  messages = [],
  isStreaming = false,
  activeStep = null,
  status = {},
  error = null,
  canEdit = true,
  memories,
  totalMemoryCount = 0,
  isMemoryOpen = false,
  onToggleMemory,
  onAddMemory,
  onDeleteMemory,
  onClearHistory,
  onClose,
  onRetry,
  onPinToBoard,
  onDrawBoardDiagram,
  onPlaceSvgOnBoard,
  onExplainFocusedText,
  onShareMessage,
}) {
  const scrollRef = useRef(null);
  const [copiedId, setCopiedId] = useState(null);
  const [dismissedSuggestions, setDismissedSuggestions] = useState(() => new Set());
  const [dismissedDiagrams, setDismissedDiagrams] = useState(() => new Set());
  const [textSelectionPopup, setTextSelectionPopup] = useState(null); // { text, parentText }

  const handleTextMouseUp = (parentText) => {
    const sel = window.getSelection?.();
    const picked = String(sel?.toString() || '').trim();
    if (picked.length >= 1 && picked.length <= 280) {
      setTextSelectionPopup({ text: picked, parentText });
    } else {
      setTextSelectionPopup(null);
    }
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, isStreaming, activeStep]);

  const handleCopy = (msg) => {
    if (!msg?.content) return;
    navigator.clipboard.writeText(msg.content);
    setCopiedId(msg.id);
    toast.success('Explanation copied');
    setTimeout(() => setCopiedId((cur) => (cur === msg.id ? null : cur)), 1500);
  };

  const handleDismissSuggestion = (msgId) => {
    setDismissedSuggestions((prev) => {
      const next = new Set(prev);
      next.add(msgId);
      return next;
    });
  };

  const shortModel = String(status?.model || 'claude-haiku-4.5').split('/').pop();

  return (
    <div
      className="w-full rounded-2xl glass-overlay shadow-2xl border border-slate-200/80 dark:border-white/15 overflow-hidden flex flex-col"
      aria-live="polite"
    >
      {/* Header Bar */}
      <div className="px-3 py-2 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 bg-white/60 dark:bg-slate-900/60">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 rounded-full flex-shrink-0 ${
              isStreaming
                ? 'bg-sky-500 animate-pulse shadow-[0_0_8px_rgba(14,165,233,0.9)]'
                : 'bg-emerald-500'
            }`}
          />
          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
            {isStreaming && activeStep?.label ? activeStep.label : 'Desk AI Tutor'}
          </span>
          <span className="hidden sm:inline-block px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300 truncate max-w-[140px]">
            {shortModel}
          </span>
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            type="button"
            onClick={onToggleMemory}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors ${
              isMemoryOpen
                ? 'bg-sky-600 text-white'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-white/10'
            }`}
            title="View & manage AI memory for this board"
          >
            <FiBookmark size={11} />
            <span>Memory ({totalMemoryCount})</span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
              title="Clear AI conversation"
            >
              <FiTrash2 size={13} />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors"
            title="Minimize AI panel (Esc)"
          >
            <FiX size={14} />
          </button>
        </div>
      </div>

      {/* Collapsible Memory Drawer */}
      {isMemoryOpen && (
        <BoardAIMemoryDrawer
          memories={memories}
          onAddMemory={onAddMemory}
          onDeleteMemory={onDeleteMemory}
          onClose={onToggleMemory}
        />
      )}

      {/* Floating Highlighted Word / 1-Sentence Instant Visual Explain Bar */}
      {textSelectionPopup && (
        <div className="px-3 py-1.5 bg-gradient-to-r from-sky-500/15 via-blue-500/15 to-indigo-500/15 border-b border-sky-300/50 dark:border-sky-500/30 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 truncate">
            Selected: &ldquo;<span className="text-blue-700 dark:text-sky-300 font-bold">{textSelectionPopup.text}</span>&rdquo;
          </span>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={() => {
                const { text, parentText } = textSelectionPopup;
                setTextSelectionPopup(null);
                window.getSelection?.()?.removeAllRanges();
                onExplainFocusedText?.(text, { parentText, source: 'ai_selection' });
              }}
              className="px-2.5 py-1 rounded-full bg-gradient-to-r from-sky-500 to-blue-600 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm"
            >
              <FiZap size={11} />
              <span>Explain Visually</span>
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  const { text } = textSelectionPopup;
                  setTextSelectionPopup(null);
                  window.getSelection?.()?.removeAllRanges();
                  onPinToBoard?.('text', text);
                }}
                className="px-2 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/15 text-slate-800 dark:text-slate-100 text-[11px] font-bold"
                title="Place this word/sentence on the board"
              >
                Put on Board
              </button>
            )}
            <button
              type="button"
              onClick={() => setTextSelectionPopup(null)}
              className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <FiX size={12} />
            </button>
          </div>
        </div>
      )}

      {/* Messages Thread */}
      <div
        ref={scrollRef}
        className="p-3 space-y-3 overflow-y-auto max-h-[52vh] text-xs sm:text-[13px] leading-relaxed"
      >
        {messages.length === 0 ? (
          <div className="py-4 text-center text-slate-500 dark:text-slate-400 space-y-1">
            <p className="font-semibold text-slate-700 dark:text-slate-200">
              Ask Desk AI about anything on this board
            </p>
            <p className="text-[11px]">
              Draw a formula, write an equation, or sketch a diagram—then prompt above to get a step-by-step explanation.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            const showSuggestion =
              canEdit &&
              msg.suggestedNote &&
              !dismissedSuggestions.has(msg.id);

            return (
              <div key={msg.id} className={isUser ? 'flex justify-end' : 'flex justify-start'}>
                {isUser ? (
                  <div className="max-w-[88%] rounded-2xl rounded-tr-sm bg-blue-600 text-white px-3 py-2 shadow-sm space-y-1.5">
                    {msg.thumbnailUrl && (
                      <div className="rounded-lg overflow-hidden border border-white/25 bg-white/10 max-w-[180px]">
                        <img
                          src={msg.thumbnailUrl}
                          alt="Captured board region"
                          className="w-full h-auto block max-h-24 object-contain"
                        />
                      </div>
                    )}
                    {msg.focusedPreview && (
                      <div className="text-[10px] font-bold bg-white/20 px-2 py-0.5 rounded-full inline-block">
                        Focus: &ldquo;{msg.focusedPreview}&rdquo;
                      </div>
                    )}
                    <p className="whitespace-pre-wrap break-words font-medium">{msg.content}</p>
                  </div>
                ) : (
                  <div className="w-full rounded-2xl rounded-tl-sm bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-white/10 px-3.5 py-2.5 shadow-sm text-slate-800 dark:text-slate-100">
                    {msg.sharedBy && (
                      <div className="mb-1.5 text-[10px] font-bold text-purple-600 dark:text-purple-300 flex items-center gap-1">
                        <FiShare2 size={10} />
                        <span>Shared by {msg.sharedBy}</span>
                      </div>
                    )}

                    <ToolUsageTrace toolUsage={msg.toolUsage} stepsUsed={msg.stepsUsed} />

                    {/* Visual Diagrams First (SVG / Mermaid / Clickable Visual Flow Cards) */}
                    {Array.isArray(msg.visualDiagrams) && msg.visualDiagrams.length > 0 && (
                      <div className="space-y-2">
                        {msg.visualDiagrams.map((diag, idx) => (
                          <BoardVisualDiagram
                            key={diag.id || idx}
                            diagram={diag}
                            canEdit={canEdit}
                            onPlaceSvgOnBoard={onPlaceSvgOnBoard}
                            onDrillDownTerm={onExplainFocusedText}
                          />
                        ))}
                      </div>
                    )}

                    {msg.content ? (
                      <div
                        onMouseUp={() => handleTextMouseUp(msg.content)}
                        title="Tip: Highlight any single word or 1 sentence to explain it visually"
                        className="select-text prose prose-xs sm:prose-sm dark:prose-invert max-w-none prose-p:my-1.5 prose-headings:my-2 prose-ul:my-1.5 prose-ol:my-1.5 prose-pre:bg-slate-900 prose-pre:text-slate-100 prose-code:text-blue-600 dark:prose-code:text-sky-300 overflow-x-auto"
                      >
                        <ReactMarkdown
                          remarkPlugins={[remarkMath]}
                          rehypePlugins={[[rehypeKatex, SAFE_KATEX_OPTIONS]]}
                          urlTransform={safeUrlTransform}
                          components={{
                            a: ({ node, ...props }) => (
                              <a {...props} target="_blank" rel="noopener noreferrer" />
                            ),
                          }}
                        >
                          {msg.content}
                        </ReactMarkdown>
                      </div>
                    ) : msg.streaming ? (
                      <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 py-1">
                        <span className="w-2 h-2 rounded-full bg-sky-500 animate-bounce" />
                        <span className="text-xs font-medium">
                          {activeStep?.label || 'Drawing visual diagram…'}
                        </span>
                      </div>
                    ) : null}

                    {/* Editable Native Board Diagram Proposal */}
                    {canEdit &&
                      msg.boardDiagram &&
                      !dismissedDiagrams.has(msg.id) &&
                      onDrawBoardDiagram && (
                        <BoardDiagramProposalCard
                          boardDiagram={msg.boardDiagram}
                          onDrawOnBoard={(bd) => {
                            onDrawBoardDiagram(bd);
                            setDismissedDiagrams((prev) => new Set(prev).add(msg.id));
                          }}
                          onDismiss={() =>
                            setDismissedDiagrams((prev) => new Set(prev).add(msg.id))
                          }
                        />
                      )}

                    {/* Human-in-the-Loop Board Note Proposal Card */}
                    {showSuggestion && (
                      <div className="mt-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-500/30 p-2.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-sky-800 dark:text-sky-200">
                            Suggested Board Note: {msg.suggestedNote.title}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDismissSuggestion(msg.id)}
                            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                            title="Dismiss suggestion"
                          >
                            <FiX size={12} />
                          </button>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-line">
                          {msg.suggestedNote.content}
                        </p>
                        <div className="flex items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              onPinToBoard('sticky', `${msg.suggestedNote.title}\n${msg.suggestedNote.content}`);
                              handleDismissSuggestion(msg.id);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold"
                          >
                            Pin as Sticky Note
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onPinToBoard('text', `${msg.suggestedNote.title}: ${msg.suggestedNote.content}`);
                              handleDismissSuggestion(msg.id);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-sky-300 dark:border-sky-500/40 text-sky-700 dark:text-sky-300 text-[11px] font-bold"
                          >
                            Insert as Text
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Message Action Bar */}
                    {!msg.streaming && msg.content && (
                      <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopy(msg)}
                          className="px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-1"
                        >
                          {copiedId === msg.id ? <FiCheck size={11} className="text-emerald-500" /> : <FiCopy size={11} />}
                          <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                        </button>

                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                onPinToBoard('sticky', formatExplanationForBoard(msg.content, 300))
                              }
                              className="px-2 py-1 rounded-lg text-[11px] font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-500/10 flex items-center gap-1"
                              title="Pin summary onto the board as a sticky note"
                            >
                              <FiFileText size={11} />
                              <span>Pin Note</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onPinToBoard('text', formatExplanationForBoard(msg.content, 240))
                              }
                              className="px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-1"
                              title="Insert summary onto the board as text"
                            >
                              <FiType size={11} />
                              <span>Insert Text</span>
                            </button>
                          </>
                        )}

                        {!msg.sharedBy && (
                          <button
                            type="button"
                            onClick={() => onShareMessage(msg)}
                            className="px-2 py-1 rounded-lg text-[11px] font-semibold text-purple-600 dark:text-purple-300 hover:bg-purple-500/10 flex items-center gap-1 ml-auto"
                            title="Share this explanation with everyone viewing this board"
                          >
                            <FiShare2 size={11} />
                            <span>Share to Board</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}

        {/* Inline Error Banner */}
        {error && (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/70 dark:border-amber-500/30 p-2.5 flex items-start justify-between gap-2 text-amber-900 dark:text-amber-200">
            <div className="flex items-start gap-2 min-w-0">
              <FiAlertTriangle size={14} className="mt-0.5 flex-shrink-0 text-amber-600" />
              <div className="min-w-0">
                <p className="text-xs font-bold">{error.message}</p>
                {error.retryAfter && (
                  <p className="text-[11px] opacity-80">Try again in ~{error.retryAfter}s.</p>
                )}
              </div>
            </div>
            {error.retryable && onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="px-2 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold flex items-center gap-1 flex-shrink-0"
              >
                <FiRefreshCw size={11} />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
