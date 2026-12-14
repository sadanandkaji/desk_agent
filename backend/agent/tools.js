const memoryService = require('./memory.service');
const { reviewAndFixBoardSketch } = require('./layoutReviewer');
const {
  evaluateSafeMath,
  stripControlChars,
  escapeXmlBoundaries,
  redactSecrets,
  sanitizeSvgMarkup,
  sanitizeMermaidCode,
} = require('./guardrails');

const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
const safeHex = (c, fallback = '#2563eb') =>
  HEX_COLOR_RE.test(String(c || '').trim()) ? String(c).trim() : fallback;

const clampCoord = (v, min = -2000, max = 4000) =>
  Math.round(Math.min(max, Math.max(min, Number(v) || 0)));

const clampSize = (v, fallback = 3) => Math.round(Math.min(16, Math.max(2, Number(v) || fallback)));

const createAiElementId = (suffix = '') =>
  `el_ai_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}${suffix ? `_${suffix}` : ''}`;

// Converts a raw AI board element spec into 1..2 validated native Desk WhiteboardCanvas elements
const normalizeBoardElement = (raw, origin = { x: 0, y: 0 }, idPrefix = '') => {
  if (!raw || typeof raw !== 'object') return [];
  const type = String(raw.type || '').trim().toLowerCase();
  const ox = Number(origin?.x) || 0;
  const oy = Number(origin?.y) || 0;
  const baseId = raw.id
    ? `el_ai_${stripControlChars(raw.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 28)}_${idPrefix || Date.now().toString(36).slice(-4)}`
    : createAiElementId();

  if (type === 'pen' || type === 'highlighter') {
    const rawPts = Array.isArray(raw.points) ? raw.points : [];
    const points = rawPts
      .slice(0, 120)
      .filter((p) => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)))
      .map((p) => ({
        x: clampCoord(ox + Number(p.x)),
        y: clampCoord(oy + Number(p.y)),
      }));
    if (points.length === 0) return [];
    return [
      {
        id: baseId,
        type,
        points,
        color: safeHex(raw.color, type === 'highlighter' ? '#facc15' : '#2563eb'),
        size: clampSize(raw.size, type === 'highlighter' ? 5 : 3),
        aiGenerated: true,
      },
    ];
  }

  if (type === 'text') {
    const text = redactSecrets(stripControlChars(raw.text || raw.label || '')).trim().slice(0, 320);
    if (!text) return [];
    return [
      {
        id: baseId,
        type: 'text',
        x: clampCoord(ox + (Number(raw.x) ?? Number(raw.x1) ?? 0)),
        y: clampCoord(oy + (Number(raw.y) ?? Number(raw.y1) ?? 0)),
        text,
        color: safeHex(raw.color, '#0f172a'),
        size: clampSize(raw.size, 4),
        aiGenerated: true,
      },
    ];
  }

  if (type === 'sticky') {
    const text = redactSecrets(stripControlChars(raw.text || raw.label || '')).trim().slice(0, 320);
    if (!text) return [];
    return [
      {
        id: baseId,
        type: 'sticky',
        x: clampCoord(ox + (Number(raw.x) ?? Number(raw.x1) ?? 0)),
        y: clampCoord(oy + (Number(raw.y) ?? Number(raw.y1) ?? 0)),
        text,
        color: '#0f172a',
        bgColor: safeHex(raw.bgColor, '#fef08a'),
        size: 4,
        aiGenerated: true,
      },
    ];
  }

  if (['rect', 'circle', 'triangle', 'line', 'arrow'].includes(type)) {
    const x1 = clampCoord(ox + (Number(raw.x1) ?? Number(raw.x) ?? 0));
    const y1 = clampCoord(oy + (Number(raw.y1) ?? Number(raw.y) ?? 0));
    const defaultW = type === 'line' || type === 'arrow' ? 140 : 210;
    const defaultH = type === 'line' || type === 'arrow' ? 0 : 84;
    const x2 = clampCoord(
      raw.x2 !== undefined ? ox + Number(raw.x2) : x1 + (Number(raw.width) || defaultW)
    );
    const y2 = clampCoord(
      raw.y2 !== undefined ? oy + Number(raw.y2) : y1 + (Number(raw.height) || defaultH)
    );
    const label = redactSecrets(stripControlChars(raw.label || raw.text || '')).trim().slice(0, 180);

    // Unified single element: shape + content (label) are ONE object so they NEVER separate or misalign!
    return [
      {
        id: baseId,
        type,
        x1,
        y1,
        x2,
        y2,
        color: safeHex(raw.color, type === 'arrow' ? '#6366f1' : '#2563eb'),
        ...(raw.bgColor ? { bgColor: safeHex(raw.bgColor, '#ffffff') } : {}),
        size: clampSize(raw.size, 3),
        ...(label ? { label } : {}),
        aiGenerated: true,
      },
    ];
  }

  return [];
};

const translateBoardElement = (el, dx, dy) => {
  if (el.type === 'pen' || el.type === 'highlighter') {
    return {
      ...el,
      points: (el.points || []).map((p) => ({ x: Math.round(p.x + dx), y: Math.round(p.y + dy) })),
    };
  }
  if (el.type === 'text' || el.type === 'sticky' || el.type === 'diagram_svg') {
    return { ...el, x: Math.round((el.x || 0) + dx), y: Math.round((el.y || 0) + dy) };
  }
  return {
    ...el,
    x1: Math.round((el.x1 || 0) + dx),
    y1: Math.round((el.y1 || 0) + dy),
    x2: Math.round((el.x2 || 0) + dx),
    y2: Math.round((el.y2 || 0) + dy),
  };
};

const TOOL_REGISTRY = {
  // ===========================================================================
  // 1. NATIVE WHITEBOARD SKETCHING & FULL MANIPULATION TOOLS
  // ===========================================================================

  board_sketch_scene: {
    capability: 'BOARD_WRITE',
    parallelSafe: false,
    requiresEdit: true,
    maxCallsPerRun: 2,
    runningLabel: 'Sketching live on board',
    doneLabel: 'Sketched visual scene on board',
    schema: {
      name: 'board_sketch_scene',
      description:
        'Sketch a complete visual diagram directly onto the Desk whiteboard using its REAL native tools: rect (boxes), circle (ellipses/nodes/neurons/atoms), triangle (pyramids/forces), arrow (directional flow), line (axes/dividers/edges), pen (freehand curves/waves/graphs/icons/sketches), highlighter (semi-transparent emphasis), text (titles/formulas/labels), and sticky (colorful pastel sticker notes: #fef08a yellow, #e0f2fe blue, #dcfce7 mint, #fce7f3 pink, #ede9fe lavender). Use clean local coordinates x: 0..860, y: 0..520 with generous spacing so nothing overlaps. Every element streams live onto the user board!',
      input_schema: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'elements'],
        properties: {
          title: { type: 'string', minLength: 2, maxLength: 90 },
          elements: {
            type: 'array',
            minItems: 1,
            maxItems: 36,
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['type'],
              properties: {
                id: { type: 'string', maxLength: 32 },
                type: {
                  type: 'string',
                  enum: ['rect', 'circle', 'triangle', 'line', 'arrow', 'pen', 'highlighter', 'text', 'sticky'],
                },
                x: { type: 'number', minimum: -200, maximum: 1200 },
                y: { type: 'number', minimum: -200, maximum: 900 },
                x1: { type: 'number', minimum: -200, maximum: 1200 },
                y1: { type: 'number', minimum: -200, maximum: 900 },
                x2: { type: 'number', minimum: -200, maximum: 1200 },
                y2: { type: 'number', minimum: -200, maximum: 900 },
                width: { type: 'number', minimum: 20, maximum: 600 },
                height: { type: 'number', minimum: 20, maximum: 400 },
                points: {
                  type: 'array',
                  maxItems: 80,
                  items: {
                    type: 'object',
                    additionalProperties: false,
                    required: ['x', 'y'],
                    properties: {
                      x: { type: 'number', minimum: -200, maximum: 1200 },
                      y: { type: 'number', minimum: -200, maximum: 900 },
                    },
                  },
                },
                text: { type: 'string', maxLength: 320 },
                label: { type: 'string', maxLength: 140 },
                color: { type: 'string', maxLength: 16 },
                bgColor: { type: 'string', maxLength: 16 },
                size: { type: 'number', minimum: 2, maximum: 16 },
              },
            },
          },
        },
      },
    },
    execute: async (input, { board, workingMem, onEvent, signal }) => {
      const title = redactSecrets(stripControlChars(input.title || 'Visual Sketch')).slice(0, 90);
      const sketchId = `sketch_${Date.now().toString(36)}`;

      const rawElements = [];
      const rawList = Array.isArray(input.elements) ? input.elements.slice(0, 36) : [];
      for (let idx = 0; idx < rawList.length; idx += 1) {
        const created = normalizeBoardElement(rawList[idx], { x: 0, y: 0 }, `${sketchId}_${idx}`);
        rawElements.push(...created);
      }

      // Invoke the Layout Reviewer Agent BEFORE streaming onto the board to guarantee ZERO overlaps!
      onEvent('agent_step', {
        step: workingMem.currentStep || 1,
        phase: 'review',
        toolName: 'layout_reviewer',
        label: 'Reviewer Agent checking & fixing overlaps…',
        status: 'running',
      });

      const review = await reviewAndFixBoardSketch({
        elements: rawElements,
        title,
        signal,
      });

      const reviewedElements = review.elements;
      const reviewSummary =
        review.fixes.length > 0
          ? `Reviewer Agent: ${review.fixes.join(', ')} (score ${review.beforeAudit.score} → ${review.afterAudit.score})`
          : `Reviewer Agent verified zero overlaps (score ${review.afterAudit.score}/100)`;

      workingMem.toolUsageLedger.push({
        step: workingMem.currentStep || 1,
        toolName: 'layout_reviewer',
        status: 'ALLOWED',
        durationMs: review.durationMs,
        summary: reviewSummary,
      });
      workingMem.toolRunRecords.push({
        stepIndex: workingMem.currentStep || 1,
        toolName: 'layout_reviewer',
        status: 'ALLOWED',
        guardCode: null,
        argsMeta: {
          beforeScore: review.beforeAudit.score,
          afterScore: review.afterAudit.score,
          fixes: review.fixes,
        },
        durationMs: review.durationMs,
      });

      onEvent('agent_step', {
        step: workingMem.currentStep || 1,
        phase: 'tool_result',
        toolName: 'layout_reviewer',
        label: reviewSummary,
        status: 'completed',
        durationMs: review.durationMs,
      });

      // Stream the reviewed, collision-free elements live onto the board!
      onEvent('board_op', { op: 'sketch_start', sketchId, title });
      for (const el of reviewedElements) {
        onEvent('board_op', { op: 'add', sketchId, element: el, localCoords: true });
      }
      onEvent('board_op', { op: 'sketch_done', sketchId, title, addedCount: reviewedElements.length });

      // Update working board state so subsequent loop steps see the reviewed coordinates
      if (!Array.isArray(board.elements)) board.elements = [];
      board.elements = [...board.elements, ...reviewedElements];
      workingMem.boardOpsCount += reviewedElements.length;
      workingMem.didStreamBoardDiagram = true;

      return {
        data: {
          sketched: true,
          title,
          elementCount: reviewedElements.length,
          elementIds: reviewedElements.map((e) => e.id),
          layoutReview: {
            beforeScore: review.beforeAudit.score,
            afterScore: review.afterAudit.score,
            remainingOverlaps: review.afterAudit.shapeOverlaps,
            fixes: review.fixes,
          },
        },
        summary: `Sketched "${title}" (${reviewedElements.length} elements, reviewed ${review.afterAudit.score}/100)`,
      };
    },
  },

  review_board_layout: {
    capability: 'BOARD_WRITE',
    parallelSafe: false,
    requiresEdit: true,
    maxCallsPerRun: 2,
    runningLabel: 'Reviewer Agent organizing board layout',
    doneLabel: 'Board layout cleaned up',
    schema: {
      name: 'review_board_layout',
      description:
        'Run the Layout Reviewer Agent on the ENTIRE existing board to automatically fix overlapping boxes, overflowing text labels, and arrows piercing shapes.',
      input_schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          reason: { type: 'string', maxLength: 100 },
        },
      },
    },
    execute: async (_input, { board, workingMem, onEvent, signal }) => {
      const currentEls = Array.isArray(board?.elements) ? board.elements : [];
      if (currentEls.length === 0) {
        return { data: { reviewed: true, elementCount: 0 }, summary: 'Board is empty' };
      }

      const review = await reviewAndFixBoardSketch({
        elements: currentEls,
        title: board?.title || 'Board Layout Review',
        signal,
      });

      board.elements = review.elements;
      workingMem.boardOpsCount += review.elements.length;
      workingMem.didStreamBoardDiagram = true;

      onEvent('board_op', { op: 'replace_all', elements: review.elements });

      return {
        data: {
          reviewed: true,
          beforeScore: review.beforeAudit.score,
          afterScore: review.afterAudit.score,
          fixes: review.fixes,
        },
        summary:
          review.fixes.length > 0
            ? `Fixed board layout: ${review.fixes.join(', ')} (score ${review.beforeAudit.score} → ${review.afterAudit.score})`
            : `Board layout already clean (${review.afterAudit.score}/100)`,
      };
    },
  },

  board_move_elements: {
    capability: 'BOARD_WRITE',
    parallelSafe: false,
    requiresEdit: true,
    maxCallsPerRun: 3,
    runningLabel: 'Moving elements on board',
    doneLabel: 'Moved board elements',
    schema: {
      name: 'board_move_elements',
      description:
        'Move one or more existing elements on the whiteboard by (dx, dy) pixels to organize, declutter, or reposition shapes, notes, and text.',
      input_schema: {
        type: 'object',
        additionalProperties: false,
        required: ['elementIds', 'dx', 'dy'],
        properties: {
          elementIds: {
            type: 'array',
            items: { type: 'string', maxLength: 64 },
            minItems: 1,
            maxItems: 40,
          },
          dx: { type: 'number', minimum: -2000, maximum: 2000 },
          dy: { type: 'number', minimum: -2000, maximum: 2000 },
          reason: { type: 'string', maxLength: 100 },
        },
      },
    },
    execute: async (input, { board, workingMem, onEvent }) => {
      const elements = Array.isArray(board?.elements) ? board.elements : [];
      const existingMap = new Map(elements.map((e) => [e?.id, e]));
      const validIds = input.elementIds.filter((id) => existingMap.has(id)).slice(0, 40);
      const dx = Math.round(Math.min(2000, Math.max(-2000, Number(input.dx) || 0)));
      const dy = Math.round(Math.min(2000, Math.max(-2000, Number(input.dy) || 0)));

      if (validIds.length === 0) {
        return {
          isError: true,
          guardCode: 'GUARD_002',
          data: { error: 'None of the provided elementIds exist on this board' },
          summary: 'No matching board elements to move',
        };
      }

      const idSet = new Set(validIds);
      board.elements = elements.map((el) => (idSet.has(el?.id) ? translateBoardElement(el, dx, dy) : el));
      workingMem.boardOpsCount += validIds.length;
      workingMem.didStreamBoardDiagram = true;

      onEvent('board_op', { op: 'move', elementIds: validIds, dx, dy });

      return {
        data: { movedCount: validIds.length, elementIds: validIds, dx, dy },
        summary: `Moved ${validIds.length} element${validIds.length === 1 ? '' : 's'} by (${dx}, ${dy})`,
      };
    },
  },

  board_update_elements: {
    capability: 'BOARD_WRITE',
    parallelSafe: false,
    requiresEdit: true,
    maxCallsPerRun: 3,
    runningLabel: 'Updating board elements',
    doneLabel: 'Updated board elements',
    schema: {
      name: 'board_update_elements',
      description:
        'Update color, sticky note bgColor, stroke size, or text content of existing elements on the board by element ID.',
      input_schema: {
        type: 'object',
        additionalProperties: false,
        required: ['updates'],
        properties: {
          updates: {
            type: 'array',
            minItems: 1,
            maxItems: 20,
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['id'],
              properties: {
                id: { type: 'string', minLength: 1, maxLength: 64 },
                color: { type: 'string', maxLength: 16 },
                bgColor: { type: 'string', maxLength: 16 },
                size: { type: 'number', minimum: 2, maximum: 16 },
                text: { type: 'string', maxLength: 320 },
              },
            },
          },
        },
      },
    },
    execute: async (input, { board, workingMem, onEvent }) => {
      const elements = Array.isArray(board?.elements) ? board.elements : [];
      const existingIds = new Set(elements.map((e) => e?.id).filter(Boolean));
      const cleanUpdates = [];

      for (const upd of input.updates.slice(0, 20)) {
        if (!existingIds.has(upd.id)) continue;
        const patch = { id: upd.id };
        if (upd.color) patch.color = safeHex(upd.color, '#2563eb');
        if (upd.bgColor) patch.bgColor = safeHex(upd.bgColor, '#fef08a');
        if (upd.size !== undefined) patch.size = clampSize(upd.size, 4);
        if (upd.text !== undefined) {
          const cleanedText = redactSecrets(stripControlChars(upd.text)).trim().slice(0, 320);
          patch.text = cleanedText;
          patch.label = cleanedText;
        }
        cleanUpdates.push(patch);
      }

      if (cleanUpdates.length === 0) {
        return {
          isError: true,
          guardCode: 'GUARD_002',
          data: { error: 'No matching element IDs found to update' },
          summary: 'No matching board elements to update',
        };
      }

      const patchMap = new Map(cleanUpdates.map((u) => [u.id, u]));
      board.elements = elements.map((el) => {
        const p = patchMap.get(el?.id);
        return p ? { ...el, ...p } : el;
      });
      workingMem.boardOpsCount += cleanUpdates.length;
      workingMem.didStreamBoardDiagram = true;

      onEvent('board_op', { op: 'update', updates: cleanUpdates });

      return {
        data: { updatedCount: cleanUpdates.length, ids: cleanUpdates.map((u) => u.id) },
        summary: `Updated ${cleanUpdates.length} board element${cleanUpdates.length === 1 ? '' : 's'}`,
      };
    },
  },

  board_delete_elements: {
    capability: 'BOARD_WRITE',
    parallelSafe: false,
    requiresEdit: true,
    maxCallsPerRun: 2,
    runningLabel: 'Erasing elements from board',
    doneLabel: 'Erased board elements',
    schema: {
      name: 'board_delete_elements',
      description:
        'Erase specific elements from the board by ID (capped at 12 elements per call for safety). Only call when the user asks to erase/remove/replace items.',
      input_schema: {
        type: 'object',
        additionalProperties: false,
        required: ['elementIds'],
        properties: {
          elementIds: {
            type: 'array',
            items: { type: 'string', maxLength: 64 },
            minItems: 1,
            maxItems: 12,
          },
        },
      },
    },
    execute: async (input, { board, workingMem, onEvent }) => {
      const elements = Array.isArray(board?.elements) ? board.elements : [];
      const existingIds = new Set(elements.map((e) => e?.id).filter(Boolean));
      const validIds = input.elementIds.filter((id) => existingIds.has(id)).slice(0, 12);

      if (validIds.length === 0) {
        return {
          isError: true,
          guardCode: 'GUARD_002',
          data: { error: 'No matching element IDs found to erase' },
          summary: 'No matching elements to erase',
        };
      }

      const removeSet = new Set(validIds);
      board.elements = elements.filter((el) => !removeSet.has(el?.id));
      workingMem.boardOpsCount += validIds.length;
      workingMem.didStreamBoardDiagram = true;

      onEvent('board_op', { op: 'delete', elementIds: validIds });

      return {
        data: { deletedCount: validIds.length, elementIds: validIds },
        summary: `Erased ${validIds.length} board element${validIds.length === 1 ? '' : 's'}`,
      };
    },
  },

  // ===========================================================================
  // 2. INSPECTION, MATH SANDBOX, MEMORY, HIGHLIGHT & PANEL VISUAL TOOLS
  // ===========================================================================

  inspect_board_elements: {
    capability: 'READ_ONLY',
    parallelSafe: true,
    requiresEdit: false,
    maxCallsPerRun: 2,
    runningLabel: 'Inspecting board elements',
    doneLabel: 'Board elements inspected',
    schema: {
      name: 'inspect_board_elements',
      description:
        'Inspect exact text, sticky notes, shapes, arrows, and coordinates (with element IDs) currently on the whiteboard. Use before moving, updating, erasing, or connecting to existing elements.',
      input_schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          types: {
            type: 'array',
            items: {
              type: 'string',
              enum: ['text', 'sticky', 'rect', 'circle', 'triangle', 'line', 'arrow', 'pen', 'highlighter', 'diagram_svg'],
            },
            maxItems: 10,
          },
          selectedOnly: { type: 'boolean' },
          query: { type: 'string', maxLength: 120 },
        },
      },
    },
    execute: async (input, { board, selectedIds }) => {
      const elements = Array.isArray(board?.elements) ? board.elements : [];
      const typeFilter = Array.isArray(input.types) && input.types.length > 0 ? new Set(input.types) : null;
      const selSet = new Set(Array.isArray(selectedIds) ? selectedIds : []);
      const q = input.query ? String(input.query).toLowerCase().trim() : '';

      const filtered = elements.filter((el) => {
        if (!el || !el.id) return false;
        if (input.selectedOnly && selSet.size > 0 && !selSet.has(el.id)) return false;
        if (typeFilter && !typeFilter.has(el.type)) return false;
        if (q) {
          const text = String(el.text || el.title || '').toLowerCase();
          if (!text.includes(q)) return false;
        }
        return true;
      });

      const items = filtered.slice(0, 60).map((el) => {
        const base = { id: el.id, type: el.type, color: el.color || null };
        if (el.type === 'text' || el.type === 'sticky') {
          base.text = String(el.text || '').slice(0, 400);
          base.x = Math.round(el.x || 0);
          base.y = Math.round(el.y || 0);
        } else if (el.type === 'diagram_svg') {
          base.title = String(el.title || '').slice(0, 120);
          base.x = Math.round(el.x || 0);
          base.y = Math.round(el.y || 0);
          base.width = Math.round(el.width || 520);
          base.height = Math.round(el.height || 292);
        } else if (el.type === 'pen' || el.type === 'highlighter') {
          const pts = Array.isArray(el.points) ? el.points : [];
          base.pointCount = pts.length;
          if (pts.length > 0) {
            base.start = { x: Math.round(pts[0].x || 0), y: Math.round(pts[0].y || 0) };
            base.end = { x: Math.round(pts[pts.length - 1].x || 0), y: Math.round(pts[pts.length - 1].y || 0) };
          }
        } else {
          base.x1 = Math.round(el.x1 || 0);
          base.y1 = Math.round(el.y1 || 0);
          base.x2 = Math.round(el.x2 || 0);
          base.y2 = Math.round(el.y2 || 0);
          if (el.label) base.label = String(el.label).slice(0, 180);
        }
        return base;
      });

      return {
        data: { totalMatched: filtered.length, returned: items.length, elements: items },
        summary: `Inspected ${items.length} of ${elements.length} board elements`,
      };
    },
  },

  evaluate_math_expression: {
    capability: 'READ_ONLY',
    parallelSafe: true,
    requiresEdit: false,
    maxCallsPerRun: 3,
    runningLabel: 'Verifying math expression',
    doneLabel: 'Math verified',
    schema: {
      name: 'evaluate_math_expression',
      description:
        'Deterministically compute or verify a mathematical expression or compare LHS vs RHS using a sandboxed evaluator before claiming any math result is right or wrong.',
      input_schema: {
        type: 'object',
        additionalProperties: false,
        required: ['expression'],
        properties: {
          expression: { type: 'string', minLength: 1, maxLength: 256 },
          variables: {
            type: 'object',
            additionalProperties: { type: 'number' },
          },
          compareWith: { type: 'string', maxLength: 256 },
        },
      },
    },
    execute: async (input) => {
      const result = evaluateSafeMath({
        expression: input.expression,
        variables: input.variables || {},
        compareWith: input.compareWith ?? null,
      });

      if (!result.ok) {
        return {
          isError: true,
          guardCode: result.guardCode || 'GUARD_007',
          data: { error: result.error },
          summary: `Math guardrail rejected expression: ${result.error}`,
        };
      }

      const summary =
        result.compareWith !== undefined
          ? `${result.expression} = ${result.value} ${result.equal ? '==' : '!='} ${result.compareValue}`
          : `${result.expression} = ${result.value}`;

      return { data: result, summary };
    },
  },

  recall_board_memory: {
    capability: 'READ_ONLY',
    parallelSafe: true,
    requiresEdit: false,
    maxCallsPerRun: 2,
    runningLabel: 'Checking board memory',
    doneLabel: 'Board memory checked',
    schema: {
      name: 'recall_board_memory',
      description:
        'Retrieve previously saved variable definitions, formulas, diagram concepts, or user learning preferences from board and user memory.',
      input_schema: {
        type: 'object',
        additionalProperties: false,
        required: ['query'],
        properties: {
          query: { type: 'string', minLength: 1, maxLength: 160 },
          scope: { type: 'string', enum: ['all', 'board', 'user'] },
        },
      },
    },
    execute: async (input, { board, user }) => {
      const res = await memoryService.retrieveRelevantMemories({
        whiteboardId: board.id,
        userId: user.id,
        query: input.query,
        scope: input.scope || 'all',
        boardLimit: 8,
        userLimit: 4,
      });
      const total = res.boardMemories.length + res.userMemories.length;
      return {
        data: res,
        summary: `Recalled ${total} memory item${total === 1 ? '' : 's'}`,
      };
    },
  },

  save_board_memory: {
    capability: 'MEMORY_WRITE',
    parallelSafe: false,
    requiresEdit: false,
    maxCallsPerRun: 2,
    runningLabel: 'Saving lesson memory',
    doneLabel: 'Lesson memory saved',
    schema: {
      name: 'save_board_memory',
      description:
        'Save a concise, verified lesson fact, symbol definition, or user learning preference so future turns remember it. Never save secrets or personal data.',
      input_schema: {
        type: 'object',
        additionalProperties: false,
        required: ['scope', 'category', 'key', 'content'],
        properties: {
          scope: { type: 'string', enum: ['BOARD', 'USER'] },
          category: { type: 'string', enum: ['formula', 'variable', 'diagram', 'concept', 'preference'] },
          key: { type: 'string', minLength: 2, maxLength: 80 },
          content: { type: 'string', minLength: 3, maxLength: 280 },
          tags: {
            type: 'array',
            items: { type: 'string', maxLength: 32 },
            maxItems: 6,
          },
          importance: { type: 'integer', minimum: 1, maximum: 10 },
        },
      },
    },
    execute: async (input, { board, user }) => {
      const saved = await memoryService.upsertMemory({
        whiteboardId: board.id,
        userId: user.id,
        scope: input.scope,
        category: input.category,
        key: input.key,
        content: input.content,
        tags: input.tags || [],
        importance: input.importance || 6,
      });
      return {
        data: { saved: true, memoryId: saved.memoryId, key: saved.key, scope: saved.scope },
        summary: `Saved ${saved.scope.toLowerCase()} memory (${saved.key})`,
      };
    },
  },

  highlight_board_elements: {
    capability: 'UI_HINT',
    parallelSafe: true,
    requiresEdit: false,
    maxCallsPerRun: 2,
    runningLabel: 'Pointing on board',
    doneLabel: 'Highlighted board elements',
    schema: {
      name: 'highlight_board_elements',
      description:
        'Temporarily pulse/glow specific existing elements on the canvas while explaining them.',
      input_schema: {
        type: 'object',
        additionalProperties: false,
        required: ['elementIds'],
        properties: {
          elementIds: {
            type: 'array',
            items: { type: 'string', maxLength: 64 },
            minItems: 1,
            maxItems: 25,
          },
          label: { type: 'string', maxLength: 80 },
        },
      },
    },
    execute: async (input, { board, workingMem, onEvent }) => {
      const existingIds = new Set(
        (Array.isArray(board?.elements) ? board.elements : []).map((el) => el?.id).filter(Boolean)
      );
      const validIds = input.elementIds.filter((id) => existingIds.has(id)).slice(0, 25);
      const label = escapeXmlBoundaries(stripControlChars(input.label || '')).slice(0, 80);

      if (validIds.length > 0) {
        workingMem.highlightedIds.push(...validIds);
        onEvent('highlight_elements', { elementIds: validIds, label });
      }

      return {
        data: { highlightedCount: validIds.length, elementIds: validIds },
        summary: `Highlighted ${validIds.length} board element${validIds.length === 1 ? '' : 's'}`,
      };
    },
  },

  render_visual_diagram: {
    capability: 'VISUAL_RENDER',
    parallelSafe: false,
    requiresEdit: false,
    maxCallsPerRun: 2,
    runningLabel: 'Rendering panel visual',
    doneLabel: 'Panel visual ready',
    schema: {
      name: 'render_visual_diagram',
      description:
        'Render an additional graphical SVG, Mermaid flowchart, or interactive Visual Cards diagram inside the AI panel (required in read-only mode when board_sketch_scene is unavailable, or optional alongside a live board sketch). Keep SVGs compact (<= 24 shapes).',
      input_schema: {
        type: 'object',
        additionalProperties: false,
        required: ['format', 'title'],
        properties: {
          format: { type: 'string', enum: ['svg', 'mermaid', 'visual_cards'] },
          title: { type: 'string', minLength: 2, maxLength: 100 },
          caption: { type: 'string', maxLength: 200 },
          svg: { type: 'string', maxLength: 24000 },
          mermaid: { type: 'string', maxLength: 6000 },
          cards: {
            type: 'array',
            maxItems: 8,
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['label'],
              properties: {
                badge: { type: 'string', maxLength: 24 },
                label: { type: 'string', minLength: 1, maxLength: 80 },
                sublabel: { type: 'string', maxLength: 120 },
                color: { type: 'string', maxLength: 16 },
              },
            },
          },
        },
      },
    },
    execute: async (input, { workingMem, onEvent }) => {
      const format = input.format;
      const title = redactSecrets(stripControlChars(input.title)).slice(0, 100);
      const caption = input.caption ? redactSecrets(stripControlChars(input.caption)).slice(0, 200) : '';
      const diagram = {
        id: `vis_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        format,
        title,
        caption,
      };

      if (format === 'svg') {
        const verdict = sanitizeSvgMarkup(input.svg || '');
        if (!verdict.ok) {
          return {
            isError: true,
            guardCode: verdict.guardCode,
            data: { error: verdict.reason },
            summary: `SVG guardrail rejected diagram: ${verdict.reason}`,
          };
        }
        diagram.svg = verdict.svg;
        workingMem.lastSvgDiagram = diagram;
      } else if (format === 'mermaid') {
        const verdict = sanitizeMermaidCode(input.mermaid || '');
        if (!verdict.ok) {
          return {
            isError: true,
            guardCode: verdict.guardCode,
            data: { error: verdict.reason },
            summary: `Mermaid guardrail rejected diagram: ${verdict.reason}`,
          };
        }
        diagram.mermaid = verdict.code;
      } else if (format === 'visual_cards') {
        const cards = Array.isArray(input.cards) ? input.cards : [];
        if (cards.length === 0) {
          return {
            isError: true,
            guardCode: 'GUARD_002',
            data: { error: 'visual_cards format requires at least 1 card' },
            summary: 'Empty visual cards payload rejected',
          };
        }
        diagram.cards = cards.slice(0, 8).map((c, i) => ({
          badge: stripControlChars(c.badge || `${i + 1}`).slice(0, 24),
          label: redactSecrets(stripControlChars(c.label)).slice(0, 80),
          sublabel: c.sublabel ? redactSecrets(stripControlChars(c.sublabel)).slice(0, 120) : '',
          color: safeHex(c.color, '#2563eb'),
        }));
      }

      workingMem.visualDiagrams.push(diagram);
      onEvent('visual_diagram', diagram);

      return {
        data: { rendered: true, id: diagram.id, format, title },
        summary: `Rendered ${format.toUpperCase()} panel visual: ${title}`,
      };
    },
  },

  suggest_board_note: {
    capability: 'CLIENT_PROPOSAL',
    parallelSafe: false,
    requiresEdit: true,
    maxCallsPerRun: 1,
    runningLabel: 'Preparing quick note',
    doneLabel: 'Quick note ready',
    schema: {
      name: 'suggest_board_note',
      description: 'Propose an optional sticky note card in the AI panel.',
      input_schema: {
        type: 'object',
        additionalProperties: false,
        required: ['type', 'title', 'content'],
        properties: {
          type: { type: 'string', enum: ['sticky', 'text'] },
          title: { type: 'string', minLength: 2, maxLength: 80 },
          content: { type: 'string', minLength: 4, maxLength: 320 },
          anchorElementIds: {
            type: 'array',
            items: { type: 'string', maxLength: 64 },
            maxItems: 10,
          },
        },
      },
    },
    execute: async (input, { board, workingMem, onEvent }) => {
      const existingIds = new Set(
        (Array.isArray(board?.elements) ? board.elements : []).map((el) => el?.id).filter(Boolean)
      );
      const suggestion = {
        type: input.type === 'text' ? 'text' : 'sticky',
        title: redactSecrets(stripControlChars(input.title)).slice(0, 80),
        content: redactSecrets(stripControlChars(input.content)).slice(0, 320),
        anchorElementIds: Array.isArray(input.anchorElementIds)
          ? input.anchorElementIds.filter((id) => existingIds.has(id)).slice(0, 10)
          : [],
      };
      workingMem.pendingSuggestion = suggestion;
      onEvent('tool_suggestion', suggestion);

      return {
        data: { proposed: true, type: suggestion.type, title: suggestion.title },
        summary: `Proposed ${suggestion.type} note: ${suggestion.title}`,
      };
    },
  },
};

const getAnthropicToolSchemas = ({ canEdit = true } = {}) => {
  const schemas = Object.values(TOOL_REGISTRY)
    .filter((entry) => !entry.requiresEdit || canEdit)
    .map((entry) => ({ ...entry.schema }));

  if (schemas.length > 0) {
    schemas[schemas.length - 1] = {
      ...schemas[schemas.length - 1],
      cache_control: { type: 'ephemeral' },
    };
  }
  return schemas;
};

module.exports = {
  TOOL_REGISTRY,
  normalizeBoardElement,
  translateBoardElement,
  getAnthropicToolSchemas,
};
