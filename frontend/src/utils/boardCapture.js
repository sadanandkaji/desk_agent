const MAX_CAPTURE_EDGE = 1568;
const MIN_CAPTURE_EDGE = 420;
const PNG_SOFT_LIMIT_CHARS = 3_400_000; // ~2.5 MB decoded

const fnv1aHash = (str) => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
};

export const computeBoardHash = ({ scope = 'viewport', selectedIds = [], elements = [], background = 'dots' }) => {
  const selSet = new Set(selectedIds);
  const scoped =
    scope === 'selection' && selSet.size > 0
      ? elements.filter((el) => el && selSet.has(el.id))
      : elements;

  const signature = scoped
    .slice(0, 400)
    .map((el) => {
      if (el.type === 'text' || el.type === 'sticky') {
        return `${el.id}:${el.type}:${Math.round(el.x || 0)},${Math.round(el.y || 0)}:${el.text || ''}`;
      }
      if (el.type === 'pen' || el.type === 'highlighter') {
        const pts = el.points || [];
        const first = pts[0] || {};
        const last = pts[pts.length - 1] || {};
        return `${el.id}:${el.type}:${pts.length}:${Math.round(first.x || 0)},${Math.round(first.y || 0)}:${Math.round(last.x || 0)},${Math.round(last.y || 0)}`;
      }
      return `${el.id}:${el.type}:${Math.round(el.x1 || 0)},${Math.round(el.y1 || 0)},${Math.round(el.x2 || 0)},${Math.round(el.y2 || 0)}:${el.label || ''}`;
    })
    .join('|');

  return `${scope}_${background}_${scoped.length}_${fnv1aHash(signature)}`;
};

export const serializeBoardContext = ({
  elements = [],
  selectedIds = [],
  title = 'Untitled Teaching Board',
  background = 'dots',
  scope = 'viewport',
}) => {
  const selSet = new Set(selectedIds);
  const scoped =
    scope === 'selection' && selSet.size > 0
      ? elements.filter((el) => el && selSet.has(el.id))
      : elements;

  const textElements = [];
  const shapeSummary = {
    rect: 0,
    circle: 0,
    triangle: 0,
    line: 0,
    arrow: 0,
    penStrokes: 0,
    highlighterStrokes: 0,
  };

  for (const el of scoped) {
    if (!el) continue;
    if (el.type === 'text' || el.type === 'sticky') {
      if (textElements.length < 100) {
        textElements.push({
          id: el.id,
          type: el.type,
          text: String(el.text || '').slice(0, 500),
          x: Math.round(el.x || 0),
          y: Math.round(el.y || 0),
        });
      }
    } else if (el.type === 'pen') {
      shapeSummary.penStrokes += 1;
    } else if (el.type === 'highlighter') {
      shapeSummary.highlighterStrokes += 1;
    } else if (Object.prototype.hasOwnProperty.call(shapeSummary, el.type)) {
      shapeSummary[el.type] += 1;
      if (el.label && textElements.length < 100) {
        textElements.push({
          id: el.id,
          type: el.type,
          text: String(el.label).slice(0, 500),
          x: Math.round(el.x1 || 0),
          y: Math.round(el.y1 || 0),
        });
      }
    }
  }

  return {
    boardTitle: String(title || 'Untitled Teaching Board').slice(0, 200),
    background,
    scope,
    totalElements: elements.length,
    selectedCount: selectedIds.length,
    selectedIds: selectedIds.slice(0, 200),
    textElements,
    shapeSummary,
  };
};

export const captureBoardSnapshot = ({
  elements = [],
  selectedIds = [],
  camera = { x: 0, y: 0, zoom: 1 },
  viewSize = { width: 1280, height: 720 },
  background = 'dots',
  scope = 'viewport',
  drawElement,
  getElementBounds,
}) => {
  const boardHash = computeBoardHash({ scope, selectedIds, elements, background });

  if (!Array.isArray(elements) || elements.length === 0 || typeof drawElement !== 'function') {
    return {
      snapshot: null,
      thumbnailUrl: null,
      boardHash,
      worldBounds: null,
    };
  }

  const selSet = new Set(selectedIds);
  const targetElements =
    scope === 'selection' && selSet.size > 0
      ? elements.filter((el) => el && selSet.has(el.id))
      : elements;

  if (targetElements.length === 0) {
    return {
      snapshot: null,
      thumbnailUrl: null,
      boardHash,
      worldBounds: null,
    };
  }

  const probeCanvas = document.createElement('canvas');
  const probeCtx = probeCanvas.getContext('2d');

  let minX;
  let minY;
  let maxX;
  let maxY;

  if (scope === 'viewport') {
    const safeW = Math.max(320, viewSize.width || 1280);
    const safeH = Math.max(240, viewSize.height || 720);
    const zoom = camera.zoom || 1;
    minX = -camera.x / zoom;
    minY = -camera.y / zoom;
    maxX = (safeW - camera.x) / zoom;
    maxY = (safeH - camera.y) / zoom;
  } else {
    minX = Infinity;
    minY = Infinity;
    maxX = -Infinity;
    maxY = -Infinity;
    for (const el of targetElements) {
      const b = getElementBounds(el, probeCtx);
      if (b.minX < minX) minX = b.minX;
      if (b.minY < minY) minY = b.minY;
      if (b.maxX > maxX) maxX = b.maxX;
      if (b.maxY > maxY) maxY = b.maxY;
    }
    const pad = scope === 'selection' ? 36 : 48;
    minX -= pad;
    minY -= pad;
    maxX += pad;
    maxY += pad;
  }

  const worldW = Math.max(80, maxX - minX);
  const worldH = Math.max(80, maxY - minY);
  const longest = Math.max(worldW, worldH);

  let scale = 1;
  if (longest > MAX_CAPTURE_EDGE) {
    scale = MAX_CAPTURE_EDGE / longest;
  } else if (longest < MIN_CAPTURE_EDGE) {
    scale = Math.min(2.2, MIN_CAPTURE_EDGE / longest);
  }

  const outW = Math.max(120, Math.round(worldW * scale));
  const outH = Math.max(90, Math.round(worldH * scale));

  const offscreen = document.createElement('canvas');
  offscreen.width = outW;
  offscreen.height = outH;
  const ctx = offscreen.getContext('2d');

  // High-contrast clean solid fill (no distracting dots/grid noise for sharper formula OCR)
  ctx.fillStyle = background === 'dark' ? '#0f172a' : '#ffffff';
  ctx.fillRect(0, 0, outW, outH);

  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(-minX, -minY);
  for (const el of targetElements) {
    drawElement(ctx, el);
  }
  ctx.restore();

  let mediaType = 'image/png';
  let dataUrl = offscreen.toDataURL('image/png');
  let base64 = dataUrl.split(',')[1] || '';

  if (base64.length > PNG_SOFT_LIMIT_CHARS) {
    const webpUrl = offscreen.toDataURL('image/webp', 0.86);
    if (webpUrl.startsWith('data:image/webp;base64,')) {
      mediaType = 'image/webp';
      dataUrl = webpUrl;
      base64 = webpUrl.split(',')[1] || '';
    }
  }

  // Generate lightweight local preview thumbnail for the chat bubble
  let thumbnailUrl = dataUrl;
  try {
    const thumbScale = Math.min(1, 220 / Math.max(outW, outH));
    const thumb = document.createElement('canvas');
    thumb.width = Math.max(48, Math.round(outW * thumbScale));
    thumb.height = Math.max(36, Math.round(outH * thumbScale));
    const tctx = thumb.getContext('2d');
    tctx.drawImage(offscreen, 0, 0, thumb.width, thumb.height);
    thumbnailUrl = thumb.toDataURL('image/jpeg', 0.72);
  } catch {
    // keep dataUrl
  }

  return {
    snapshot: {
      mediaType,
      base64,
      width: outW,
      height: outH,
      boardHash,
    },
    thumbnailUrl,
    boardHash,
    worldBounds: { minX, minY, maxX, maxY },
  };
};

// Converts Markdown/LaTeX math into clean Unicode text suitable for canvas sticky/text elements
export const formatExplanationForBoard = (text, maxChars = 340) => {
  const cleaned = String(text || '')
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)')
    .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
    .replace(/\\pm/g, '±')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\div/g, '÷')
    .replace(/\\neq/g, '≠')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\approx/g, '≈')
    .replace(/\\infty/g, '∞')
    .replace(/\\pi/g, 'π')
    .replace(/\\theta/g, 'θ')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\sum/g, '∑')
    .replace(/\\int/g, '∫')
    .replace(/\\implies|\\Rightarrow|\\to|\\rightarrow/g, '→')
    .replace(/\^2\b/g, '²')
    .replace(/\^3\b/g, '³')
    .replace(/[*#`>_]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return cleaned.length > maxChars ? `${cleaned.slice(0, maxChars - 1).trim()}…` : cleaned;
};
