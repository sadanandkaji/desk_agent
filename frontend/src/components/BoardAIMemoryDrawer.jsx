import React, { useState } from 'react';
import { FiBookmark, FiPlus, FiTrash2, FiX, FiLayers, FiUser } from 'react-icons/fi';

export default function BoardAIMemoryDrawer({
  memories = { boardMemories: [], userMemories: [], runningSummary: null },
  onAddMemory,
  onDeleteMemory,
  onClose,
}) {
  const [scope, setScope] = useState('BOARD');
  const [category, setCategory] = useState('concept');
  const [keyInput, setKeyInput] = useState('');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) return;
    try {
      setSaving(true);
      await onAddMemory({
        scope,
        category: scope === 'USER' ? 'preference' : category,
        key: keyInput.trim() || `${category}:${Date.now().toString(36)}`,
        content: trimmed,
        isPinned: true,
      });
      setKeyInput('');
      setContent('');
    } finally {
      setSaving(false);
    }
  };

  const boardList = memories?.boardMemories || [];
  const userList = memories?.userMemories || [];

  return (
    <div className="border-t border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-slate-900/90 p-3 space-y-3 max-h-[42vh] overflow-y-auto">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
          <FiBookmark size={13} className="text-sky-600 dark:text-sky-400" />
          <span>Agent Memory &amp; Lesson Context</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300"
          title="Close memory panel"
        >
          <FiX size={13} />
        </button>
      </div>

      {memories?.runningSummary && (
        <div className="rounded-xl bg-white/80 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 p-2.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
            Rolling Session Summary
          </p>
          <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">
            {memories.runningSummary}
          </p>
        </div>
      )}

      {/* Board Lesson Memories */}
      <div className="space-y-1.5">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
          <FiLayers size={11} /> Board Memory ({boardList.length})
        </p>
        {boardList.length === 0 ? (
          <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
            No board facts saved yet. The AI automatically remembers key formulas &amp; variables, or you can pin one below.
          </p>
        ) : (
          <div className="space-y-1">
            {boardList.map((m) => (
              <div
                key={m.memoryId || m.id}
                className="flex items-start justify-between gap-2 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200/70 dark:border-white/10 px-2.5 py-1.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                      {m.category}
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-200 truncate">
                      {m.key}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-200 mt-0.5 break-words">
                    {m.content}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteMemory(m.memoryId || m.id)}
                  className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 flex-shrink-0"
                  title="Delete memory"
                >
                  <FiTrash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* User Learning Preferences */}
      <div className="space-y-1.5">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
          <FiUser size={11} /> Your Learning Preferences ({userList.length})
        </p>
        {userList.length === 0 ? (
          <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
            No personal style preferences saved yet (e.g., &ldquo;Always include SI units&rdquo;).
          </p>
        ) : (
          <div className="space-y-1">
            {userList.map((m) => (
              <div
                key={m.memoryId || m.id}
                className="flex items-start justify-between gap-2 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200/70 dark:border-white/10 px-2.5 py-1.5"
              >
                <div className="min-w-0">
                  <span className="text-[11px] font-mono font-semibold text-purple-600 dark:text-purple-300">
                    {m.key}
                  </span>
                  <p className="text-xs text-slate-700 dark:text-slate-200 mt-0.5 break-words">
                    {m.content}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteMemory(m.memoryId || m.id)}
                  className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 flex-shrink-0"
                  title="Delete preference"
                >
                  <FiTrash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pin New Memory Form */}
      <form onSubmit={handleSubmit} className="pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-2">
        <div className="flex items-center gap-1.5">
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/15 text-slate-800 dark:text-slate-100"
          >
            <option value="BOARD">This Board</option>
            <option value="USER">My Preference</option>
          </select>
          {scope === 'BOARD' && (
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/15 text-slate-800 dark:text-slate-100"
            >
              <option value="formula">Formula</option>
              <option value="variable">Variable</option>
              <option value="diagram">Diagram</option>
              <option value="concept">Concept</option>
            </select>
          )}
          <input
            type="text"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder="Key (e.g. var:g)"
            maxLength={60}
            className="flex-1 min-w-0 px-2 py-1 rounded-lg text-[11px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/15 text-slate-800 dark:text-slate-100"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={
              scope === 'USER'
                ? 'e.g. Always explain intuitively before formal proofs'
                : 'e.g. g = 9.81 m/s² (Earth gravity)'
            }
            maxLength={280}
            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/15 text-slate-800 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={saving || !content.trim()}
            className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1 flex-shrink-0"
          >
            <FiPlus size={12} />
            <span>Pin</span>
          </button>
        </div>
      </form>
    </div>
  );
}
