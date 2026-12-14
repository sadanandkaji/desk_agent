const { getAnthropicClient, getAnthropicConfig } = require('../config/anthropic');
const logger = require('../utils/logger');

const MIN_GAP = 64;
const STICKY_WIDTH = 240;

// Conservative server-side text metrics (slightly wider than browser Inter font so text ALWAYS fits inside boxes!)
const wrapLinesEstimate = (text, maxWidthPx, fontSize) => {
  const avgCharW = fontSize * 0.62;
  const maxCharsPerLine = Math.max(8, Math.floor(maxWidthPx / avgCharW));
  const paragraphs = String(text || '').split('\n');
  const lines = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length > maxCharsPerLine && current) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length > 0 ? lines : [''];
};

const estimateTextBox = (text, size = 4, maxWidth = 520) => {
  const fontSize = Math.max(15, (Number(size) || 4) * 5);
  const lines = wrapLinesEstimate(text, maxWidth, fontSize);
  const longestChars = Math.max(1, ...lines.map((l) => l.length));
  const width = Math.min(maxWidth, Math.max(48, Math.ceil(longestChars * fontSize * 0.64)));
  const height = Math.max(fontSize * 1.36, Math.ceil(lines.length * fontSize * 1.36));
  return { width, height, fontSize, lineCount: lines.length };
};

const estimateStickyBox = (text) => {
  const lines = wrapLinesEstimate(text, STICKY_WIDTH - 28, 16);
  const height = Math.max(116, lines.length * 22 + 44);
  return { width: STICKY_WIDTH, height };
};

const getElementBoundsServer = (el) => {
  if (!el) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };

  if (el.type === 'pen' || el.type === 'highlighter') {
    const pts = Array.isArray(el.points) ? el.points : [];
    if (pts.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
    let minX = pts[0].x;
    let maxX = pts[0].x;
    let minY = pts[0].y;
    let maxY = pts[0].y;
    for (let i = 1; i < pts.length; i += 1) {
      if (pts[i].x < minX) minX = pts[i].x;
      if (pts[i].x > maxX) maxX = pts[i].x;
      if (pts[i].y < minY) minY = pts[i].y;
      if (pts[i].y > maxY) maxY = pts[i].y;
    }
    const pad = el.type === 'highlighter' ? (el.size || 5) * 2.2 : Math.max(4, el.size || 3);
    return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
  }

  if (el.type === 'text') {
    const { width, height } = estimateTextBox(el.text || '', el.size || 4, el.maxWidth || 520);
    return {
      minX: el.x || 0,
      minY: el.y || 0,
      maxX: (el.x || 0) + width,
      maxY: (el.y || 0) + height,
    };
  }

  if (el.type === 'sticky') {
    const { width, height } = estimateStickyBox(el.text || '');
    return {
      minX: el.x || 0,
      minY: el.y || 0,
      maxX: (el.x || 0) + width,
      maxY: (el.y || 0) + height,
    };
  }

  if (el.type === 'diagram_svg') {
    return {
      minX: el.x || 0,
      minY: el.y || 0,
      maxX: (el.x || 0) + (el.width || 520),
      maxY: (el.y || 0) + (el.height || 292),
    };
  }

  return {
    minX: Math.min(el.x1 || 0, el.x2 || 0),
    minY: Math.min(el.y1 || 0, el.y2 || 0),
    maxX: Math.max(el.x1 || 0, el.x2 || 0),
    maxY: Math.max(el.y1 || 0, el.y2 || 0),
  };
};

const boundsOverlap = (a, b, gap = 0) =>
  a.minX < b.maxX + gap &&
  a.maxX + gap > b.minX &&
  a.minY < b.maxY + gap &&
  a.maxY + gap > b.minY;

const shiftElement = (el, dx, dy) => {
  if (!dx && !dy) return el;
  const rdx = Math.round(dx);
  const rdy = Math.round(dy);
  if (el.type === 'pen' || el.type === 'highlighter') {
    return {
      ...el,
      points: (el.points || []).map((p) => ({ x: Math.round(p.x + rdx), y: Math.round(p.y + rdy) })),
    };
  }
  if (el.type === 'text' || el.type === 'sticky' || el.type === 'diagram_svg') {
    return { ...el, x: Math.round((el.x || 0) + rdx), y: Math.round((el.y || 0) + rdy) };
  }
  return {
    ...el,
    x1: Math.round((el.x1 || 0) + rdx),
    y1: Math.round((el.y1 || 0) + rdy),
    x2: Math.round((el.x2 || 0) + rdx),
    y2: Math.round((el.y2 || 0) + rdy),
  };
};

const getOuterAnchorPoint = (bounds, tx, ty, margin = 10) => {
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  const hw = Math.max(8, (bounds.maxX - bounds.minX) / 2) + margin;
  const hh = Math.max(8, (bounds.maxY - bounds.minY) / 2) + margin;
  const dx = tx - cx;
  const dy = ty - cy;

  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
    return { x: Math.round(cx + hw), y: Math.round(cy) };
  }

  const scaleX = Math.abs(dx) > 0.001 ? hw / Math.abs(dx) : Infinity;
  const scaleY = Math.abs(dy) > 0.001 ? hh / Math.abs(dy) : Infinity;
  const t = Math.min(scaleX, scaleY);

  return {
    x: Math.round(cx + dx * t),
    y: Math.round(cy + dy * t),
  };
};

const pointInsideBounds = (px, py, b, inset = 4) =>
  px >= b.minX + inset && px <= b.maxX - inset && py >= b.minY + inset && py <= b.maxY - inset;

const distPointToBounds = (px, py, b) => {
  const clampedX = Math.max(b.minX, Math.min(px, b.maxX));
  const clampedY = Math.max(b.minY, Math.min(py, b.maxY));
  return Math.hypot(px - clampedX, py - clampedY);
};

// Merge any legacy separate `_lbl` or enclosed text into unified `shape.label` / `connector.label`!
const unifyLegacyLabeledShapes = (elements) => {
  const cloned = elements.map((el) => ({
    ...el,
    ...(Array.isArray(el.points) ? { points: el.points.map((p) => ({ ...p })) } : {}),
  }));
  const byId = new Map(cloned.map((e) => [e.id, e]));
  const absorbedIds = new Set();

  // Absorb explicit `<id>_lbl` into parent shape/arrow
  for (const el of cloned) {
    if (['rect', 'circle', 'triangle', 'arrow', 'line'].includes(el.type)) {
      const legacyLbl = byId.get(`${el.id}_lbl`);
      if (legacyLbl && legacyLbl.type === 'text') {
        if (!el.label && legacyLbl.text) {
          el.label = legacyLbl.text;
        }
        absorbedIds.add(legacyLbl.id);
      }
    }
  }

  // Absorb standalone text centered inside a rect/circle/triangle that doesn't have a label yet
  const containers = cloned.filter((e) => ['rect', 'circle', 'triangle'].includes(e.type));
  for (const el of cloned) {
    if (absorbedIds.has(el.id) || el.type !== 'text' || (el.size || 4) >= 5) continue;
    const tb = getElementBoundsServer(el);
    const tcx = (tb.minX + tb.maxX) / 2;
    const tcy = (tb.minY + tb.maxY) / 2;
    const host = containers.find((c) => {
      if (c.label) return false;
      const sb = getElementBoundsServer(c);
      return pointInsideBounds(tcx, tcy, sb, -6) || pointInsideBounds(el.x, el.y, sb, -2);
    });
    if (host && el.text) {
      host.label = el.text;
      absorbedIds.add(el.id);
    }
  }

  return cloned.filter((el) => !absorbedIds.has(el.id));
};

const requiredSizeForUnifiedShape = (shape) => {
  const curW = Math.max(96, Math.abs((shape.x2 || 0) - (shape.x1 || 0)));
  const curH = Math.max(54, Math.abs((shape.y2 || 0) - (shape.y1 || 0)));
  if (!shape.label) return { reqW: curW, reqH: curH };

  const desiredWrapW = Math.max(140, Math.min(240, curW - 28));
  const tm = estimateTextBox(shape.label, 3, desiredWrapW);

  if (shape.type === 'circle') {
    return {
      reqW: Math.max(curW, Math.ceil(tm.width * 1.42) + 40),
      reqH: Math.max(curH, Math.ceil(tm.height * 1.46) + 38),
    };
  }
  if (shape.type === 'triangle') {
    return {
      reqW: Math.max(curW, Math.ceil(tm.width * 1.65) + 44),
      reqH: Math.max(curH, Math.ceil(tm.height * 1.8) + 48),
    };
  }
  return {
    reqW: Math.max(curW, tm.width + 44),
    reqH: Math.max(curH, tm.height + 34),
  };
};

// 1. Audit any list of elements and produce an exact visual overlap / readability score (0..100)
const auditLayout = (elements = []) => {
  const unified = unifyLegacyLabeledShapes(elements);
  const blocks = [];
  const connectors = [];

  for (const el of unified) {
    if (el.type === 'arrow' || el.type === 'line') connectors.push(el);
    else if (el.type !== 'pen' && el.type !== 'highlighter') blocks.push(el);
  }

  let shapeOverlaps = 0;
  let textOverflows = 0;
  let arrowPierces = 0;
  let arrowLabelCollisions = 0;

  // Check if any shape is too small for its unified label
  for (const el of blocks) {
    if (['rect', 'circle', 'triangle'].includes(el.type) && el.label) {
      const curW = Math.abs((el.x2 || 0) - (el.x1 || 0));
      const curH = Math.abs((el.y2 || 0) - (el.y1 || 0));
      const { reqW, reqH } = requiredSizeForUnifiedShape(el);
      if (curW < reqW - 4 || curH < reqH - 4) {
        textOverflows += 1;
      }
    }
  }

  // Check pairwise overlaps across all shapes, sticky notes, and text blocks
  const blockBounds = blocks.map(getElementBoundsServer);
  for (let i = 0; i < blockBounds.length; i += 1) {
    for (let j = i + 1; j < blockBounds.length; j += 1) {
      if (boundsOverlap(blockBounds[i], blockBounds[j], 16)) {
        shapeOverlaps += 1;
      }
    }
  }

  // Check arrows piercing into any box interior
  const shapeBounds = blocks
    .filter((b) => ['rect', 'circle', 'triangle', 'sticky'].includes(b.type))
    .map(getElementBoundsServer);
  for (const conn of connectors) {
    for (const sb of shapeBounds) {
      if (pointInsideBounds(conn.x1, conn.y1, sb, 6) || pointInsideBounds(conn.x2, conn.y2, sb, 6)) {
        arrowPierces += 1;
        break;
      }
    }
  }

  const issuesCount = shapeOverlaps + textOverflows + arrowPierces + arrowLabelCollisions;
  const penalty = shapeOverlaps * 18 + textOverflows * 14 + arrowPierces * 12 + arrowLabelCollisions * 10;
  const score = Math.max(0, Math.min(100, 100 - penalty));

  return {
    score,
    issuesCount,
    shapeOverlaps,
    textOverflows,
    arrowPierces,
    arrowLabelCollisions,
  };
};

// 2. Deterministic Spatial Reviewer & Unified Auto-Layout Repair Engine
const repairLayoutDeterministically = (elements = []) => {
  if (!Array.isArray(elements) || elements.length === 0) {
    return { elements: [], fixes: [] };
  }

  const unified = unifyLegacyLabeledShapes(elements);
  const fixes = [];
  if (unified.length < elements.length) {
    fixes.push(`unified ${elements.length - unified.length} separate label${elements.length - unified.length === 1 ? '' : 's'} into parent shapes`);
  }

  const strokes = [];
  const connectors = [];
  const titles = [];
  const bodyBlocks = [];

  for (const el of unified) {
    if (el.type === 'pen' || el.type === 'highlighter') {
      strokes.push(el);
    } else if (el.type === 'arrow' || el.type === 'line') {
      connectors.push(el);
    } else if (el.type === 'text' && ((el.size || 4) >= 5 || (el.y || 0) <= 35)) {
      titles.push(el);
    } else {
      bodyBlocks.push(el);
    }
  }

  // Record semantic arrow bindings to shapes BEFORE moving/resizing
  const shapeBlocks = bodyBlocks.filter((b) => ['rect', 'circle', 'triangle', 'sticky'].includes(b.type));
  const initialShapeBounds = shapeBlocks.map(getElementBoundsServer);
  const connectorBindings = connectors.map((conn) => {
    let fromIdx = -1;
    let toIdx = -1;
    let bestFromDist = 130;
    let bestToDist = 130;
    for (let i = 0; i < initialShapeBounds.length; i += 1) {
      const d1 = distPointToBounds(conn.x1, conn.y1, initialShapeBounds[i]);
      const d2 = distPointToBounds(conn.x2, conn.y2, initialShapeBounds[i]);
      if (d1 < bestFromDist) {
        bestFromDist = d1;
        fromIdx = i;
      }
      if (d2 < bestToDist) {
        bestToDist = d2;
        toIdx = i;
      }
    }
    if (fromIdx === toIdx) {
      fromIdx = -1;
      toIdx = -1;
    }
    return { conn, fromIdx, toIdx };
  });

  // STEP A: Auto-fit every rect/circle/triangle to comfortably hold its unified `label` (ZERO text overflow!)
  let resizedCount = 0;
  for (const el of shapeBlocks) {
    if (!['rect', 'circle', 'triangle'].includes(el.type)) continue;
    const minX = Math.min(el.x1 || 0, el.x2 || 0);
    const minY = Math.min(el.y1 || 0, el.y2 || 0);
    const curW = Math.abs((el.x2 || 0) - (el.x1 || 0));
    const curH = Math.abs((el.y2 || 0) - (el.y1 || 0));
    const { reqW, reqH } = requiredSizeForUnifiedShape(el);
    if (reqW > curW + 2 || reqH > curH + 2) {
      resizedCount += 1;
    }
    el.x1 = Math.round(minX);
    el.y1 = Math.round(minY);
    el.x2 = Math.round(minX + reqW);
    el.y2 = Math.round(minY + reqH);
  }
  if (resizedCount > 0) {
    fixes.push(`auto-fitted ${resizedCount} box${resizedCount === 1 ? '' : 'es'} to text`);
  }

  // STEP B: Keep titles cleanly above body blocks
  let titleBottomY = 0;
  for (const t of titles) {
    titleBottomY = Math.max(titleBottomY, getElementBoundsServer(t).maxY);
  }
  if (titles.length > 0 && bodyBlocks.length > 0) {
    let minBodyY = Infinity;
    for (const b of bodyBlocks) {
      minBodyY = Math.min(minBodyY, getElementBoundsServer(b).minY);
    }
    const shiftDown = titleBottomY + 36 - minBodyY;
    if (shiftDown > 0) {
      for (let i = 0; i < bodyBlocks.length; i += 1) {
        bodyBlocks[i] = shiftElement(bodyBlocks[i], 0, shiftDown);
      }
      fixes.push('cleared title spacing');
    }
  }

  // Rebuild shapeBlocks reference list after possible title shift
  const updatedShapeBlocks = bodyBlocks.filter((b) => ['rect', 'circle', 'triangle', 'sticky'].includes(b.type));

  // STEP C: Deterministic iterative collision resolution with MIN_GAP = 64px
  const ordered = bodyBlocks
    .map((el, idx) => ({ el, idx }))
    .sort((a, b) => {
      const ba = getElementBoundsServer(a.el);
      const bb = getElementBoundsServer(b.el);
      if (Math.abs(ba.minY - bb.minY) > 56) return ba.minY - bb.minY;
      return ba.minX - bb.minX;
    });

  let resolvedOverlaps = 0;
  for (let iter = 0; iter < 36; iter += 1) {
    let moved = false;
    for (let i = 0; i < ordered.length; i += 1) {
      for (let j = i + 1; j < ordered.length; j += 1) {
        const a = ordered[i];
        const b = ordered[j];
        const ba = getElementBoundsServer(a.el);
        const bb = getElementBoundsServer(b.el);
        if (!boundsOverlap(ba, bb, MIN_GAP)) continue;

        resolvedOverlaps += 1;
        moved = true;
        const pushRight = ba.maxX + MIN_GAP - bb.minX;
        const pushDown = ba.maxY + MIN_GAP - bb.minY;
        const sameRow = Math.abs(ba.minY - bb.minY) < Math.max(60, (ba.maxY - ba.minY) * 0.7);
        const fitsHorizontally = ba.maxX + MIN_GAP + (bb.maxX - bb.minX) <= 1160;

        let dx = 0;
        let dy = 0;
        if ((sameRow && fitsHorizontally) || (pushRight <= pushDown && fitsHorizontally)) {
          dx = Math.max(14, Math.ceil(pushRight));
        } else {
          dy = Math.max(14, Math.ceil(pushDown));
        }

        b.el = shiftElement(b.el, dx, dy);
        bodyBlocks[b.idx] = b.el;
      }
    }
    if (!moved) break;
  }

  // Sync updated shape references for arrow snapping
  let sCursor = 0;
  for (const el of bodyBlocks) {
    if (['rect', 'circle', 'triangle', 'sticky'].includes(el.type)) {
      updatedShapeBlocks[sCursor] = el;
      sCursor += 1;
    }
  }

  if (resolvedOverlaps > 0) {
    fixes.push(`eliminated ${resolvedOverlaps} overlap${resolvedOverlaps === 1 ? '' : 's'}`);
  }

  // STEP D: Snap EVERY arrow cleanly to the outer edges of its connected shapes
  let snappedArrows = 0;
  const allBlockBounds = [...titles, ...bodyBlocks].map(getElementBoundsServer);
  for (const cb of connectorBindings) {
    const { conn, fromIdx, toIdx } = cb;
    if (fromIdx >= 0 && toIdx >= 0 && updatedShapeBlocks[fromIdx] && updatedShapeBlocks[toIdx]) {
      const fromB = getElementBoundsServer(updatedShapeBlocks[fromIdx]);
      const toB = getElementBoundsServer(updatedShapeBlocks[toIdx]);
      const startPt = getOuterAnchorPoint(fromB, (toB.minX + toB.maxX) / 2, (toB.minY + toB.maxY) / 2, 10);
      const endPt = getOuterAnchorPoint(toB, (fromB.minX + fromB.maxX) / 2, (fromB.minY + fromB.maxY) / 2, 12);
      conn.x1 = startPt.x;
      conn.y1 = startPt.y;
      conn.x2 = endPt.x;
      conn.y2 = endPt.y;
      snappedArrows += 1;
    } else {
      for (const gb of allBlockBounds) {
        if (pointInsideBounds(conn.x1, conn.y1, gb, 4)) {
          const pt = getOuterAnchorPoint(gb, conn.x2, conn.y2, 10);
          conn.x1 = pt.x;
          conn.y1 = pt.y;
          snappedArrows += 1;
        }
        if (pointInsideBounds(conn.x2, conn.y2, gb, 4)) {
          const pt = getOuterAnchorPoint(gb, conn.x1, conn.y1, 12);
          conn.x2 = pt.x;
          conn.y2 = pt.y;
          snappedArrows += 1;
        }
      }
    }
  }
  if (snappedArrows > 0) {
    fixes.push(`snapped ${snappedArrows} arrow${snappedArrows === 1 ? '' : 's'} to outer edges`);
  }

  // Clean z-order: pen/highlighter → titles → boxes/stickies → arrows
  const finalElements = [...strokes, ...titles, ...bodyBlocks, ...connectors];
  return { elements: finalElements, fixes };
};

// 3. Full Reviewer Agent Entrypoint
const reviewAndFixBoardSketch = async ({ elements = [], title = '', signal = null } = {}) => {
  const started = Date.now();
  const beforeAudit = auditLayout(elements);

  let { elements: reviewed, fixes } = repairLayoutDeterministically(elements);
  let afterAudit = auditLayout(reviewed);

  const enableLlmReviewer = String(process.env.AGENT_ENABLE_LLM_REVIEWER ?? 'true').toLowerCase() !== 'false';
  if (enableLlmReviewer && afterAudit.issuesCount > 0) {
    try {
      const anthropic = getAnthropicClient();
      const cfg = getAnthropicConfig();
      if (anthropic && !signal?.aborted) {
        const compactLayout = reviewed.map((el) => ({
          id: el.id,
          type: el.type,
          bounds: getElementBoundsServer(el),
          label: (el.label || el.text || '').slice(0, 40) || undefined,
        }));
        const resp = await anthropic.messages.create(
          {
            model: cfg.fastModel,
            max_tokens: 450,
            temperature: 0,
            system:
              'You are a Spatial Layout Reviewer Agent. Return ONLY a JSON array of {"id":"...","dx":number,"dy":number} shifts to fix remaining overlaps.',
            messages: [
              {
                role: 'user',
                content: `Title: ${title}\nIssues: ${JSON.stringify(afterAudit)}\nElements:\n${JSON.stringify(compactLayout)}`,
              },
            ],
          },
          { signal }
        );
        const rawText = resp.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
        const jsonMatch = rawText.match(/\[[\s\S]*\]/);
        if (jsonMatch) {
          const shifts = JSON.parse(jsonMatch[0]);
          if (Array.isArray(shifts) && shifts.length > 0) {
            const shiftMap = new Map();
            for (const s of shifts.slice(0, 20)) {
              if (s?.id && Number.isFinite(Number(s.dx)) && Number.isFinite(Number(s.dy))) {
                shiftMap.set(s.id, {
                  dx: Math.round(Math.min(600, Math.max(-600, Number(s.dx)))),
                  dy: Math.round(Math.min(600, Math.max(-600, Number(s.dy)))),
                });
              }
            }
            const shifted = reviewed.map((el) => {
              const s = shiftMap.get(el.id);
              return s ? shiftElement(el, s.dx, s.dy) : el;
            });
            const secondPass = repairLayoutDeterministically(shifted);
            const secondAudit = auditLayout(secondPass.elements);
            if (secondAudit.score >= afterAudit.score) {
              reviewed = secondPass.elements;
              afterAudit = secondAudit;
              fixes.push('LLM Reviewer Agent refined spacing');
            }
          }
        }
      }
    } catch (err) {
      logger.warn('Optional LLM layout reviewer pass skipped', { error: err.message });
    }
  }

  return {
    elements: reviewed,
    beforeAudit,
    afterAudit,
    fixes,
    durationMs: Date.now() - started,
  };
};

module.exports = {
  MIN_GAP,
  estimateTextBox,
  estimateStickyBox,
  getElementBoundsServer,
  unifyLegacyLabeledShapes,
  auditLayout,
  repairLayoutDeterministically,
  reviewAndFixBoardSketch,
};
