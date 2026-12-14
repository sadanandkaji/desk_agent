const { getAnthropicClient, getAnthropicConfig } = require('../config/anthropic');
const { ApiError } = require('../middleware/errorHandler.middleware');
const logger = require('../utils/logger');
const contextManager = require('./contextManager');
const { TOOL_REGISTRY, getAnthropicToolSchemas } = require('./tools');
const { validateToolCall, wrapToolOutput, createStreamRedactor } = require('./guardrails');

const createWorkingMemory = ({ boardId, userId, activeModel }) => ({
  boardId,
  userId,
  activeModel,
  currentStep: 1,
  startedAt: Date.now(),
  toolCallsUsed: 0,
  tokensUsed: 0,
  perToolCounts: new Map(),
  seenToolHashes: new Set(),
  toolUsageLedger: [],
  toolRunRecords: [],
  visualDiagrams: [],
  pendingBoardDiagram: null,
  lastSvgDiagram: null,
  didStreamBoardDiagram: false,
  boardOpsCount: 0,
  pendingSuggestion: null,
  highlightedIds: [],
  guardNotices: [],
  visualNudged: false,
  truncated: false,
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const classifyUpstreamError = (err) => {
  if (!err) return new ApiError('Upstream AI request failed', 502, 'AI_007');
  if (err instanceof ApiError) return err;
  if (err.name === 'AbortError' || err.code === 'ABORT_ERR') {
    return new ApiError('Request aborted before completion', 499, 'AI_009');
  }
  const status = err.status || err.statusCode;
  if (status === 402) {
    return new ApiError(
      'OpenRouter account credits exhausted or billing limit reached',
      503,
      'AI_010'
    );
  }
  if (status === 401 || status === 403) {
    return new ApiError('OpenRouter / Anthropic API authentication failed', 502, 'AI_007');
  }
  if (status === 408 || status === 504 || /timeout/i.test(err.message || '')) {
    return new ApiError('Upstream AI request timed out', 504, 'AI_006');
  }
  if (status === 429) {
    return new ApiError('Upstream AI provider rate limit reached. Please retry shortly.', 429, 'AI_004');
  }
  return new ApiError(err.message || 'Upstream AI provider error', 502, 'AI_007');
};

const isRetryableError = (err) => {
  const status = err?.status || err?.statusCode;
  return status === 429 || status === 502 || status === 503 || status === 529;
};

const withTimeout = (promise, ms, label) => {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
};

const accumulateUsage = (acc, usage) => {
  if (!usage) return;
  acc.inputTokens += Number(usage.input_tokens) || 0;
  acc.outputTokens += Number(usage.output_tokens) || 0;
  acc.cacheReadInputTokens += Number(usage.cache_read_input_tokens) || 0;
  acc.cacheCreationInputTokens += Number(usage.cache_creation_input_tokens) || 0;
};

const assertWithinBudgets = (workingMem, agentCfg, signal) => {
  if (signal?.aborted) {
    throw new ApiError('Request aborted by client', 499, 'AI_009');
  }
  if (Date.now() - workingMem.startedAt > agentCfg.wallClockTimeoutMs) {
    throw new ApiError('Agent execution exceeded wall-clock timeout', 504, 'AI_006');
  }
  if (workingMem.tokensUsed >= agentCfg.maxTotalTokens) {
    return false; // signal caller to synthesize & exit
  }
  return true;
};

const executeSingleTool = async ({ block, step, workingMem, serverContext, agentCfg, onEvent }) => {
  const toolName = String(block.name || '');
  const registryEntry = TOOL_REGISTRY[toolName] || null;
  const started = Date.now();

  const verdict = validateToolCall({
    toolName,
    toolInput: block.input,
    registryEntry,
    workingMem,
    serverContext,
    maxToolCalls: agentCfg.maxToolCalls,
  });

  if (!verdict.allowed) {
    const durationMs = Date.now() - started;
    workingMem.toolUsageLedger.push({
      step,
      toolName,
      status: 'BLOCKED',
      guardCode: verdict.guardCode,
      durationMs,
      summary: verdict.reason,
    });
    workingMem.toolRunRecords.push({
      stepIndex: step,
      toolName: toolName.slice(0, 60),
      status: 'BLOCKED',
      guardCode: verdict.guardCode,
      argsMeta: { keys: Object.keys(block.input || {}).slice(0, 10) },
      durationMs,
    });
    onEvent('agent_step', {
      step,
      phase: 'tool_result',
      toolName,
      label: `Guardrail blocked ${toolName}`,
      status: 'blocked',
      durationMs,
    });
    return {
      type: 'tool_result',
      tool_use_id: block.id,
      is_error: true,
      content: wrapToolOutput(toolName, { blocked: true, guardCode: verdict.guardCode, reason: verdict.reason }, 800),
    };
  }

  // Reserve call counts & loop-breaker hash before executing
  workingMem.toolCallsUsed += 1;
  workingMem.perToolCounts.set(toolName, (workingMem.perToolCounts.get(toolName) || 0) + 1);
  workingMem.seenToolHashes.add(verdict.callHash);

  onEvent('agent_step', {
    step,
    phase: 'tool_call',
    toolName,
    label: registryEntry.runningLabel,
    status: 'running',
  });

  try {
    const outcome = await withTimeout(
      registryEntry.execute(verdict.safeInput, {
        ...serverContext,
        workingMem,
        onEvent,
      }),
      agentCfg.toolTimeoutMs,
      `Tool ${toolName}`
    );

    const durationMs = Date.now() - started;
    const isErr = Boolean(outcome?.isError);
    const status = isErr ? 'BLOCKED' : 'ALLOWED';

    workingMem.toolUsageLedger.push({
      step,
      toolName,
      status,
      ...(outcome?.guardCode ? { guardCode: outcome.guardCode } : {}),
      durationMs,
      summary: outcome?.summary || registryEntry.doneLabel,
    });
    workingMem.toolRunRecords.push({
      stepIndex: step,
      toolName: toolName.slice(0, 60),
      status,
      guardCode: outcome?.guardCode || null,
      argsMeta: { keys: Object.keys(verdict.safeInput || {}).slice(0, 10) },
      durationMs,
    });

    onEvent('agent_step', {
      step,
      phase: 'tool_result',
      toolName,
      label: outcome?.summary || registryEntry.doneLabel,
      status: isErr ? 'blocked' : 'completed',
      durationMs,
    });

    return {
      type: 'tool_result',
      tool_use_id: block.id,
      ...(isErr ? { is_error: true } : {}),
      content: wrapToolOutput(toolName, outcome?.data ?? {}, agentCfg.maxToolOutputChars),
    };
  } catch (err) {
    const durationMs = Date.now() - started;
    const isTimeout = /timed out/i.test(err.message || '');
    const status = isTimeout ? 'TIMEOUT' : 'ERROR';
    workingMem.toolUsageLedger.push({
      step,
      toolName,
      status,
      durationMs,
      summary: err.message || 'Tool execution failed',
    });
    workingMem.toolRunRecords.push({
      stepIndex: step,
      toolName: toolName.slice(0, 60),
      status,
      guardCode: null,
      argsMeta: { keys: Object.keys(verdict.safeInput || {}).slice(0, 10) },
      durationMs,
    });
    onEvent('agent_step', {
      step,
      phase: 'tool_result',
      toolName,
      label: `${toolName} failed`,
      status: 'error',
      durationMs,
    });
    return {
      type: 'tool_result',
      tool_use_id: block.id,
      is_error: true,
      content: wrapToolOutput(toolName, { error: err.message || 'Tool execution failed' }, 800),
    };
  }
};

const executeToolsWithGuardrails = async ({ toolUseBlocks, step, workingMem, serverContext, agentCfg, onEvent }) => {
  const resultsById = new Map();
  const parallelBatch = [];
  const sequentialBatch = [];

  for (const block of toolUseBlocks) {
    const entry = TOOL_REGISTRY[block.name];
    if (entry && entry.parallelSafe) {
      parallelBatch.push(block);
    } else {
      sequentialBatch.push(block);
    }
  }

  // Execute read-only / UI-hint tools concurrently
  if (parallelBatch.length > 0) {
    const parallelResults = await Promise.all(
      parallelBatch.map((block) =>
        executeSingleTool({ block, step, workingMem, serverContext, agentCfg, onEvent })
      )
    );
    parallelResults.forEach((res) => resultsById.set(res.tool_use_id, res));
  }

  // Execute memory-write / proposal / unknown tools sequentially for deterministic caps
  for (const block of sequentialBatch) {
    const res = await executeSingleTool({ block, step, workingMem, serverContext, agentCfg, onEvent });
    resultsById.set(res.tool_use_id, res);
  }

  // Preserve original tool_use block ordering required by Anthropic Messages API
  return toolUseBlocks.map((b) => resultsById.get(b.id));
};

const invokeModelStreamWithRetry = async ({
  anthropic,
  params,
  cfg,
  workingMem,
  canEdit,
  hasEmittedAnyText,
  onEvent,
  signal,
}) => {
  let attempt = 0;
  let usedFallback = false;

  while (true) {
    let emittedInThisAttempt = false;
    const redactor = createStreamRedactor();
    let stepText = '';

    try {
      const stream = anthropic.messages.stream(
        {
          ...params,
          model: workingMem.activeModel,
        },
        { signal }
      );

      stream.on('text', (delta) => {
        const safeChunk = redactor.push(delta);
        if (safeChunk) {
          emittedInThisAttempt = true;
          stepText += safeChunk;
          onEvent('delta', { text: safeChunk });
        }
      });

      // Emit live drafting progress while board_sketch_scene streams in (elements are sent AFTER Reviewer Agent checks overlaps!)
      if (canEdit && typeof stream.on === 'function') {
        let lastReportedCount = 0;
        stream.on('inputJson', (_partialJson, snapshot) => {
          if (!snapshot || typeof snapshot !== 'object' || !Array.isArray(snapshot.elements)) return;
          const count = snapshot.elements.length;
          if (count > lastReportedCount && (count === 1 || count % 3 === 0)) {
            lastReportedCount = count;
            onEvent('agent_step', {
              step: workingMem.currentStep || 1,
              phase: 'tool_call',
              toolName: 'board_sketch_scene',
              label: `Drafting ${count} board elements for layout review…`,
              status: 'running',
            });
          }
        });
      }

      const assistantMsg = await stream.finalMessage();
      const flushed = redactor.flush();
      if (flushed) {
        stepText += flushed;
        onEvent('delta', { text: flushed });
      }
      return { assistantMsg, stepText };
    } catch (err) {
      // Never retry if client aborted or tokens were already streamed to client
      if (signal?.aborted || emittedInThisAttempt || hasEmittedAnyText) {
        throw classifyUpstreamError(err);
      }

      if (isRetryableError(err) && attempt < 2) {
        attempt += 1;
        const backoffMs = attempt * 600 + Math.floor(Math.random() * 250);
        logger.warn(`Retrying OpenRouter/Anthropic step (attempt ${attempt})`, {
          model: workingMem.activeModel,
          status: err?.status,
        });
        await sleep(backoffMs);
        continue;
      }

      if (
        cfg.agent.enableFallback &&
        !usedFallback &&
        cfg.fastModel &&
        cfg.fastModel !== workingMem.activeModel &&
        isRetryableError(err)
      ) {
        usedFallback = true;
        workingMem.activeModel = cfg.fastModel;
        logger.warn('Falling back to fast model after upstream error', {
          fallbackModel: cfg.fastModel,
          status: err?.status,
        });
        continue;
      }

      throw classifyUpstreamError(err);
    }
  }
};

const runBoardAgent = async ({
  board,
  user,
  canEdit,
  session,
  prompt,
  focusedText = null,
  scope,
  snapshot,
  boardHash,
  boardContext,
  injectionWarning = false,
  onEvent = () => {},
  signal,
}) => {
  const cfg = getAnthropicConfig();
  const anthropic = getAnthropicClient();
  if (!anthropic) {
    throw new ApiError(
      'Board AI Agent is not configured (OPENROUTER_API_KEY missing)',
      503,
      'AI_005'
    );
  }

  const workingMem = createWorkingMemory({
    boardId: board.boardId,
    userId: user.id,
    activeModel: cfg.model,
  });

  const built = await contextManager.buildInitialContext({
    board,
    user,
    session,
    prompt,
    focusedText,
    scope,
    snapshot,
    boardHash,
    boardContext,
    injectionWarning,
    historyWindow: cfg.historyWindow,
    maxInputTokens: cfg.agent.maxInputTokens,
  });

  const loopMessages = [...built.messages];
  const activeTools = getAnthropicToolSchemas({ canEdit });
  const usage = {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadInputTokens: 0,
    cacheCreationInputTokens: 0,
  };

  let step = 0;
  let finalText = '';

  while (step < cfg.agent.maxSteps) {
    step += 1;
    workingMem.currentStep = step;
    const withinTokens = assertWithinBudgets(workingMem, cfg.agent, signal);
    const isLastStep = step === cfg.agent.maxSteps;
    const forceNoTools =
      !withinTokens ||
      (!workingMem.forceNextToolName && isLastStep && workingMem.toolCallsUsed > 0);

    onEvent('agent_step', {
      step,
      maxSteps: cfg.agent.maxSteps,
      phase: forceNoTools ? 'synthesizing' : 'thinking',
      label: forceNoTools ? 'Synthesizing final explanation' : step === 1 ? 'Analyzing board' : `Reasoning (step ${step}/${cfg.agent.maxSteps})`,
      status: 'running',
    });

    const requestParams = {
      max_tokens: cfg.maxTokens,
      temperature: 0.2,
      system: built.systemBlocks,
      messages: loopMessages,
    };

    if (!forceNoTools && activeTools.length > 0) {
      requestParams.tools = activeTools;
      if (workingMem.forceNextToolName) {
        requestParams.tool_choice = { type: 'tool', name: workingMem.forceNextToolName };
        workingMem.forceNextToolName = null;
      } else {
        requestParams.tool_choice = { type: 'auto' };
      }
    } else if (activeTools.length > 0) {
      requestParams.tools = activeTools;
      requestParams.tool_choice = { type: 'none' };
    }

    const { assistantMsg, stepText } = await invokeModelStreamWithRetry({
      anthropic,
      params: requestParams,
      cfg,
      workingMem,
      canEdit,
      hasEmittedAnyText: finalText.length > 0,
      onEvent,
      signal,
    });

    accumulateUsage(usage, assistantMsg.usage);
    workingMem.tokensUsed +=
      (assistantMsg.usage?.input_tokens || 0) + (assistantMsg.usage?.output_tokens || 0);
    finalText += stepText;

    // 1. Clean end_turn exit — with Board-Sketch / Visual-First Guarantee!
    if (assistantMsg.stop_reason === 'end_turn') {
      const hasAnyVisual = workingMem.boardOpsCount > 0 || workingMem.visualDiagrams.length > 0;
      if (
        !hasAnyVisual &&
        !workingMem.visualNudged &&
        step < cfg.agent.maxSteps &&
        workingMem.toolCallsUsed < cfg.agent.maxToolCalls &&
        assertWithinBudgets(workingMem, cfg.agent, signal)
      ) {
        workingMem.visualNudged = true;
        const targetTool = canEdit ? 'board_sketch_scene' : 'render_visual_diagram';
        loopMessages.push({
          role: 'assistant',
          content: assistantMsg.content?.length
            ? assistantMsg.content
            : [{ type: 'text', text: stepText || 'Sketching visually now.' }],
        });
        loopMessages.push({
          role: 'user',
          content: canEdit
            ? 'Now call board_sketch_scene immediately to sketch this visually on the whiteboard using real boxes (rect/circle), arrows, pen/highlighter accents, text labels, and pastel sticky notes.'
            : 'Now call render_visual_diagram with a crisp Mermaid or compact SVG visual diagram.',
        });

        workingMem.forceNextToolName = targetTool;
        continue;
      }

      onEvent('agent_step', {
        step,
        maxSteps: cfg.agent.maxSteps,
        phase: 'completed',
        label: 'Board sketch ready',
        status: 'completed',
      });
      break;
    }

    // 2. Output token cap reached — recover cleanly if truncated mid-sketch!
    if (assistantMsg.stop_reason === 'max_tokens') {
      workingMem.truncated = true;
      const hasAnyVisual = workingMem.boardOpsCount > 0 || workingMem.visualDiagrams.length > 0;
      if (
        !hasAnyVisual &&
        !workingMem.visualNudged &&
        step < cfg.agent.maxSteps &&
        workingMem.toolCallsUsed < cfg.agent.maxToolCalls &&
        assertWithinBudgets(workingMem, cfg.agent, signal)
      ) {
        workingMem.visualNudged = true;
        const targetTool = canEdit ? 'board_sketch_scene' : 'render_visual_diagram';
        loopMessages.push({
          role: 'assistant',
          content: [{ type: 'text', text: stepText || 'Sketching a compact visual diagram.' }],
        });
        loopMessages.push({
          role: 'user',
          content: canEdit
            ? 'Your previous sketch was too large and hit the token limit. Immediately call board_sketch_scene with 8–12 clean, well-spaced shapes, arrows, labels, and 1–2 sticky notes.'
            : 'Your previous diagram hit the token limit. Immediately call render_visual_diagram with a compact Mermaid flowchart.',
        });
        workingMem.forceNextToolName = targetTool;
        continue;
      }
      break;
    }

    // 3. Tool-use turn
    if (assistantMsg.stop_reason === 'tool_use') {
      const toolUseBlocks = (assistantMsg.content || []).filter((b) => b.type === 'tool_use');
      if (toolUseBlocks.length === 0) break;

      // Compact large sketch/SVG inputs when appending assistant turn to loopMessages to save tokens on next steps
      const compactedContent = (assistantMsg.content || []).map((block) => {
        if (
          block.type === 'tool_use' &&
          block.name === 'render_visual_diagram' &&
          block.input &&
          typeof block.input.svg === 'string' &&
          block.input.svg.length > 600
        ) {
          return { ...block, input: { ...block.input, svg: '[SVG diagram rendered]' } };
        }
        return block;
      });
      loopMessages.push({ role: 'assistant', content: compactedContent });

      const toolResultBlocks = await executeToolsWithGuardrails({
        toolUseBlocks,
        step,
        workingMem,
        serverContext: {
          board,
          user,
          canEdit,
          session,
          signal,
          selectedIds: boardContext?.selectedIds || [],
        },
        agentCfg: cfg.agent,
        onEvent,
      });

      // Append single user turn with all tool_result blocks
      loopMessages.push({ role: 'user', content: toolResultBlocks });

      // Forced final synthesis pass if tools ran on the last allowed step
      if (isLastStep) {
        onEvent('agent_step', {
          step,
          maxSteps: cfg.agent.maxSteps,
          phase: 'synthesizing',
          label: 'Synthesizing final takeaway',
          status: 'running',
        });

        const synthParams = {
          max_tokens: 600,
          temperature: 0.2,
          system: built.systemBlocks,
          tools: activeTools,
          tool_choice: { type: 'none' },
          messages: loopMessages,
        };

        const { assistantMsg: synthMsg, stepText: synthText } = await invokeModelStreamWithRetry({
          anthropic,
          params: synthParams,
          cfg,
          workingMem,
          canEdit,
          hasEmittedAnyText: finalText.length > 0,
          onEvent,
          signal,
        });
        accumulateUsage(usage, synthMsg.usage);
        finalText += synthText;
        workingMem.guardNotices.push('GUARD_009');
        onEvent('agent_step', {
          step,
          maxSteps: cfg.agent.maxSteps,
          phase: 'completed',
          label: 'Visual explanation ready',
          status: 'completed',
        });
        break;
      }

      continue;
    }

    // 4. Any other stop_reason (refusal / pause_turn / stop_sequence)
    break;
  }

  // If user can edit and the agent rendered an SVG/cards visual without streaming a native board diagram,
  // automatically stream the visual picture onto the board too so the canvas ALWAYS gets live visual output!
  if (canEdit && !workingMem.didStreamBoardDiagram) {
    if (workingMem.lastSvgDiagram?.svg) {
      onEvent('board_stream_svg', {
        id: workingMem.lastSvgDiagram.id,
        title: workingMem.lastSvgDiagram.title,
        caption: workingMem.lastSvgDiagram.caption || '',
        svg: workingMem.lastSvgDiagram.svg,
      });
    } else {
      const cardDiag = workingMem.visualDiagrams.find(
        (d) => d.format === 'visual_cards' && Array.isArray(d.cards) && d.cards.length > 0
      );
      if (cardDiag) {
        const sid = `bstream_${Date.now()}`;
        onEvent('board_stream_start', { streamId: sid, title: cardDiag.title });
        cardDiag.cards.forEach((card, idx) => {
          const col = idx % 3;
          const row = Math.floor(idx / 3);
          const node = {
            id: `card_${idx}`,
            shape: 'rect',
            label: `${card.badge ? `${card.badge}. ` : ''}${card.label}`,
            x: 30 + col * 240,
            y: 40 + row * 140,
            width: 190,
            height: 76,
            color: card.color || '#2563eb',
            bgColor: '#e0f2fe',
          };
          onEvent('board_stream_node', { streamId: sid, node });
          if (idx > 0) {
            onEvent('board_stream_arrow', {
              streamId: sid,
              arrow: { from: `card_${idx - 1}`, to: `card_${idx}`, label: '', color: '#6366f1' },
            });
          }
        });
        onEvent('board_stream_done', { streamId: sid, title: cardDiag.title });
      }
    }
  }

  return {
    provider: cfg.provider,
    model: workingMem.activeModel,
    answer: finalText.trim(),
    stepsUsed: step,
    toolUsage: workingMem.toolUsageLedger,
    toolRunRecords: workingMem.toolRunRecords,
    visualDiagrams: workingMem.visualDiagrams,
    boardDiagram: workingMem.pendingBoardDiagram,
    suggestedNote: workingMem.pendingSuggestion,
    highlightedIds: Array.from(new Set(workingMem.highlightedIds)),
    guardNotices: workingMem.guardNotices,
    truncated: workingMem.truncated,
    hadSnapshot: built.attachImage,
    boardUnchanged: built.boardUnchanged,
    usage,
    latencyMs: Date.now() - workingMem.startedAt,
  };
};

module.exports = {
  runBoardAgent,
  classifyUpstreamError,
};
