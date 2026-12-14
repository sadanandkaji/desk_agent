import { useState, useEffect, useRef, useCallback } from 'react';
import toast from 'react-hot-toast';
import boardAiService from '../services/boardAiService';
import socketService from '../services/socketService';

export default function useBoardAi({
  boardId,
  selectedCount = 0,
  captureBoardForAi,
  onHighlightElements,
  onBoardStreamEvent,
}) {
  const [prompt, setPrompt] = useState('');
  const [scope, setScope] = useState('viewport');
  const [isOpen, setIsOpen] = useState(false);
  const [isMemoryOpen, setIsMemoryOpen] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [activeStep, setActiveStep] = useState(null);
  const [messages, setMessages] = useState([]);
  const [memories, setMemories] = useState({ boardMemories: [], userMemories: [], runningSummary: null });
  const [status, setStatus] = useState({
    enabled: true,
    provider: 'openrouter',
    model: 'anthropic/claude-haiku-4.5',
    limits: null,
  });
  const [error, setError] = useState(null);
  const [lastBoardHash, setLastBoardHash] = useState(null);

  const abortRef = useRef(null);
  const pendingDeltaRef = useRef('');
  const flushTimerRef = useRef(null);
  const activeAssistantIdRef = useRef(null);

  // Automatically default scope to 'selection' when user selects elements, and revert when cleared
  useEffect(() => {
    if (selectedCount > 0) {
      setScope('selection');
    } else {
      setScope((prev) => (prev === 'selection' ? 'viewport' : prev));
    }
  }, [selectedCount]);

  // Hydrate status, history, and memories when boardId changes
  useEffect(() => {
    if (!boardId) return undefined;
    let active = true;

    setMessages([]);
    setMemories({ boardMemories: [], userMemories: [], runningSummary: null });
    setError(null);
    setActiveStep(null);
    setLastBoardHash(null);

    Promise.all([
      boardAiService.getStatus(boardId).catch(() => null),
      boardAiService.getHistory(boardId, 30).catch(() => null),
      boardAiService.getMemories(boardId).catch(() => null),
    ]).then(([st, hist, mem]) => {
      if (!active) return;
      if (st) setStatus(st);
      if (hist?.messages) setMessages(hist.messages);
      if (mem) setMemories(mem);
    });

    return () => {
      active = false;
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      if (flushTimerRef.current) {
        clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
    };
  }, [boardId]);

  // Listen for presenter-shared AI explanations over Socket.io
  useEffect(() => {
    if (!boardId) return undefined;

    const handleSharedExplanation = (payload) => {
      if (!payload || payload.boardId !== boardId || !payload.answer) return;
      const sharedId = `shared_${payload.messageId || Date.now()}`;
      setMessages((prev) => {
        if (prev.some((m) => m.id === sharedId)) return prev;
        return [
          ...prev,
          {
            id: sharedId,
            role: 'assistant',
            content: payload.answer,
            promptPreview: payload.prompt || null,
            suggestedNote: payload.suggestedNote || null,
            sharedBy: payload.sharedBy || 'Presenter',
            createdAt: payload.timestamp || new Date().toISOString(),
          },
        ];
      });
      toast(`✨ ${payload.sharedBy || 'Presenter'} shared an AI explanation`, { duration: 3500 });
    };

    socketService.on('board:ai:share', handleSharedExplanation);
    return () => {
      socketService.off('board:ai:share', handleSharedExplanation);
    };
  }, [boardId]);

  const flushDeltasNow = useCallback(() => {
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    const chunk = pendingDeltaRef.current;
    const targetId = activeAssistantIdRef.current;
    if (!chunk || !targetId) return;
    pendingDeltaRef.current = '';

    setMessages((prev) =>
      prev.map((m) => (m.id === targetId ? { ...m, content: `${m.content || ''}${chunk}` } : m))
    );
  }, []);

  const scheduleDeltaFlush = useCallback(() => {
    if (flushTimerRef.current) return;
    flushTimerRef.current = setTimeout(() => {
      flushDeltasNow();
    }, 50);
  }, [flushDeltasNow]);

  const stopStreaming = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    flushDeltasNow();
    setIsStreaming(false);
    setActiveStep(null);
  }, [flushDeltasNow]);

  const refreshMemories = useCallback(async () => {
    if (!boardId) return;
    try {
      const mem = await boardAiService.getMemories(boardId);
      setMemories(mem);
    } catch {
      // ignore
    }
  }, [boardId]);

  const askAi = useCallback(
    async (
      customPrompt = null,
      { forceScope = null, forceRescan = false, suggestNote = false, focusedText = null } = {}
    ) => {
      if (!boardId) return;
      const finalPrompt = String(customPrompt ?? prompt).trim();
      if (!finalPrompt) {
        toast.error('Type what you want the AI to explain on the board');
        return;
      }
      if (!status.enabled) {
        toast.error('Board AI Agent is not configured on the server');
        return;
      }

      if (abortRef.current) {
        abortRef.current.abort();
      }

      const effectiveScope = forceScope || scope;
      const captured = captureBoardForAi ? captureBoardForAi(effectiveScope) : null;
      const currentHash = captured?.boardHash || null;
      const isUnchanged = Boolean(
        !forceRescan && !focusedText && currentHash && lastBoardHash && currentHash === lastBoardHash
      );

      const snapshotPayload = isUnchanged
        ? { boardHash: currentHash }
        : captured?.snapshot || null;

      const userTempId = `u_${Date.now()}`;
      const assistantTempId = `a_${Date.now() + 1}`;
      activeAssistantIdRef.current = assistantTempId;
      pendingDeltaRef.current = '';

      setError(null);
      // Immediately shrink the AI panel back into the bottom-left round circle so the board stays 100% visible!
      setIsOpen(false);
      setIsStreaming(true);
      setActiveStep({
        step: 1,
        maxSteps: 4,
        phase: 'thinking',
        label: focusedText?.text ? `Drawing visual for "${focusedText.text.slice(0, 28)}"…` : 'Drawing visual explanation…',
        status: 'running',
      });
      if (customPrompt === null) {
        setPrompt('');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: userTempId,
          role: 'user',
          content: finalPrompt,
          focusedPreview: focusedText?.text || null,
          scope: effectiveScope,
          thumbnailUrl: isUnchanged || focusedText ? null : captured?.thumbnailUrl || null,
          createdAt: new Date().toISOString(),
        },
        {
          id: assistantTempId,
          role: 'assistant',
          content: '',
          scope: effectiveScope,
          visualDiagrams: [],
          boardDiagram: null,
          suggestedNote: null,
          toolUsage: [],
          stepsUsed: null,
          streaming: true,
          createdAt: new Date().toISOString(),
        },
      ]);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        await boardAiService.streamExplain(
          boardId,
          {
            prompt: finalPrompt,
            focusedText,
            scope: effectiveScope,
            suggestNote,
            snapshot: snapshotPayload,
            boardContext: captured?.boardContext || {},
          },
          {
            signal: controller.signal,
            onEvent: (eventName, data) => {
              if (eventName === 'agent_step') {
                setActiveStep(data);
              } else if (eventName === 'highlight_elements') {
                if (onHighlightElements && Array.isArray(data?.elementIds)) {
                  onHighlightElements(data.elementIds, data.label || '');
                }
              } else if (
                eventName === 'board_op' ||
                eventName === 'board_stream_start' ||
                eventName === 'board_stream_node' ||
                eventName === 'board_stream_arrow' ||
                eventName === 'board_stream_svg' ||
                eventName === 'board_stream_done'
              ) {
                onBoardStreamEvent?.(eventName, data);
              } else if (eventName === 'visual_diagram') {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantTempId
                      ? {
                          ...m,
                          visualDiagrams: [...(m.visualDiagrams || []), data],
                        }
                      : m
                  )
                );
              } else if (eventName === 'board_diagram') {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantTempId ? { ...m, boardDiagram: data } : m
                  )
                );
              } else if (eventName === 'delta') {
                pendingDeltaRef.current += data?.text || '';
                scheduleDeltaFlush();
              } else if (eventName === 'tool_suggestion') {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantTempId ? { ...m, suggestedNote: data } : m
                  )
                );
              } else if (eventName === 'done') {
                flushDeltasNow();
                if (currentHash) setLastBoardHash(currentHash);
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantTempId
                      ? {
                          ...m,
                          id: data?.messageId || assistantTempId,
                          streaming: false,
                          model: data?.model || status.model,
                          stepsUsed: data?.stepsUsed || 1,
                          toolUsage: Array.isArray(data?.toolUsage) ? data.toolUsage : [],
                          visualDiagrams:
                            Array.isArray(data?.visualDiagrams) && data.visualDiagrams.length > 0
                              ? data.visualDiagrams
                              : m.visualDiagrams || [],
                          boardDiagram: data?.boardDiagram || m.boardDiagram || null,
                          usage: data?.usage || null,
                          latencyMs: data?.latencyMs || null,
                        }
                      : m
                  )
                );
                if (data?.quotaRemaining !== undefined && data?.quotaRemaining !== null) {
                  setStatus((prev) => ({
                    ...prev,
                    limits: prev.limits
                      ? { ...prev.limits, dailyRemaining: data.quotaRemaining }
                      : prev.limits,
                  }));
                }
                // Refresh memory badge if agent saved a memory during this turn
                if (
                  Array.isArray(data?.toolUsage) &&
                  data.toolUsage.some((t) => t.toolName === 'save_board_memory' && t.status === 'ALLOWED')
                ) {
                  refreshMemories();
                }
              } else if (eventName === 'error') {
                flushDeltasNow();
                const errMsg = data?.message || 'AI explanation interrupted';
                setError({
                  code: data?.code || 'AI_007',
                  message: errMsg,
                  retryable: data?.retryable !== false,
                });
                toast.error(errMsg);
              }
            },
          }
        );
      } catch (err) {
        flushDeltasNow();
        if (err.name === 'AbortError') {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantTempId ? { ...m, streaming: false } : m))
          );
        } else {
          const errMsg = err.message || 'Could not reach Board AI Agent';
          setError({
            code: err.code || 'AI_007',
            message: errMsg,
            retryAfter: err.retryAfter || null,
            retryable: err.code !== 'AI_005' && err.code !== 'AI_010',
          });
          toast.error(errMsg);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantTempId
                ? { ...m, streaming: false, content: m.content || '' }
                : m
            )
          );
        }
      } finally {
        flushDeltasNow();
        abortRef.current = null;
        activeAssistantIdRef.current = null;
        setIsStreaming(false);
        setActiveStep(null);
      }
    },
    [
      boardId,
      prompt,
      scope,
      status.enabled,
      status.model,
      captureBoardForAi,
      lastBoardHash,
      onHighlightElements,
      onBoardStreamEvent,
      scheduleDeltaFlush,
      flushDeltasNow,
      refreshMemories,
    ]
  );

  const clearConversation = useCallback(async () => {
    if (!boardId) return;
    stopStreaming();
    try {
      await boardAiService.clearHistory(boardId);
      setMessages([]);
      setLastBoardHash(null);
      setError(null);
      toast.success('AI conversation cleared');
    } catch (err) {
      toast.error(err.message || 'Could not clear history');
    }
  }, [boardId, stopStreaming]);

  const addMemory = useCallback(
    async (payload) => {
      if (!boardId) return;
      const saved = await boardAiService.createMemory(boardId, payload);
      await refreshMemories();
      toast.success('Memory saved');
      return saved;
    },
    [boardId, refreshMemories]
  );

  const removeMemory = useCallback(
    async (memoryId) => {
      if (!boardId) return;
      await boardAiService.deleteMemory(boardId, memoryId);
      await refreshMemories();
      toast.success('Memory removed');
    },
    [boardId, refreshMemories]
  );

  const shareMessageToBoard = useCallback(
    (msg) => {
      if (!boardId || !msg?.content) return;
      socketService.emit('board:ai:share', {
        boardId,
        messageId: msg.id,
        prompt: msg.promptPreview || '',
        answer: msg.content,
        suggestedNote: msg.suggestedNote || null,
      });
      toast.success('AI explanation shared with board viewers');
    },
    [boardId]
  );

  const askFocusedText = useCallback(
    (selectedText, { parentText = null, source = 'board_word' } = {}) => {
      const clean = String(selectedText || '').trim();
      if (!clean) return;
      const isSingleWord = !/\s/.test(clean);
      const promptText = isSingleWord
        ? `Explain the word "${clean}" visually using a clear picture/diagram (no long description).`
        : `Explain "${clean}" visually using a clear graphical diagram (no long description).`;
      askAi(promptText, {
        focusedText: { text: clean, parentText, source },
      });
    },
    [askAi]
  );

  const totalMemoryCount =
    (memories.boardMemories?.length || 0) + (memories.userMemories?.length || 0);

  return {
    prompt,
    setPrompt,
    scope,
    setScope,
    isOpen,
    setIsOpen,
    isMemoryOpen,
    setIsMemoryOpen,
    isStreaming,
    activeStep,
    messages,
    memories,
    totalMemoryCount,
    status,
    error,
    setError,
    askAi,
    askFocusedText,
    stopStreaming,
    clearConversation,
    refreshMemories,
    addMemory,
    removeMemory,
    shareMessageToBoard,
  };
}
