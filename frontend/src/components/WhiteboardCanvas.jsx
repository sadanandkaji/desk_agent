import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useSelector } from 'react-redux';
import {
  FiBookOpen,
  FiSquare,
  FiCircle,
  FiTriangle,
  FiMinus,
  FiArrowUpRight,
  FiTrash2,
  FiDownload,
  FiSave,
  FiShare,
  FiShare2,
  FiLock,
  FiUnlock,
  FiLink,
  FiSliders,
  FiPlus,
  FiX,
  FiMove,
  FiZap,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import whiteboardService from '../services/whiteboardService';
import socketService from '../services/socketService';
import BoardCallWidget from './BoardCallWidget';
import BoardAiOverlay from './BoardAiOverlay';
import { captureBoardSnapshot, serializeBoardContext } from '../utils/boardCapture';

const LOGICAL_WIDTH = 1280;
const LOGICAL_HEIGHT = 720;

// Default 2x3 color palette matching the Desk showcase dock (user can customize & add colors!)
const DEFAULT_DOCK_COLORS = [
  '#2563eb',
  '#8b5cf6',
  '#facc15',
  '#6366f1',
  '#f59e0b',
  '#0f172a',
];

const PRESET_COLORS = [
  '#0f172a',
  '#475569',
  '#ffffff',
  '#ef4444',
  '#f97316',
  '#f59e0b',
  '#facc15',
  '#22c55e',
  '#10b981',
  '#06b6d4',
  '#0ea5e9',
  '#2563eb',
  '#6366f1',
  '#8b5cf6',
  '#d946ef',
  '#ec4899',
];

const DOCK_COLORS_STORAGE_KEY = 'desk_board_dock_colors';

const loadSavedDockColors = () => {
  try {
    const raw = localStorage.getItem(DOCK_COLORS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed) && parsed.length >= 2) {
      return parsed.slice(0, 12);
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_DOCK_COLORS;
};

const SHAPE_TOOLS = [
  { id: 'rect', label: 'Rectangle', icon: FiSquare },
  { id: 'circle', label: 'Circle', icon: FiCircle },
  { id: 'triangle', label: 'Triangle', icon: FiTriangle },
  { id: 'line', label: 'Line', icon: FiMinus },
  { id: 'arrow', label: 'Arrow', icon: FiArrowUpRight },
];

const SHAPE_IDS = new Set(['rect', 'circle', 'triangle', 'line', 'arrow']);

const BACKGROUNDS = [
  { id: 'dots', label: 'Dots' },
  { id: 'grid', label: 'Grid' },
  { id: 'blank', label: 'White' },
  { id: 'dark', label: 'Chalkboard' },
];

/* Crisp minimalist icons matching the Desk bottom toolbar showcase */
function SelectArrowIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 4l6.5 16 2.5-6.2L20 11.2 5 4z" />
    </svg>
  );
}

function PenPencilIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
    </svg>
  );
}

function MarkerHighlighterIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 11l-6 6v3h3l6-6" />
      <path d="M22 12l-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4" />
    </svg>
  );
}

function ShapesOverlapIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="4" width="10.5" height="10.5" rx="2.5" />
      <circle cx="15" cy="14.5" r="5.5" />
    </svg>
  );
}

function SerifTIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 6.5V5h14v1.5" />
      <path d="M12 5v14" />
      <path d="M9.5 19h5" />
    </svg>
  );
}

function StickyNoteIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15.5 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8.5L20 15.5V5a2 2 0 0 0-2-2h-2.5z" />
      <path d="M14 21v-5.5a1 1 0 0 1 1-1H20" />
    </svg>
  );
}

function SparkleLaserIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 20l9.5-9.5" />
      <path d="M15 4v3" />
      <path d="M15 11v2" />
      <path d="M10.5 7.5h2" />
      <path d="M18 7.5h2.5" />
      <path d="M18 4.5l1.5-1.5" />
      <path d="M18 10.5l1.5 1.5" />
      <circle cx="15" cy="7.5" r="1.3" fill="currentColor" />
    </svg>
  );
}

function BlockEraserIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 21h13" />
      <path d="M5.5 17.5l8.8-8.8a2.2 2.2 0 0 1 3.1 0l2.9 2.9a2.2 2.2 0 0 1 0 3.1L14 21H9l-3.5-3.5z" />
      <path d="M10.5 12.5l5.5 5.5" />
    </svg>
  );
}

function UndoCurveIcon({ size = 17 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 14L4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </svg>
  );
}

function RedoCurveIcon({ size = 17 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 14l5-5-5-5" />
      <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
    </svg>
  );
}

const createElementId = () => `el_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

function wrapTextLines(ctx, text, maxWidth) {
  const paragraphs = String(text || '').split('\n');
  const lines = [];
  for (const para of paragraphs) {
    const words = para.split(' ');
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    lines.push(current);
  }
  return lines;
}

// WeakMap O(1) bounds cache (elements are immutable once committed; draft elements bypass cache)
const boundsCache = new WeakMap();

function computeElementBounds(el, ctx = null) {
  if (el.type === 'pen' || el.type === 'highlighter') {
    const pts = el.points || [];
    if (pts.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
    let minX = pts[0].x;
    let maxX = pts[0].x;
    let minY = pts[0].y;
    let maxY = pts[0].y;
    for (let i = 1; i < pts.length; i += 1) {
      const p = pts[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const pad = el.type === 'highlighter' ? (el.size || 4) * 2.2 : Math.max(4, el.size || 3);
    return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
  }

  if (el.type === 'text') {
    const fontSize = Math.max(16, (el.size || 4) * 5);
    const wrapLimit = Math.max(80, Number(el.maxWidth) || 520);
    const rawLines = String(el.text || '').split('\n');
    let maxLineW = 80;
    let lineCount = rawLines.length;
    if (ctx) {
      ctx.save();
      ctx.font = `600 ${fontSize}px Inter, system-ui, sans-serif`;
      const wrapped = wrapTextLines(ctx, el.text || '', wrapLimit);
      lineCount = Math.max(1, wrapped.length);
      maxLineW = Math.max(
        36,
        ...wrapped.map((l) => ctx.measureText(l).width)
      );
      ctx.restore();
    } else {
      const longest = Math.max(1, ...rawLines.map((l) => l.length));
      maxLineW = Math.min(wrapLimit, Math.max(40, longest * fontSize * 0.6));
    }
    return {
      minX: el.x,
      minY: el.y,
      maxX: el.x + maxLineW,
      maxY: el.y + lineCount * fontSize * 1.32,
    };
  }

  if (el.type === 'sticky') {
    const cardW = 240;
    let lineCount = Math.max(1, String(el.text || '').split('\n').length);
    if (ctx) {
      ctx.save();
      ctx.font = '500 16px Inter, system-ui, sans-serif';
      lineCount = Math.max(1, wrapTextLines(ctx, el.text || '', cardW - 28).length);
      ctx.restore();
    }
    const cardH = Math.max(110, lineCount * 22 + 40);
    return { minX: el.x, minY: el.y, maxX: el.x + cardW, maxY: el.y + cardH };
  }

  if (el.type === 'diagram_svg') {
    const w = Math.max(160, Number(el.width) || 520);
    const h = Math.max(100, Number(el.height) || 292);
    return { minX: el.x, minY: el.y, maxX: el.x + w, maxY: el.y + h };
  }

  return {
    minX: Math.min(el.x1, el.x2),
    minY: Math.min(el.y1, el.y2),
    maxX: Math.max(el.x1, el.x2),
    maxY: Math.max(el.y1, el.y2),
  };
}

function getElementBounds(el, ctx = null) {
  if (!el) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  const cached = boundsCache.get(el);
  if (cached) return cached;
  const b = computeElementBounds(el, ctx);
  if (ctx || (el.type !== 'text' && el.type !== 'sticky')) {
    boundsCache.set(el, b);
  }
  return b;
}

function boundsIntersect(a, b) {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}

function isPointInBounds(pt, b, pad = 12) {
  if (!b) return false;
  return (
    pt.x >= b.minX - pad &&
    pt.x <= b.maxX + pad &&
    pt.y >= b.minY - pad &&
    pt.y <= b.maxY + pad
  );
}

function getGroupBounds(els, ctx = null) {
  if (!els || els.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const el of els) {
    const b = getElementBounds(el, ctx);
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }
  return { minX, minY, maxX, maxY };
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function translateElement(el, dx, dy) {
  if (el.type === 'pen' || el.type === 'highlighter') {
    return {
      ...el,
      points: (el.points || []).map((p) => ({ x: p.x + dx, y: p.y + dy })),
    };
  }
  if (el.type === 'text' || el.type === 'sticky' || el.type === 'diagram_svg') {
    return { ...el, x: el.x + dx, y: el.y + dy };
  }
  return {
    ...el,
    x1: el.x1 + dx,
    y1: el.y1 + dy,
    x2: el.x2 + dx,
    y2: el.y2 + dy,
  };
}

function isPointNearElement(pt, el, ctx = null, threshold = 16) {
  if (el.type === 'pen' || el.type === 'highlighter') {
    const pts = el.points || [];
    const hitDist = threshold + (el.size || 3);
    if (pts.length === 1) {
      return Math.hypot(pts[0].x - pt.x, pts[0].y - pt.y) <= hitDist;
    }
    for (let i = 0; i < pts.length - 1; i += 1) {
      if (distToSegment(pt.x, pt.y, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y) <= hitDist) {
        return true;
      }
    }
    return false;
  }
  if (el.type === 'line' || el.type === 'arrow') {
    return distToSegment(pt.x, pt.y, el.x1, el.y1, el.x2, el.y2) <= threshold + (el.size || 3);
  }
  const b = getElementBounds(el, ctx);
  return isPointInBounds(pt, b, threshold);
}

// Cached single-tile CanvasPattern renderer — draws infinite dots/grid in 1 GPU fillRect (<0.08ms!)
const bgPatternCache = { key: '', tile: null };

function getBgTile(bg, step) {
  const roundedStep = Math.max(8, Math.round(step));
  const key = `${bg}_${roundedStep}`;
  if (bgPatternCache.key === key && bgPatternCache.tile) {
    return bgPatternCache.tile;
  }
  const tile = document.createElement('canvas');
  tile.width = roundedStep;
  tile.height = roundedStep;
  const tctx = tile.getContext('2d');

  if (bg === 'dark') {
    tctx.fillStyle = '#0f172a';
    tctx.fillRect(0, 0, roundedStep, roundedStep);
    tctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
    tctx.beginPath();
    tctx.arc(roundedStep / 2, roundedStep / 2, Math.max(1, roundedStep * 0.042), 0, Math.PI * 2);
    tctx.fill();
  } else if (bg === 'dots') {
    tctx.fillStyle = '#ffffff';
    tctx.fillRect(0, 0, roundedStep, roundedStep);
    tctx.fillStyle = 'rgba(100, 116, 139, 0.30)';
    tctx.beginPath();
    tctx.arc(roundedStep / 2, roundedStep / 2, Math.max(1, roundedStep * 0.05), 0, Math.PI * 2);
    tctx.fill();
  } else if (bg === 'grid') {
    tctx.fillStyle = '#ffffff';
    tctx.fillRect(0, 0, roundedStep, roundedStep);
    tctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
    tctx.lineWidth = 1;
    tctx.beginPath();
    tctx.moveTo(0.5, 0);
    tctx.lineTo(0.5, roundedStep);
    tctx.moveTo(0, 0.5);
    tctx.lineTo(roundedStep, 0.5);
    tctx.stroke();
  }

  bgPatternCache.key = key;
  bgPatternCache.tile = tile;
  return tile;
}

function drawInfiniteBackground(ctx, bg, width, height, cam) {
  const { x: camX, y: camY, zoom } = cam;
  if (bg === 'blank') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    return;
  }

  const baseStep = bg === 'dots' ? 28 : 32;
  const step = baseStep * zoom;
  if (step < 8) {
    ctx.fillStyle = bg === 'dark' ? '#0f172a' : '#ffffff';
    ctx.fillRect(0, 0, width, height);
    return;
  }

  const tile = getBgTile(bg, step);
  const pat = ctx.createPattern(tile, 'repeat');
  if (!pat) {
    ctx.fillStyle = bg === 'dark' ? '#0f172a' : '#ffffff';
    ctx.fillRect(0, 0, width, height);
    return;
  }

  const tileSize = tile.width;
  const ox = ((camX % tileSize) + tileSize) % tileSize;
  const oy = ((camY % tileSize) + tileSize) % tileSize;

  ctx.save();
  ctx.translate(ox - tileSize, oy - tileSize);
  ctx.fillStyle = pat;
  ctx.fillRect(0, 0, width + tileSize * 2, height + tileSize * 2);
  ctx.restore();
}

// Cached HTMLImageElements for native SVG visual diagrams placed directly on the board
const svgImageCache = new Map();
const svgLoadListeners = new Set();

function getCachedSvgImage(svgString) {
  if (!svgString) return null;
  let entry = svgImageCache.get(svgString);
  if (entry) return entry;
  const img = new Image();
  entry = { img, loaded: false, failed: false };
  svgImageCache.set(svgString, entry);
  img.onload = () => {
    entry.loaded = true;
    svgLoadListeners.forEach((cb) => cb());
  };
  img.onerror = () => {
    entry.failed = true;
  };
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;
  if (svgImageCache.size > 40) {
    const firstKey = svgImageCache.keys().next().value;
    svgImageCache.delete(firstKey);
  }
  return entry;
}

function drawElement(ctx, el) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = el.color || '#2563eb';
  ctx.fillStyle = el.color || '#2563eb';
  ctx.lineWidth = el.size || 3;

  if (el.type === 'pen' || el.type === 'highlighter') {
    const pts = el.points || [];
    if (pts.length === 0) {
      ctx.restore();
      return;
    }
    if (el.type === 'highlighter') {
      ctx.globalAlpha = 0.32;
      ctx.lineWidth = (el.size || 4) * 4.5;
    }
    if (pts.length === 1) {
      const radius = el.type === 'highlighter' ? (el.size || 4) * 2.25 : Math.max(2.2, (el.size || 3) * 0.65);
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i += 1) {
        const midX = (pts[i].x + pts[i + 1].x) / 2;
        const midY = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    }
  } else if (el.type === 'line') {
    ctx.beginPath();
    ctx.moveTo(el.x1, el.y1);
    ctx.lineTo(el.x2, el.y2);
    ctx.stroke();
  } else if (el.type === 'arrow') {
    const headLen = Math.max(12, (el.size || 3) * 4);
    const angle = Math.atan2(el.y2 - el.y1, el.x2 - el.x1);
    ctx.beginPath();
    ctx.moveTo(el.x1, el.y1);
    ctx.lineTo(el.x2, el.y2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(el.x2, el.y2);
    ctx.lineTo(
      el.x2 - headLen * Math.cos(angle - Math.PI / 6),
      el.y2 - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.lineTo(
      el.x2 - headLen * Math.cos(angle + Math.PI / 6),
      el.y2 - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.closePath();
    ctx.fill();

    // Unified arrow label pill cleanly offset perpendicular to shaft (zero overlap!)
    if (el.label) {
      const midX = (el.x1 + el.x2) / 2;
      const midY = (el.y1 + el.y2) / 2;
      const dx = el.x2 - el.x1;
      const dy = el.y2 - el.y1;
      const len = Math.max(1, Math.hypot(dx, dy));
      let nx = -dy / len;
      let ny = dx / len;
      if (ny > 0) {
        nx = -nx;
        ny = -ny;
      }
      const lx = midX + nx * 18;
      const ly = midY + ny * 18;
      ctx.font = '600 13px Inter, system-ui, sans-serif';
      const labelStr = String(el.label).trim();
      const tw = ctx.measureText(labelStr).width;
      const pw = tw + 14;
      const ph = 22;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.beginPath();
      ctx.roundRect(lx - pw / 2, ly - ph / 2, pw, ph, 999);
      ctx.fill();
      ctx.strokeStyle = el.color || '#6366f1';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = el.color || '#4f46e5';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelStr, lx, ly);
      ctx.textAlign = 'left';
    }
  } else if (el.type === 'rect') {
    const rx = Math.min(el.x1, el.x2);
    const ry = Math.min(el.y1, el.y2);
    const rw = Math.abs(el.x2 - el.x1);
    const rh = Math.abs(el.y2 - el.y1);

    if (el.label) {
      // Unified box + content card (rounded fill + crisp border + auto-fitted centered text)
      ctx.shadowColor = 'rgba(15, 23, 42, 0.10)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = el.bgColor || 'rgba(255, 255, 255, 0.96)';
      ctx.beginPath();
      ctx.roundRect(rx, ry, rw, rh, 14);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = Math.max(2.2, el.size || 2.5);
      ctx.stroke();

      const innerW = Math.max(40, rw - 24);
      const innerH = Math.max(24, rh - 18);
      let fontSize = 15;
      let lines = [];
      for (const trySize of [15, 13.5, 12, 11]) {
        fontSize = trySize;
        ctx.font = `600 ${fontSize}px Inter, system-ui, sans-serif`;
        lines = wrapTextLines(ctx, el.label, innerW);
        if (lines.length * fontSize * 1.32 <= innerH) break;
      }
      const lineH = fontSize * 1.32;
      const totalH = lines.length * lineH;
      const startY = ry + Math.max(9, (rh - totalH) / 2);
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      lines.forEach((line, idx) => {
        ctx.fillText(line, rx + rw / 2, startY + idx * lineH);
      });
      ctx.textAlign = 'left';
    } else {
      ctx.strokeRect(el.x1, el.y1, el.x2 - el.x1, el.y2 - el.y1);
    }
  } else if (el.type === 'circle') {
    const cx = (el.x1 + el.x2) / 2;
    const cy = (el.y1 + el.y2) / 2;
    const rx = Math.max(1, Math.abs(el.x2 - el.x1) / 2);
    const ry = Math.max(1, Math.abs(el.y2 - el.y1) / 2);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    if (el.label) {
      ctx.shadowColor = 'rgba(15, 23, 42, 0.10)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = el.bgColor || 'rgba(255, 255, 255, 0.96)';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = Math.max(2.2, el.size || 2.5);
      ctx.stroke();

      const innerW = Math.max(40, rx * 1.42);
      const innerH = Math.max(24, ry * 1.36);
      let fontSize = 14;
      let lines = [];
      for (const trySize of [14, 12.5, 11]) {
        fontSize = trySize;
        ctx.font = `600 ${fontSize}px Inter, system-ui, sans-serif`;
        lines = wrapTextLines(ctx, el.label, innerW);
        if (lines.length * fontSize * 1.3 <= innerH) break;
      }
      const lineH = fontSize * 1.3;
      const startY = cy - (lines.length * lineH) / 2;
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      lines.forEach((line, idx) => {
        ctx.fillText(line, cx, startY + idx * lineH);
      });
      ctx.textAlign = 'left';
    } else {
      ctx.stroke();
    }
  } else if (el.type === 'triangle') {
    const minX = Math.min(el.x1, el.x2);
    const maxX = Math.max(el.x1, el.x2);
    const minY = Math.min(el.y1, el.y2);
    const maxY = Math.max(el.y1, el.y2);
    const topX = (minX + maxX) / 2;
    ctx.beginPath();
    ctx.moveTo(topX, minY);
    ctx.lineTo(maxX, maxY);
    ctx.lineTo(minX, maxY);
    ctx.closePath();
    if (el.label) {
      ctx.fillStyle = el.bgColor || 'rgba(255, 255, 255, 0.96)';
      ctx.fill();
      ctx.lineWidth = Math.max(2.2, el.size || 2.5);
      ctx.stroke();

      const innerW = Math.max(40, (maxX - minX) * 0.56);
      ctx.font = '600 13px Inter, system-ui, sans-serif';
      const lines = wrapTextLines(ctx, el.label, innerW);
      const lineH = 17;
      const startY = minY + (maxY - minY) * 0.62 - (lines.length * lineH) / 2;
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      lines.forEach((line, idx) => {
        ctx.fillText(line, topX, startY + idx * lineH);
      });
      ctx.textAlign = 'left';
    } else {
      ctx.stroke();
    }
  } else if (el.type === 'text') {
    const fontSize = Math.max(16, (el.size || 4) * 5);
    const wrapLimit = Math.max(80, Number(el.maxWidth) || 520);
    ctx.font = `600 ${fontSize}px Inter, system-ui, sans-serif`;
    ctx.textBaseline = 'top';
    const lines = wrapTextLines(ctx, el.text || '', wrapLimit);
    const maxW = el.align === 'center' ? Math.max(...lines.map((l) => ctx.measureText(l).width), 0) : 0;
    lines.forEach((line, idx) => {
      const offsetX = el.align === 'center' ? Math.max(0, (maxW - ctx.measureText(line).width) / 2) : 0;
      ctx.fillText(line, el.x + offsetX, el.y + idx * (fontSize * 1.32));
    });
  } else if (el.type === 'sticky') {
    const cardW = 240;
    const fontSize = 16;
    ctx.font = `500 ${fontSize}px Inter, system-ui, sans-serif`;
    const lines = wrapTextLines(ctx, el.text || '', cardW - 28);
    const cardH = Math.max(110, lines.length * 22 + 40);

    ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = el.bgColor || '#fef08a';
    ctx.beginPath();
    ctx.roundRect(el.x, el.y, cardW, cardH, 16);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.textBaseline = 'top';
    lines.forEach((line, idx) => {
      ctx.fillText(line, el.x + 14, el.y + 16 + idx * 22);
    });
  } else if (el.type === 'diagram_svg') {
    const w = Math.max(160, Number(el.width) || 520);
    const h = Math.max(100, Number(el.height) || 292);
    ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(el.x, el.y, w, h, 16);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const cached = getCachedSvgImage(el.svg);
    if (cached?.loaded) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(el.x + 4, el.y + 4, w - 8, h - 8, 12);
      ctx.clip();
      ctx.drawImage(cached.img, el.x + 4, el.y + 4, w - 8, h - 8);
      ctx.restore();
    } else {
      ctx.fillStyle = '#64748b';
      ctx.font = '600 14px Inter, system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(el.title || 'Rendering visual diagram…', el.x + 20, el.y + h / 2);
    }
  }

  ctx.restore();
}

function drawSelectionBox(ctx, b, isGroup = true) {
  if (!b) return;
  ctx.save();
  const pad = isGroup ? 8 : 4;
  const x = b.minX - pad;
  const y = b.minY - pad;
  const w = Math.max(16, b.maxX - b.minX + pad * 2);
  const h = Math.max(16, b.maxY - b.minY + pad * 2);

  if (isGroup) {
    ctx.fillStyle = 'rgba(59, 130, 246, 0.06)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 4]);
    ctx.strokeRect(x, y, w, h);

    ctx.setLineDash([]);
    ctx.fillStyle = '#ffffff';
    const corners = [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h],
    ];
    corners.forEach(([cx, cy]) => {
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  } else {
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.45)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(x, y, w, h);
  }
  ctx.restore();
}

export default function WhiteboardCanvas({
  boardId = null,
  roomId = null,
  initialTitle = 'Teaching Board',
  readOnly = false,
  compact = false,
  fullViewport = false,
  onBoardReady = null,
  onShareToggle = null,
  isSharedLive = false,
}) {
  const wrapperRef = useRef(null);
  const canvasHostRef = useRef(null);
  const canvasRef = useRef(null);
  const baseCanvasRef = useRef(null);
  const baseDirtyRef = useRef(true);
  const inlineInputRef = useRef(null);

  // Infinite Canvas Camera (pan x/y + zoom) & dynamic viewport dimensions (ZERO React re-renders during pan/zoom!)
  const cameraRef = useRef({ x: 0, y: 0, zoom: 1 });
  const viewSizeRef = useRef({ width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT });
  const panDragRef = useRef(null); // { lastX, lastY }
  const spaceDownRef = useRef(false);
  const zoomLabelRef = useRef(null);
  const ctxRef = useRef(null);
  const hasInlineOverlayRef = useRef(false);
  const [isPanning, setIsPanning] = useState(false);
  const [overlaySyncTick, setOverlaySyncTick] = useState(0);

  const currentUser = useSelector((state) => state.auth.user);
  const [board, setBoard] = useState(null);
  const [title, setTitle] = useState(initialTitle);
  const [elements, setElements] = useState([]);
  const [redoStack, setRedoStack] = useState([]);
  const [background, setBackground] = useState('dots');
  const [allowEditing, setAllowEditing] = useState(!readOnly);

  const [tool, setTool] = useState('select');
  const [activeShape, setActiveShape] = useState('rect');
  const [shapeMenuOpen, setShapeMenuOpen] = useState(false);
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [dockColors, setDockColors] = useState(loadSavedDockColors);
  const [color, setColor] = useState('#2563eb');
  const [pickerColor, setPickerColor] = useState('#ec4899');
  const [strokeSize, setStrokeSize] = useState(4);

  // Selection, multi-select marquee & smooth 60fps drag-to-move state
  const [selectedIds, setSelectedIds] = useState([]);
  const [hoverCursor, setHoverCursor] = useState('default'); // 'default' | 'grab' | 'grabbing' | 'pointer'
  const dragMoveRef = useRef(null); // { startPt: {x,y}, moved: boolean }
  const dragOffsetRef = useRef({ dx: 0, dy: 0 });
  const marqueeBoxRef = useRef(null); // { x1, y1, x2, y2, baseSelection: string[] }
  const lastEmptyTapRef = useRef({ time: 0, x: 0, y: 0 });
  const justMovedRef = useRef(false);
  const rafIdRef = useRef(null);

  // Fullscreen state
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Drawing & direct inline blinking-cursor typing state (no popup modal!)
  const [isDrawing, setIsDrawing] = useState(false);
  const [inlineEditor, setInlineEditor] = useState(null); // { x, y, type: 'text'|'sticky', value, editId?, sessionKey }
  const [inlineSelectedText, setInlineSelectedText] = useState('');
  const [wordPickerOpen, setWordPickerOpen] = useState(false);
  const [remoteCursors, setRemoteCursors] = useState({});
  const [saving, setSaving] = useState(false);

  const elementsRef = useRef(elements);
  const draftElementRef = useRef(null);
  const remoteDraftsRef = useRef({}); // { [userId]: element }
  const remoteDragRef = useRef(null); // { selectedIds: string[], dx: number, dy: number }
  const selectedIdsRef = useRef(selectedIds);
  const backgroundRef = useRef(background);
  const allowEditingRef = useRef(allowEditing);
  const inlineEditIdRef = useRef(null);
  const canEditRef = useRef(!readOnly);
  const saveTimerRef = useRef(null);
  const committedSessionRef = useRef(null);
  const lastHoverCheckRef = useRef(0);
  const lastLaserEmitRef = useRef(0);
  const lastLiveEmitRef = useRef(0);
  const lastDragEmitRef = useRef(0);
  const aiOverlayRef = useRef(null);
  const aiHighlightRef = useRef(null); // { ids: Set<string>, label: string, expiresAt: number }
  const aiHighlightTimerRef = useRef(null);
  const aiCursorRef = useRef(null); // { x, y, label, expiresAt }
  const aiCursorTimerRef = useRef(null);
  const aiOpQueueRef = useRef([]);
  const aiOpQueueTimerRef = useRef(null);
  const aiStreamSessionRef = useRef(null); // { sketchId, streamId, originX, originY, nodeCenters: Map }
  const titleRef = useRef(title);

  useEffect(() => {
    titleRef.current = title;
  }, [title]);

  useEffect(() => {
    allowEditingRef.current = allowEditing;
  }, [allowEditing]);

  useEffect(() => {
    elementsRef.current = elements;
    baseDirtyRef.current = true;
  }, [elements]);

  useEffect(() => {
    selectedIdsRef.current = selectedIds;
  }, [selectedIds]);

  useEffect(() => {
    backgroundRef.current = background;
    baseDirtyRef.current = true;
  }, [background]);

  useEffect(() => {
    inlineEditIdRef.current = inlineEditor?.editId || null;
    hasInlineOverlayRef.current = Boolean(inlineEditor);
    if (!inlineEditor) setInlineSelectedText('');
    baseDirtyRef.current = true;
  }, [inlineEditor]);

  useEffect(() => {
    if (selectedIds.length === 0) {
      setWordPickerOpen(false);
    }
  }, [selectedIds.length]);

  const isBoardOwner = !board?.ownerId || !currentUser?.id || board.ownerId === currentUser.id;
  const canEdit = (!readOnly && isBoardOwner) || allowEditing;
  canEditRef.current = canEdit;
  const activeBoardKey = board?.boardId || boardId || roomId;

  // Focus inline blinking cursor immediately when opened
  useEffect(() => {
    if (inlineEditor && inlineInputRef.current) {
      requestAnimationFrame(() => {
        const el = inlineInputRef.current;
        if (!el) return;
        el.focus();
        const len = el.value.length;
        el.setSelectionRange(len, len);
      });
    }
  }, [inlineEditor?.sessionKey]);

  // Listen to native fullscreen exit (e.g. Esc)
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Load or initialize board from PostgreSQL
  useEffect(() => {
    let active = true;
    const loadBoard = async () => {
      try {
        let data = null;
        if (boardId) {
          data = await whiteboardService.getBoard(boardId);
        } else if (roomId) {
          data = await whiteboardService.getOrCreateRoomBoard(roomId, {
            title: initialTitle,
            allowEditing: !readOnly,
          });
        }
        if (!active || !data) return;
        setBoard(data);
        setTitle(data.title || initialTitle);
        setElements(Array.isArray(data.elements) ? data.elements : []);
        setBackground(data.background || 'dots');
        setAllowEditing(Boolean(data.allowEditing));
        if (onBoardReady) onBoardReady(data);
      } catch (err) {
        if (active) {
          toast.error(err.message || 'Could not load whiteboard');
        }
      }
    };
    loadBoard();
    return () => {
      active = false;
    };
  }, [boardId, roomId]);

  // Debounced auto-save to PostgreSQL
  const scheduleAutoSave = useCallback(
    (nextElements, nextBg = background, nextAllowEditing = allowEditing, nextTitle = title) => {
      if (!activeBoardKey || !canEdit) return;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        whiteboardService
          .saveBoard(activeBoardKey, {
            title: nextTitle,
            elements: nextElements,
            background: nextBg,
            allowEditing: nextAllowEditing,
          })
          .catch(() => {});
      }, 800);
    },
    [activeBoardKey, canEdit, background, allowEditing, title]
  );

  // Select all elements on board
  const handleSelectAll = useCallback(() => {
    if (!canEdit) return;
    const allIds = elementsRef.current.map((e) => e.id);
    if (allIds.length === 0) return;
    setTool('select');
    selectedIdsRef.current = allIds;
    setSelectedIds(allIds);
  }, [canEdit]);

  // Delete currently selected element(s)
  const handleDeleteSelected = useCallback(() => {
    if (!canEdit || selectedIdsRef.current.length === 0) return;
    const toRemove = new Set(selectedIdsRef.current);
    const next = elementsRef.current.filter((e) => !toRemove.has(e.id));
    elementsRef.current = next;
    baseDirtyRef.current = true;
    selectedIdsRef.current = [];
    setElements(next);
    setSelectedIds([]);
    setRedoStack([]);
    if (activeBoardKey) {
      socketService.emit('board:sync', { boardId: activeBoardKey, elements: next });
    }
    scheduleAutoSave(next);
  }, [canEdit, activeBoardKey, scheduleAutoSave]);

  // Keyboard shortcuts: Space to pan; Ctrl/Cmd+A selects all; Delete/Backspace deletes selected; Escape clears selection or exits fullscreen
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        spaceDownRef.current = true;
        setHoverCursor('grab');
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && canEdit) {
        if (elementsRef.current.length > 0) {
          e.preventDefault();
          handleSelectAll();
        }
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIdsRef.current.length > 0 && canEdit) {
        e.preventDefault();
        handleDeleteSelected();
      } else if (e.key === 'Escape') {
        if (selectedIdsRef.current.length > 0) {
          selectedIdsRef.current = [];
          setSelectedIds([]);
        } else if (isFullscreen) {
          setIsFullscreen(false);
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          }
        }
      }
    };

    const onKeyUp = (e) => {
      if (e.code === 'Space') {
        spaceDownRef.current = false;
        setHoverCursor('default');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [canEdit, handleSelectAll, handleDeleteSelected, isFullscreen]);

  // 60-120fps Infinite Canvas Renderer with low-latency desynchronized context + O(1) bounds culling
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!ctxRef.current) {
      ctxRef.current =
        canvas.getContext('2d', { alpha: false, desynchronized: true }) || canvas.getContext('2d');
    }
    const ctx = ctxRef.current;
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { width: viewW, height: viewH } = viewSizeRef.current;
    const safeW = Math.max(320, Math.round(viewW));
    const safeH = Math.max(240, Math.round(viewH));
    const targetW = Math.round(safeW * dpr);
    const targetH = Math.round(safeH * dpr);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      baseDirtyRef.current = true;
    }

    const cam = cameraRef.current;
    const editingId = inlineEditIdRef.current;
    const currentEls = elementsRef.current;
    const selIds = selectedIdsRef.current;
    const selSet = new Set(selIds);
    const { dx, dy } = dragOffsetRef.current;
    const hasLocalDrag = dx !== 0 || dy !== 0;
    const rDrag = remoteDragRef.current;
    const hasRemoteDrag = Boolean(
      rDrag && rDrag.selectedIds.length > 0 && (rDrag.dx !== 0 || rDrag.dy !== 0)
    );
    const remoteDragSet = hasRemoteDrag ? new Set(rDrag.selectedIds) : null;

    // Visible world viewport bounds for fast culling on huge infinite boards
    const padWorld = 160 / cam.zoom;
    const viewWorld = {
      minX: -cam.x / cam.zoom - padWorld,
      minY: -cam.y / cam.zoom - padWorld,
      maxX: (safeW - cam.x) / cam.zoom + padWorld,
      maxY: (safeH - cam.y) / cam.zoom + padWorld,
    };

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (hasLocalDrag || hasRemoteDrag) {
      drawInfiniteBackground(ctx, backgroundRef.current, safeW, safeH, cam);
      ctx.save();
      ctx.translate(cam.x, cam.y);
      ctx.scale(cam.zoom, cam.zoom);

      currentEls.forEach((el) => {
        if (el.id === editingId) return;
        if (hasLocalDrag && selSet.has(el.id)) return;
        if (hasRemoteDrag && remoteDragSet.has(el.id)) return;
        if (!boundsIntersect(viewWorld, getElementBounds(el, ctx))) return;
        drawElement(ctx, el);
      });
      if (hasRemoteDrag) {
        ctx.save();
        ctx.translate(rDrag.dx, rDrag.dy);
        currentEls.forEach((el) => {
          if (el.id === editingId || !remoteDragSet.has(el.id)) return;
          drawElement(ctx, el);
        });
        ctx.restore();
      }
      if (hasLocalDrag && selIds.length > 0) {
        ctx.save();
        ctx.translate(dx, dy);
        currentEls.forEach((el) => {
          if (el.id === editingId || !selSet.has(el.id)) return;
          drawElement(ctx, el);
        });
        ctx.restore();
      }
      ctx.restore();
    } else {
      // Offscreen static-layer cache invalidated whenever elements/background/camera/viewport changes
      if (!baseCanvasRef.current) {
        baseCanvasRef.current = document.createElement('canvas');
      }
      const baseCanvas = baseCanvasRef.current;
      if (baseCanvas.width !== targetW || baseCanvas.height !== targetH) {
        baseCanvas.width = targetW;
        baseCanvas.height = targetH;
        baseDirtyRef.current = true;
      }
      if (baseDirtyRef.current) {
        const bctx = baseCanvas.getContext('2d');
        bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawInfiniteBackground(bctx, backgroundRef.current, safeW, safeH, cam);
        bctx.save();
        bctx.translate(cam.x, cam.y);
        bctx.scale(cam.zoom, cam.zoom);
        currentEls.forEach((el) => {
          if (el.id === editingId) return;
          if (!boundsIntersect(viewWorld, getElementBounds(el, bctx))) return;
          drawElement(bctx, el);
        });
        bctx.restore();
        baseDirtyRef.current = false;
      }
      ctx.drawImage(baseCanvas, 0, 0, safeW, safeH);
    }

    // World-space overlays (live remote strokes, active draft, selection box, marquee)
    ctx.save();
    ctx.translate(cam.x, cam.y);
    ctx.scale(cam.zoom, cam.zoom);

    Object.values(remoteDraftsRef.current).forEach((remoteEl) => {
      if (remoteEl) drawElement(ctx, remoteEl);
    });

    if (draftElementRef.current) {
      drawElement(ctx, draftElementRef.current);
    }

    if (selIds.length > 0 && canEditRef.current) {
      const selectedEls = currentEls.filter((e) => selSet.has(e.id));
      if (selectedEls.length > 0) {
        ctx.save();
        if (hasLocalDrag) ctx.translate(dx, dy);
        if (selectedEls.length > 1) {
          selectedEls.forEach((el) => {
            drawSelectionBox(ctx, getElementBounds(el, ctx), false);
          });
        }
        drawSelectionBox(ctx, getGroupBounds(selectedEls, ctx), true);
        ctx.restore();
      }
    }

    const mb = marqueeBoxRef.current;
    if (mb) {
      ctx.save();
      const x = Math.min(mb.x1, mb.x2);
      const y = Math.min(mb.y1, mb.y2);
      const w = Math.abs(mb.x2 - mb.x1);
      const h = Math.abs(mb.y2 - mb.y1);
      ctx.fillStyle = 'rgba(59, 130, 246, 0.14)';
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 1.6 / cam.zoom;
      ctx.setLineDash([6 / cam.zoom, 4 / cam.zoom]);
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    }

    // Transient AI Element Highlight Glow (zero React re-renders)
    const aiHl = aiHighlightRef.current;
    if (aiHl && aiHl.ids && aiHl.ids.size > 0 && performance.now() < aiHl.expiresAt) {
      const hlEls = currentEls.filter((e) => aiHl.ids.has(e.id));
      if (hlEls.length > 0) {
        const gb = getGroupBounds(hlEls, ctx);
        ctx.save();
        ctx.strokeStyle = '#0ea5e9';
        ctx.fillStyle = 'rgba(14, 165, 233, 0.10)';
        ctx.shadowColor = 'rgba(14, 165, 233, 0.65)';
        ctx.shadowBlur = 18;
        ctx.lineWidth = 2.5 / cam.zoom;
        const pad = 10 / cam.zoom;
        ctx.beginPath();
        ctx.roundRect(
          gb.minX - pad,
          gb.minY - pad,
          gb.maxX - gb.minX + pad * 2,
          gb.maxY - gb.minY + pad * 2,
          12 / cam.zoom
        );
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Live Animated ✨ Desk AI Sketching Cursor (zero React re-renders, 120Hz smooth)
    const aiCur = aiCursorRef.current;
    if (aiCur && performance.now() < aiCur.expiresAt) {
      ctx.save();
      const r = 6 / cam.zoom;
      ctx.fillStyle = '#0ea5e9';
      ctx.shadowColor = 'rgba(14, 165, 233, 0.85)';
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(aiCur.x, aiCur.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 / cam.zoom;
      ctx.stroke();

      const tagText = aiCur.label || 'Desk AI sketching';
      const fontSize = 11 / cam.zoom;
      ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
      const tw = ctx.measureText(tagText).width;
      const px = aiCur.x + 10 / cam.zoom;
      const py = aiCur.y - 10 / cam.zoom;
      const padX = 7 / cam.zoom;
      const boxH = 20 / cam.zoom;
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.roundRect(px, py - boxH / 2, tw + padX * 2, boxH, 999);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textBaseline = 'middle';
      ctx.fillText(tagText, px + padX, py);
      ctx.restore();
    }

    ctx.restore();
  }, []);

  const scheduleRender = useCallback(() => {
    if (rafIdRef.current !== null) return;
    rafIdRef.current = requestAnimationFrame(() => {
      rafIdRef.current = null;
      renderCanvas();
    });
  }, [renderCanvas]);

  // Socket.io real-time sync (live strokes, dots, shapes, drags, clears, joins & reconnects)
  useEffect(() => {
    if (!activeBoardKey) return undefined;

    const joinRoom = () => {
      socketService.emit('board:join', { boardId: activeBoardKey });
    };
    joinRoom();

    const onElementAdd = ({ boardId: bid, element, userId }) => {
      if (bid !== activeBoardKey || !element) return;
      if (userId && remoteDraftsRef.current[userId]) {
        delete remoteDraftsRef.current[userId];
      }
      setElements((prev) => (prev.some((e) => e.id === element.id) ? prev : [...prev, element]));
    };

    const onElementLive = ({ boardId: bid, element, userId }) => {
      if (bid !== activeBoardKey || !userId) return;
      if (!element) {
        delete remoteDraftsRef.current[userId];
      } else {
        remoteDraftsRef.current[userId] = element;
      }
      scheduleRender();
    };

    const onDragLive = ({ boardId: bid, selectedIds: sids, dx, dy }) => {
      if (bid !== activeBoardKey) return;
      if (!sids || sids.length === 0 || (dx === 0 && dy === 0)) {
        remoteDragRef.current = null;
      } else {
        remoteDragRef.current = { selectedIds: sids, dx, dy };
      }
      scheduleRender();
    };

    const onUserJoined = ({ boardId: bid }) => {
      if (bid !== activeBoardKey) return;
      // Immediately share our latest in-memory elements so newly joined peer gets even unsaved dots!
      if (elementsRef.current.length > 0 || backgroundRef.current) {
        socketService.emit('board:sync', {
          boardId: activeBoardKey,
          elements: elementsRef.current,
          background: backgroundRef.current,
          allowEditing: allowEditingRef.current,
        });
      }
    };

    const onElementDelete = ({ boardId: bid, elementId }) => {
      if (bid !== activeBoardKey || !elementId) return;
      setElements((prev) => prev.filter((e) => e.id !== elementId));
      setSelectedIds((prev) => prev.filter((id) => id !== elementId));
    };

    const onSync = ({ boardId: bid, elements: synced, background: bg, allowEditing: ae }) => {
      if (bid !== activeBoardKey) return;
      remoteDragRef.current = null;
      if (Array.isArray(synced)) setElements(synced);
      if (bg) setBackground(bg);
      if (typeof ae === 'boolean') setAllowEditing(ae);
    };

    const onClear = ({ boardId: bid }) => {
      if (bid !== activeBoardKey) return;
      remoteDraftsRef.current = {};
      remoteDragRef.current = null;
      setElements([]);
      setSelectedIds([]);
    };

    const onCursor = ({ boardId: bid, userId, username, x, y, color: c, active }) => {
      if (bid !== activeBoardKey) return;
      setRemoteCursors((prev) => {
        if (!active) {
          const next = { ...prev };
          delete next[userId];
          return next;
        }
        return {
          ...prev,
          [userId]: { userId, username, x, y, color: c || '#ef4444', ts: Date.now() },
        };
      });
    };

    socketService.on('connect', joinRoom);
    socketService.on('board:element:add', onElementAdd);
    socketService.on('board:element:live', onElementLive);
    socketService.on('board:drag:live', onDragLive);
    socketService.on('board:user-joined', onUserJoined);
    socketService.on('board:element:delete', onElementDelete);
    socketService.on('board:sync', onSync);
    socketService.on('board:clear', onClear);
    socketService.on('board:cursor', onCursor);

    const cursorPrune = setInterval(() => {
      const now = Date.now();
      setRemoteCursors((prev) => {
        let changed = false;
        const next = {};
        Object.values(prev).forEach((cur) => {
          if (now - cur.ts < 3000) {
            next[cur.userId] = cur;
          } else {
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    }, 1500);

    return () => {
      clearInterval(cursorPrune);
      remoteDraftsRef.current = {};
      remoteDragRef.current = null;
      socketService.emit('board:leave', { boardId: activeBoardKey });
      socketService.off('connect', joinRoom);
      socketService.off('board:element:add', onElementAdd);
      socketService.off('board:element:live', onElementLive);
      socketService.off('board:drag:live', onDragLive);
      socketService.off('board:user-joined', onUserJoined);
      socketService.off('board:element:delete', onElementDelete);
      socketService.off('board:sync', onSync);
      socketService.off('board:clear', onClear);
      socketService.off('board:cursor', onCursor);
    };
  }, [activeBoardKey, scheduleRender]);

  // Dynamically fill 100% width & height of container via ResizeObserver
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return undefined;
    const syncSize = () => {
      const rect = host.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        viewSizeRef.current = { width: rect.width, height: rect.height };
        baseDirtyRef.current = true;
        scheduleRender();
      }
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(host);
    return () => ro.disconnect();
  }, [scheduleRender, isFullscreen]);

  // Smooth Infinite Pan (wheel / two-finger trackpad scroll) & Cursor-Anchored Zoom (Ctrl+wheel / pinch)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const onWheel = (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const cam = cameraRef.current;

      if (e.ctrlKey || e.metaKey) {
        const factor = Math.exp(-e.deltaY * 0.0025);
        const nextZoom = Math.min(4, Math.max(0.2, cam.zoom * factor));
        const worldX = (sx - cam.x) / cam.zoom;
        const worldY = (sy - cam.y) / cam.zoom;
        cameraRef.current = {
          x: sx - worldX * nextZoom,
          y: sy - worldY * nextZoom,
          zoom: nextZoom,
        };
        if (zoomLabelRef.current) {
          zoomLabelRef.current.textContent = `${Math.round(nextZoom * 100)}%`;
        }
      } else {
        cameraRef.current = {
          x: cam.x - e.deltaX,
          y: cam.y - e.deltaY,
          zoom: cam.zoom,
        };
      }
      baseDirtyRef.current = true;
      if (hasInlineOverlayRef.current) {
        setOverlaySyncTick((t) => (t + 1) % 10000);
      }
      scheduleRender();
    };

    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [scheduleRender]);

  useEffect(() => {
    renderCanvas();
  }, [elements, background, selectedIds, inlineEditor?.editId, canEdit, renderCanvas]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current);
    };
  }, []);

  const getLogicalPoint = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const cam = cameraRef.current;
    return {
      x: (sx - cam.x) / cam.zoom,
      y: (sy - cam.y) / cam.zoom,
    };
  };

  const worldToScreen = (wx, wy) => {
    const cam = cameraRef.current;
    return {
      x: wx * cam.zoom + cam.x,
      y: wy * cam.zoom + cam.y,
    };
  };

  const handleZoomBy = (multiplier) => {
    const cam = cameraRef.current;
    const { width, height } = viewSizeRef.current;
    const cx = width / 2;
    const cy = height / 2;
    const nextZoom = Math.min(4, Math.max(0.2, cam.zoom * multiplier));
    const wx = (cx - cam.x) / cam.zoom;
    const wy = (cy - cam.y) / cam.zoom;
    cameraRef.current = {
      x: cx - wx * nextZoom,
      y: cy - wy * nextZoom,
      zoom: nextZoom,
    };
    baseDirtyRef.current = true;
    if (zoomLabelRef.current) {
      zoomLabelRef.current.textContent = `${Math.round(nextZoom * 100)}%`;
    }
    if (hasInlineOverlayRef.current) {
      setOverlaySyncTick((t) => (t + 1) % 10000);
    }
    scheduleRender();
  };

  const handleResetCamera = () => {
    cameraRef.current = { x: 0, y: 0, zoom: 1 };
    baseDirtyRef.current = true;
    if (zoomLabelRef.current) {
      zoomLabelRef.current.textContent = '100%';
    }
    if (hasInlineOverlayRef.current) {
      setOverlaySyncTick((t) => (t + 1) % 10000);
    }
    scheduleRender();
  };

  // Commit inline blinking-cursor text or note directly onto canvas
  const commitInlineEditor = useCallback(
    (editorState = inlineEditor) => {
      if (!editorState) return;
      if (editorState.sessionKey && committedSessionRef.current === editorState.sessionKey) {
        return;
      }
      committedSessionRef.current = editorState.sessionKey || null;
      const trimmed = String(editorState.value || '').trim();
      setInlineEditor(null);

      if (!trimmed) {
        // If editing an existing element and cleared all text, delete it
        if (editorState.editId) {
          const next = elementsRef.current.filter((e) => e.id !== editorState.editId);
          setElements(next);
          if (activeBoardKey) {
            socketService.emit('board:sync', { boardId: activeBoardKey, elements: next });
          }
          scheduleAutoSave(next);
        }
        return;
      }

      if (editorState.editId) {
        const next = elementsRef.current.map((e) => {
          if (e.id !== editorState.editId) return e;
          if (editorState.isShapeLabel) {
            return { ...e, label: trimmed };
          }
          return { ...e, text: trimmed };
        });
        setElements(next);
        if (activeBoardKey) {
          socketService.emit('board:sync', { boardId: activeBoardKey, elements: next });
        }
        scheduleAutoSave(next);
        return;
      }

      const newEl = {
        id: createElementId(),
        type: editorState.type,
        x: editorState.x,
        y: editorState.y,
        text: trimmed,
        color: background === 'dark' && color === '#0f172a' ? '#ffffff' : color,
        bgColor: color === '#0f172a' || color === '#ffffff' ? '#fef08a' : '#dbeafe',
        size: strokeSize,
      };

      const next = [...elementsRef.current, newEl];
      setElements(next);
      setRedoStack([]);
      if (activeBoardKey) {
        socketService.emit('board:element:add', { boardId: activeBoardKey, element: newEl });
      }
      scheduleAutoSave(next);
    },
    [inlineEditor, background, color, strokeSize, activeBoardKey, scheduleAutoSave]
  );

  const eraseAtPoint = (pt) => {
    const ctx = canvasRef.current?.getContext('2d');
    const target = [...elementsRef.current].reverse().find((el) => isPointNearElement(pt, el, ctx));
    if (!target) return;
    const next = elementsRef.current.filter((e) => e.id !== target.id);
    setElements(next);
    setSelectedIds((prev) => prev.filter((id) => id !== target.id));
    setRedoStack([]);
    if (activeBoardKey) {
      socketService.emit('board:element:delete', { boardId: activeBoardKey, elementId: target.id });
    }
    scheduleAutoSave(next);
  };

  const handlePointerDown = (e) => {
    // Allow infinite canvas panning for everyone (Hand tool, Space+drag, or Middle mouse button)
    if (tool === 'pan' || spaceDownRef.current || e.button === 1) {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      panDragRef.current = { lastX: e.clientX, lastY: e.clientY };
      setIsPanning(true);
      setIsDrawing(true);
      return;
    }

    if (!canEdit) return;

    // Commit any open inline text first before starting a new canvas action
    if (inlineEditor) {
      commitInlineEditor(inlineEditor);
      if (tool !== 'text' && tool !== 'sticky') {
        return;
      }
    }

    const pt = getLogicalPoint(e);
    const ctx = canvasRef.current?.getContext('2d');

    // SELECT / SLIDE-SELECT / DOUBLE-TAP-TO-SELECT-ALL / SMOOTH DRAG-TO-MOVE
    if (tool === 'select') {
      e.currentTarget.setPointerCapture(e.pointerId);
      justMovedRef.current = false;

      // Priority 1: If clicking/tapping/double-tapping ANYWHERE inside the current selection box,
      // KEEP the selection intact and immediately enter smooth drag-to-move mode!
      // (Supports both mouse click-drag AND trackpad/touch double-tap-and-slide to move.)
      if (selectedIdsRef.current.length > 0 && !e.shiftKey) {
        const selSet = new Set(selectedIdsRef.current);
        const selectedEls = elementsRef.current.filter((el) => selSet.has(el.id));
        const groupBounds = getGroupBounds(selectedEls, ctx);
        const hitSelectedItem = selectedEls.some((el) => isPointNearElement(pt, el, ctx, 18));

        if (hitSelectedItem || isPointInBounds(pt, groupBounds, 16)) {
          dragMoveRef.current = { startPt: pt, moved: false };
          dragOffsetRef.current = { dx: 0, dy: 0 };
          marqueeBoxRef.current = null;
          setHoverCursor('grabbing');
          setIsDrawing(true);
          return;
        }
      }

      // Priority 2: Check if tapping an unselected element directly
      const hit = [...elementsRef.current].reverse().find((el) => isPointNearElement(pt, el, ctx, 16));

      if (hit) {
        let nextSel = selectedIdsRef.current;
        if (e.shiftKey) {
          nextSel = nextSel.includes(hit.id)
            ? nextSel.filter((id) => id !== hit.id)
            : [...nextSel, hit.id];
        } else {
          nextSel = [hit.id];
        }
        selectedIdsRef.current = nextSel;
        setSelectedIds(nextSel);
        dragMoveRef.current = { startPt: pt, moved: false };
        dragOffsetRef.current = { dx: 0, dy: 0 };
        marqueeBoxRef.current = null;
        setHoverCursor('grabbing');
        scheduleRender();
      } else {
        // Priority 3: Empty canvas -> start live slide-selection marquee box
        const baseSelection = e.shiftKey ? [...selectedIdsRef.current] : [];
        if (!e.shiftKey) {
          selectedIdsRef.current = [];
          setSelectedIds([]);
        }
        dragMoveRef.current = null;
        dragOffsetRef.current = { dx: 0, dy: 0 };
        marqueeBoxRef.current = {
          x1: pt.x,
          y1: pt.y,
          x2: pt.x,
          y2: pt.y,
          baseSelection,
        };
        scheduleRender();
      }
      setIsDrawing(true);
      return;
    }

    // Clear selection when using other tools
    if (selectedIdsRef.current.length > 0) setSelectedIds([]);

    if (tool === 'text' || tool === 'sticky') {
      // Prevent default canvas focus steal so the blinking cursor stays focused immediately
      e.preventDefault();
      // Directly place blinking text cursor at click position (no modal or box!)
      setInlineEditor({
        x: pt.x,
        y: pt.y,
        type: tool,
        value: '',
        sessionKey: `${Date.now()}_${Math.random()}`,
      });
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);

    if (tool === 'laser') {
      setIsDrawing(true);
      if (activeBoardKey) {
        socketService.emit('board:cursor', {
          boardId: activeBoardKey,
          x: pt.x / LOGICAL_WIDTH,
          y: pt.y / LOGICAL_HEIGHT,
          color: '#ef4444',
          active: true,
        });
      }
      return;
    }

    if (tool === 'eraser') {
      setIsDrawing(true);
      eraseAtPoint(pt);
      return;
    }

    setIsDrawing(true);
    const base = {
      id: createElementId(),
      type: tool,
      color: background === 'dark' && color === '#0f172a' ? '#ffffff' : color,
      size: strokeSize,
    };

    if (tool === 'pen' || tool === 'highlighter') {
      draftElementRef.current = { ...base, points: [pt] };
    } else {
      draftElementRef.current = { ...base, x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y };
    }
    // Broadcast immediately on touch-down so even a single dot reflects instantaneously!
    if (activeBoardKey) {
      lastLiveEmitRef.current = performance.now();
      socketService.emit('board:element:live', {
        boardId: activeBoardKey,
        element: draftElementRef.current,
      });
    }
    scheduleRender();
  };

  const handlePointerMove = (e) => {
    // Infinite canvas pan drag
    if (panDragRef.current) {
      const dx = e.clientX - panDragRef.current.lastX;
      const dy = e.clientY - panDragRef.current.lastY;
      panDragRef.current.lastX = e.clientX;
      panDragRef.current.lastY = e.clientY;
      cameraRef.current = {
        ...cameraRef.current,
        x: cameraRef.current.x + dx,
        y: cameraRef.current.y + dy,
      };
      baseDirtyRef.current = true;
      if (hasInlineOverlayRef.current) {
        setOverlaySyncTick((t) => (t + 1) % 10000);
      }
      scheduleRender();
      return;
    }

    if (!canEdit) return;

    // Hover cursor feedback in Select mode (throttled to ~30fps for minimal CPU)
    if (!isDrawing) {
      if (tool === 'select') {
        const now = performance.now();
        if (now - lastHoverCheckRef.current < 32) return;
        lastHoverCheckRef.current = now;
        const pt = getLogicalPoint(e);
        const ctx = canvasRef.current?.getContext('2d');
        if (selectedIdsRef.current.length > 0) {
          const selSet = new Set(selectedIdsRef.current);
          const selectedEls = elementsRef.current.filter((el) => selSet.has(el.id));
          const groupBounds = getGroupBounds(selectedEls, ctx);
          if (isPointInBounds(pt, groupBounds, 16)) {
            if (hoverCursor !== 'grab') setHoverCursor('grab');
            return;
          }
        }
        const hit = elementsRef.current.some((el) => isPointNearElement(pt, el, ctx, 16));
        const nextCursor = hit ? 'pointer' : 'crosshair';
        if (hoverCursor !== nextCursor) setHoverCursor(nextCursor);
      }
      return;
    }

    const pt = getLogicalPoint(e);

    if (tool === 'select') {
      if (dragMoveRef.current && selectedIdsRef.current.length > 0) {
        const dx = pt.x - dragMoveRef.current.startPt.x;
        const dy = pt.y - dragMoveRef.current.startPt.y;
        if (Math.hypot(dx, dy) > 1.5) {
          dragMoveRef.current.moved = true;
          justMovedRef.current = true;
          dragOffsetRef.current = { dx, dy };
          const now = performance.now();
          if (activeBoardKey && now - lastDragEmitRef.current >= 40) {
            lastDragEmitRef.current = now;
            socketService.emit('board:drag:live', {
              boardId: activeBoardKey,
              selectedIds: selectedIdsRef.current,
              dx,
              dy,
            });
          }
          scheduleRender();
        }
      } else if (marqueeBoxRef.current) {
        marqueeBoxRef.current.x2 = pt.x;
        marqueeBoxRef.current.y2 = pt.y;

        // Live-select items as the user slides the selection box across them!
        const mb = marqueeBoxRef.current;
        const box = {
          minX: Math.min(mb.x1, mb.x2),
          minY: Math.min(mb.y1, mb.y2),
          maxX: Math.max(mb.x1, mb.x2),
          maxY: Math.max(mb.y1, mb.y2),
        };
        if (box.maxX - box.minX > 4 || box.maxY - box.minY > 4) {
          const ctx = canvasRef.current?.getContext('2d');
          const hits = elementsRef.current
            .filter((el) => boundsIntersect(box, getElementBounds(el, ctx)))
            .map((el) => el.id);
          const combined =
            mb.baseSelection && mb.baseSelection.length > 0
              ? Array.from(new Set([...mb.baseSelection, ...hits]))
              : hits;

          const prev = selectedIdsRef.current;
          const changed =
            combined.length !== prev.length || combined.some((id, idx) => id !== prev[idx]);
          if (changed) {
            selectedIdsRef.current = combined;
            setSelectedIds(combined);
          }
        }
        scheduleRender();
      }
      return;
    }

    if (tool === 'laser') {
      const now = performance.now();
      if (activeBoardKey && now - lastLaserEmitRef.current >= 33) {
        lastLaserEmitRef.current = now;
        socketService.emit('board:cursor', {
          boardId: activeBoardKey,
          x: pt.x / LOGICAL_WIDTH,
          y: pt.y / LOGICAL_HEIGHT,
          color: '#ef4444',
          active: true,
        });
      }
      return;
    }

    if (tool === 'eraser') {
      eraseAtPoint(pt);
      return;
    }

    const draft = draftElementRef.current;
    if (!draft) return;
    let updated = false;
    if (draft.type === 'pen' || draft.type === 'highlighter') {
      // Capture coalesced hardware touch/stylus/trackpad events for ultra-smooth handwriting curves
      const samples =
        typeof e.nativeEvent?.getCoalescedEvents === 'function'
          ? e.nativeEvent.getCoalescedEvents()
          : [e];
      const list = samples && samples.length > 0 ? samples : [e];
      for (let i = 0; i < list.length; i += 1) {
        const samplePt = getLogicalPoint(list[i]);
        const last = draft.points[draft.points.length - 1];
        if (!last || Math.hypot(samplePt.x - last.x, samplePt.y - last.y) >= 1.2) {
          draft.points.push(samplePt);
          updated = true;
        }
      }
    } else {
      draft.x2 = pt.x;
      draft.y2 = pt.y;
      updated = true;
    }
    if (updated) {
      scheduleRender();
      const now = performance.now();
      if (activeBoardKey && now - lastLiveEmitRef.current >= 35) {
        lastLiveEmitRef.current = now;
        socketService.emit('board:element:live', {
          boardId: activeBoardKey,
          element: draft,
        });
      }
    }
  };

  const handlePointerUp = () => {
    if (panDragRef.current) {
      panDragRef.current = null;
      setIsPanning(false);
      setIsDrawing(false);
      return;
    }

    if (!isDrawing) return;
    setIsDrawing(false);

    if (tool === 'select') {
      if (dragMoveRef.current) {
        const wasMoved = dragMoveRef.current.moved;
        const { dx, dy } = dragOffsetRef.current;
        dragMoveRef.current = null;
        dragOffsetRef.current = { dx: 0, dy: 0 };
        setHoverCursor('grab');

        if (wasMoved && (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2)) {
          const selSet = new Set(selectedIdsRef.current);
          const next = elementsRef.current.map((el) =>
            selSet.has(el.id) ? translateElement(el, dx, dy) : el
          );
          elementsRef.current = next;
          baseDirtyRef.current = true;
          setElements(next);
          if (activeBoardKey) {
            socketService.emit('board:drag:live', {
              boardId: activeBoardKey,
              selectedIds: [],
              dx: 0,
              dy: 0,
            });
            socketService.emit('board:sync', {
              boardId: activeBoardKey,
              elements: next,
            });
          }
          scheduleAutoSave(next);
        } else {
          scheduleRender();
        }
        return;
      }

      if (marqueeBoxRef.current) {
        const mb = marqueeBoxRef.current;
        marqueeBoxRef.current = null;
        const dx = Math.abs(mb.x2 - mb.x1);
        const dy = Math.abs(mb.y2 - mb.y1);

        if (dx > 5 || dy > 5) {
          const ctx = canvasRef.current?.getContext('2d');
          const box = {
            minX: Math.min(mb.x1, mb.x2),
            minY: Math.min(mb.y1, mb.y2),
            maxX: Math.max(mb.x1, mb.x2),
            maxY: Math.max(mb.y1, mb.y2),
          };
          const hits = elementsRef.current
            .filter((el) => boundsIntersect(box, getElementBounds(el, ctx)))
            .map((el) => el.id);
          const combined =
            mb.baseSelection && mb.baseSelection.length > 0
              ? Array.from(new Set([...mb.baseSelection, ...hits]))
              : hits;
          selectedIdsRef.current = combined;
          setSelectedIds(combined);
        } else {
          // Stationary tap on empty space: check for double-tap -> Select All!
          const now = Date.now();
          const prevTap = lastEmptyTapRef.current;
          const isDoubleTap =
            now - prevTap.time < 420 && Math.hypot(mb.x1 - prevTap.x, mb.y1 - prevTap.y) < 30;

          if (isDoubleTap && elementsRef.current.length > 0) {
            lastEmptyTapRef.current = { time: 0, x: 0, y: 0 };
            const allIds = elementsRef.current.map((el) => el.id);
            selectedIdsRef.current = allIds;
            setSelectedIds(allIds);
          } else {
            lastEmptyTapRef.current = { time: now, x: mb.x1, y: mb.y1 };
          }
        }
        scheduleRender();
      }
      return;
    }

    if (tool === 'laser') {
      if (activeBoardKey) {
        socketService.emit('board:cursor', { boardId: activeBoardKey, active: false });
      }
      return;
    }

    if (draftElementRef.current) {
      const committed = draftElementRef.current;
      draftElementRef.current = null;
      const next = [...elementsRef.current, committed];
      elementsRef.current = next;
      baseDirtyRef.current = true;
      setElements(next);
      setRedoStack([]);
      if (activeBoardKey) {
        socketService.emit('board:element:live', { boardId: activeBoardKey, element: null });
        socketService.emit('board:element:add', { boardId: activeBoardKey, element: committed });
      }
      scheduleAutoSave(next);
    }
  };

  // Double-click stationary single text/note to edit inline (never interrupts dragging/moving!)
  const handleDoubleClick = (e) => {
    if (!canEdit || tool !== 'select') return;
    if (justMovedRef.current) {
      justMovedRef.current = false;
      return;
    }
    const pt = getLogicalPoint(e);
    const ctx = canvasRef.current?.getContext('2d');

    // Only edit text/note inline when a single text/note is stationary double-clicked (not when moving a group)
    if (selectedIdsRef.current.length > 1) return;

    const hit = [...elementsRef.current]
      .reverse()
      .find(
        (el) =>
          (el.type === 'text' ||
            el.type === 'sticky' ||
            ((el.type === 'rect' || el.type === 'circle' || el.type === 'triangle' || el.type === 'arrow') &&
              el.label !== undefined)) &&
          isPointNearElement(pt, el, ctx, 12)
      );
    if (hit) {
      const isShapeLabel = hit.type !== 'text' && hit.type !== 'sticky';
      const editX = isShapeLabel ? Math.min(hit.x1 || 0, hit.x2 || 0) + 14 : hit.x;
      const editY = isShapeLabel ? Math.min(hit.y1 || 0, hit.y2 || 0) + 14 : hit.y;
      selectedIdsRef.current = [];
      setSelectedIds([]);
      setInlineEditor({
        x: editX,
        y: editY,
        type: hit.type,
        isShapeLabel,
        value: isShapeLabel ? hit.label || '' : hit.text || '',
        editId: hit.id,
        sessionKey: `${Date.now()}_${Math.random()}`,
      });
    }
  };

  const handleToggleFullscreen = async () => {
    const next = !isFullscreen;
    setIsFullscreen(next);
    try {
      if (next && wrapperRef.current?.requestFullscreen) {
        await wrapperRef.current.requestFullscreen();
      } else if (!next && document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // CSS fixed inset-0 fullscreen still covers the entire viewport smoothly
    }
  };

  const handleUndo = () => {
    if (!canEdit || elements.length === 0) return;
    const removed = elements[elements.length - 1];
    const next = elements.slice(0, -1);
    setElements(next);
    setSelectedIds([]);
    setRedoStack((r) => [...r, removed]);
    if (activeBoardKey) {
      socketService.emit('board:sync', { boardId: activeBoardKey, elements: next });
    }
    scheduleAutoSave(next);
  };

  const handleRedo = () => {
    if (!canEdit || redoStack.length === 0) return;
    const restored = redoStack[redoStack.length - 1];
    const next = [...elements, restored];
    setElements(next);
    setRedoStack((r) => r.slice(0, -1));
    if (activeBoardKey) {
      socketService.emit('board:sync', { boardId: activeBoardKey, elements: next });
    }
    scheduleAutoSave(next);
  };

  const handleClear = () => {
    if (!canEdit) return;
    setElements([]);
    setSelectedIds([]);
    setRedoStack([]);
    if (activeBoardKey) {
      socketService.emit('board:clear', { boardId: activeBoardKey });
    }
    scheduleAutoSave([]);
    toast.success('Board cleared');
  };

  const handleChangeBackground = (nextBg) => {
    setBackground(nextBg);
    if (activeBoardKey && canEdit) {
      socketService.emit('board:sync', {
        boardId: activeBoardKey,
        elements: elementsRef.current,
        background: nextBg,
      });
      scheduleAutoSave(elementsRef.current, nextBg);
    }
  };

  const handleToggleCollaborative = () => {
    const next = !allowEditing;
    setAllowEditing(next);
    if (activeBoardKey) {
      socketService.emit('board:sync', {
        boardId: activeBoardKey,
        allowEditing: next,
      });
      scheduleAutoSave(elementsRef.current, background, next);
    }
    toast.success(next ? 'Audience drawing enabled' : 'Presenter-only mode enabled');
  };

  const handleManualSave = async () => {
    if (!activeBoardKey || !canEdit) return;
    try {
      setSaving(true);
      await whiteboardService.saveBoard(activeBoardKey, {
        title,
        elements,
        background,
        allowEditing,
      });
      toast.success('Board saved');
    } catch (err) {
      toast.error(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleExportPNG = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `${(title || 'teaching-board').replace(/\s+/g, '-').toLowerCase()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    toast.success('Board exported as PNG');
  };

  const handleCopyShareLink = () => {
    if (!activeBoardKey) return;
    const url = `${window.location.origin}/board/${activeBoardKey}`;
    navigator.clipboard.writeText(url);
    toast.success('Shareable board link copied!');
  };

  const handlePickColor = useCallback(
    (nextColor) => {
      setColor(nextColor);
      setPickerColor(nextColor);
      // If items are currently selected in Select mode, apply the chosen color directly to them
      if (canEdit && tool === 'select' && selectedIdsRef.current.length > 0) {
        const selSet = new Set(selectedIdsRef.current);
        const next = elementsRef.current.map((el) =>
          selSet.has(el.id) ? { ...el, color: nextColor } : el
        );
        elementsRef.current = next;
        baseDirtyRef.current = true;
        setElements(next);
        if (activeBoardKey) {
          socketService.emit('board:sync', { boardId: activeBoardKey, elements: next });
        }
        scheduleAutoSave(next);
      }
    },
    [canEdit, tool, activeBoardKey, scheduleAutoSave]
  );

  const persistDockColors = (nextColors) => {
    setDockColors(nextColors);
    try {
      localStorage.setItem(DOCK_COLORS_STORAGE_KEY, JSON.stringify(nextColors));
    } catch {
      // ignore storage errors
    }
  };

  const handleAddColorToDock = (hexColor = pickerColor) => {
    const normalized = String(hexColor || '').toLowerCase();
    if (!normalized) return;
    handlePickColor(normalized);
    if (dockColors.some((c) => c.toLowerCase() === normalized)) {
      toast('Color is already in bottom dock');
      return;
    }
    if (dockColors.length >= 12) {
      toast.error('Bottom dock holds up to 12 colors — remove one first');
      return;
    }
    persistDockColors([...dockColors, normalized]);
    toast.success('Color added to bottom dock');
  };

  const handleRemoveColorFromDock = (hexColor) => {
    if (dockColors.length <= 2) {
      toast('Keep at least 2 colors in the bottom dock');
      return;
    }
    persistDockColors(dockColors.filter((c) => c.toLowerCase() !== hexColor.toLowerCase()));
  };

  const handleResetDockColors = () => {
    persistDockColors(DEFAULT_DOCK_COLORS);
    toast.success('Bottom colors reset');
  };

  // Board AI Agent imperative helpers (zero impact on 120Hz canvas loop)
  const captureBoardForAi = useCallback((requestedScope = 'viewport') => {
    const els = elementsRef.current || [];
    const sel = selectedIdsRef.current || [];
    const bg = backgroundRef.current || 'dots';
    const capture = captureBoardSnapshot({
      elements: els,
      selectedIds: sel,
      camera: cameraRef.current,
      viewSize: viewSizeRef.current,
      background: bg,
      scope: requestedScope,
      drawElement,
      getElementBounds,
    });
    const boardContext = serializeBoardContext({
      elements: els,
      selectedIds: sel,
      title: titleRef.current,
      background: bg,
      scope: requestedScope,
    });
    return { ...capture, boardContext };
  }, []);

  const handleHighlightElements = useCallback(
    (elementIds = [], label = '') => {
      if (!Array.isArray(elementIds) || elementIds.length === 0) return;
      aiHighlightRef.current = {
        ids: new Set(elementIds),
        label,
        expiresAt: performance.now() + 2800,
      };
      scheduleRender();
      if (aiHighlightTimerRef.current) clearTimeout(aiHighlightTimerRef.current);
      aiHighlightTimerRef.current = setTimeout(() => {
        aiHighlightRef.current = null;
        scheduleRender();
      }, 2850);
    },
    [scheduleRender]
  );

  const handlePinAiToBoard = useCallback(
    (elType, text) => {
      if (!canEditRef.current || !text) return;
      const cam = cameraRef.current;
      const { width: viewW, height: viewH } = viewSizeRef.current;
      const ctx = canvasRef.current?.getContext('2d');
      const sel = selectedIdsRef.current || [];
      const els = elementsRef.current || [];

      let targetX = (viewW * 0.56 - cam.x) / (cam.zoom || 1);
      let targetY = (viewH * 0.28 - cam.y) / (cam.zoom || 1);

      if (sel.length > 0 && ctx) {
        const selEls = els.filter((e) => sel.includes(e.id));
        if (selEls.length > 0) {
          const gb = getGroupBounds(selEls, ctx);
          targetX = gb.maxX + 36;
          targetY = gb.minY;
        }
      }

      const newElement =
        elType === 'text'
          ? {
              id: createElementId(),
              type: 'text',
              x: Math.round(targetX),
              y: Math.round(targetY),
              text: String(text).trim(),
              color: backgroundRef.current === 'dark' ? '#e0f2fe' : '#0f172a',
              size: 4,
              aiGenerated: true,
            }
          : {
              id: createElementId(),
              type: 'sticky',
              x: Math.round(targetX),
              y: Math.round(targetY),
              text: String(text).trim(),
              color: '#0f172a',
              bgColor: '#e0f2fe',
              size: 4,
              aiGenerated: true,
            };

      const next = [...elementsRef.current, newElement];
      elementsRef.current = next;
      baseDirtyRef.current = true;
      setElements(next);
      setRedoStack([]);
      if (activeBoardKey) {
        socketService.emit('board:element:add', { boardId: activeBoardKey, element: newElement });
      }
      scheduleAutoSave(next);
      toast.success(elType === 'text' ? 'Inserted AI explanation onto board' : 'Pinned AI sticky note onto board');
    },
    [activeBoardKey, scheduleAutoSave]
  );

  // Convert AI draw_board_diagram proposal into real editable Desk shapes, arrows & labels
  const handleDrawAiDiagramOnBoard = useCallback(
    (boardDiagram) => {
      if (!canEditRef.current || !boardDiagram || !Array.isArray(boardDiagram.nodes)) return;
      const cam = cameraRef.current;
      const { width: viewW, height: viewH } = viewSizeRef.current;
      const ctx = canvasRef.current?.getContext('2d');
      const els = elementsRef.current || [];

      let originX = (viewW * 0.22 - cam.x) / (cam.zoom || 1);
      let originY = (viewH * 0.22 - cam.y) / (cam.zoom || 1);
      if (els.length > 0 && ctx) {
        const gb = getGroupBounds(els, ctx);
        originX = gb.maxX + 64;
        originY = gb.minY;
      }

      const nodeCenters = new Map();
      const newEls = [];

      // Optional diagram title header
      if (boardDiagram.title) {
        newEls.push({
          id: createElementId(),
          type: 'text',
          x: Math.round(originX),
          y: Math.round(originY - 38),
          text: String(boardDiagram.title).trim(),
          color: backgroundRef.current === 'dark' ? '#e0f2fe' : '#0f172a',
          size: 5,
          aiGenerated: true,
        });
      }

      for (const node of boardDiagram.nodes) {
        const nx = Math.round(originX + (Number(node.x) || 0));
        const ny = Math.round(originY + (Number(node.y) || 0));
        const nw = Math.round(Number(node.width) || 170);
        const nh = Math.round(Number(node.height) || 72);
        nodeCenters.set(node.id, { cx: nx + nw / 2, cy: ny + nh / 2, x1: nx, y1: ny, x2: nx + nw, y2: ny + nh });

        if (node.shape === 'sticky') {
          newEls.push({
            id: createElementId(),
            type: 'sticky',
            x: nx,
            y: ny,
            text: String(node.label || '').trim(),
            color: '#0f172a',
            bgColor: node.bgColor || '#e0f2fe',
            size: 4,
            aiGenerated: true,
          });
        } else if (node.shape === 'text') {
          newEls.push({
            id: createElementId(),
            type: 'text',
            x: nx,
            y: ny,
            text: String(node.label || '').trim(),
            color: backgroundRef.current === 'dark' && node.color === '#0f172a' ? '#ffffff' : node.color || '#2563eb',
            size: 4,
            aiGenerated: true,
          });
        } else {
          // Shape ('rect' or 'circle') + readable text label inside
          newEls.push({
            id: createElementId(),
            type: node.shape === 'circle' ? 'circle' : 'rect',
            x1: nx,
            y1: ny,
            x2: nx + nw,
            y2: ny + nh,
            color: node.color || '#2563eb',
            size: 3,
            aiGenerated: true,
          });
          newEls.push({
            id: createElementId(),
            type: 'text',
            x: nx + 14,
            y: ny + Math.max(12, Math.round(nh / 2 - 12)),
            text: String(node.label || '').trim(),
            color: backgroundRef.current === 'dark' ? '#f8fafc' : '#0f172a',
            size: 3,
            aiGenerated: true,
          });
        }
      }

      for (const arr of boardDiagram.arrows || []) {
        const from = nodeCenters.get(arr.from);
        const to = nodeCenters.get(arr.to);
        if (!from || !to) continue;
        const dx = to.cx - from.cx;
        const dy = to.cy - from.cy;
        const angle = Math.atan2(dy, dx);
        const padFrom = Math.min((from.x2 - from.x1) / 2, (from.y2 - from.y1) / 2) + 6;
        const padTo = Math.min((to.x2 - to.x1) / 2, (to.y2 - to.y1) / 2) + 8;

        const x1 = Math.round(from.cx + Math.cos(angle) * padFrom);
        const y1 = Math.round(from.cy + Math.sin(angle) * padFrom);
        const x2 = Math.round(to.cx - Math.cos(angle) * padTo);
        const y2 = Math.round(to.cy - Math.sin(angle) * padTo);

        newEls.push({
          id: createElementId(),
          type: 'arrow',
          x1,
          y1,
          x2,
          y2,
          color: arr.color || '#6366f1',
          size: 3,
          aiGenerated: true,
        });

        if (arr.label) {
          newEls.push({
            id: createElementId(),
            type: 'text',
            x: Math.round((x1 + x2) / 2 - 20),
            y: Math.round((y1 + y2) / 2 - 22),
            text: String(arr.label).trim(),
            color: arr.color || '#6366f1',
            size: 3,
            aiGenerated: true,
          });
        }
      }

      if (newEls.length === 0) return;
      const next = [...elementsRef.current, ...newEls];
      elementsRef.current = next;
      baseDirtyRef.current = true;
      setElements(next);
      setRedoStack([]);
      const addedIds = newEls.map((e) => e.id);
      selectedIdsRef.current = addedIds;
      setSelectedIds(addedIds);
      if (activeBoardKey) {
        socketService.emit('board:sync', { boardId: activeBoardKey, elements: next });
      }
      scheduleAutoSave(next);
      toast.success(`Diagram "${boardDiagram.title || 'Visual'}" drawn onto board!`);
    },
    [activeBoardKey, scheduleAutoSave]
  );

  // Place a crisp SVG visual picture card directly onto the infinite canvas (+ caption text)
  const handlePlaceSvgOnBoard = useCallback(
    (diagram) => {
      if (!canEditRef.current || !diagram?.svg) return;
      const cam = cameraRef.current;
      const { width: viewW, height: viewH } = viewSizeRef.current;
      const ctx = canvasRef.current?.getContext('2d');
      const els = elementsRef.current || [];

      let targetX = (viewW * 0.28 - cam.x) / (cam.zoom || 1);
      let targetY = (viewH * 0.22 - cam.y) / (cam.zoom || 1);
      if (els.length > 0 && ctx) {
        const gb = getGroupBounds(els, ctx);
        targetX = gb.maxX + 48;
        targetY = gb.minY;
      }

      const added = [
        {
          id: createElementId(),
          type: 'diagram_svg',
          x: Math.round(targetX),
          y: Math.round(targetY),
          width: 520,
          height: 292,
          title: diagram.title || 'Visual Diagram',
          svg: diagram.svg,
          aiGenerated: true,
        },
      ];
      if (diagram.caption) {
        added.push({
          id: createElementId(),
          type: 'text',
          x: Math.round(targetX + 8),
          y: Math.round(targetY + 306),
          text: String(diagram.caption).trim(),
          color: backgroundRef.current === 'dark' ? '#e2e8f0' : '#0f172a',
          size: 3,
          aiGenerated: true,
        });
      }

      const next = [...elementsRef.current, ...added];
      elementsRef.current = next;
      baseDirtyRef.current = true;
      setElements(next);
      setRedoStack([]);
      added.forEach((el) => {
        if (activeBoardKey) {
          socketService.emit('board:element:add', { boardId: activeBoardKey, element: el });
        }
      });
      scheduleAutoSave(next);
      toast.success(`Visual "${diagram.title || 'Diagram'}" streamed onto board`);
    },
    [activeBoardKey, scheduleAutoSave]
  );

  // Live progressive streaming handler: draws each AI node, label, arrow & SVG onto the board in real time!
  const handleAiBoardStreamEvent = useCallback(
    (eventName, data) => {
      if (!canEditRef.current || !data) return;

      const appendLiveElements = (batch) => {
        if (!batch || batch.length === 0) return;
        const next = [...elementsRef.current, ...batch];
        elementsRef.current = next;
        baseDirtyRef.current = true;
        setElements(next);
        setRedoStack([]);
        if (activeBoardKey) {
          batch.forEach((el) => {
            socketService.emit('board:element:add', { boardId: activeBoardKey, element: el });
          });
        }
      };

      if (eventName === 'board_stream_svg') {
        handlePlaceSvgOnBoard(data);
        return;
      }

      const moveAiCursorToElement = (el, label = 'Desk AI sketching') => {
        if (!el) return;
        let cx = el.x ?? el.x1 ?? 0;
        let cy = el.y ?? el.y1 ?? 0;
        if (el.type === 'pen' || el.type === 'highlighter') {
          const pts = el.points || [];
          const last = pts[pts.length - 1];
          if (last) {
            cx = last.x;
            cy = last.y;
          }
        } else if (el.x2 !== undefined && el.y2 !== undefined) {
          cx = el.x2;
          cy = el.y2;
        }
        aiCursorRef.current = { x: cx, y: cy, label, expiresAt: performance.now() + 2400 };
        scheduleRender();
        if (aiCursorTimerRef.current) clearTimeout(aiCursorTimerRef.current);
        aiCursorTimerRef.current = setTimeout(() => {
          aiCursorRef.current = null;
          scheduleRender();
        }, 2450);
      };

      // Unified live autonomous board_op handler: sketch_start, add, move, update, delete, sketch_done
      if (eventName === 'board_op') {
        const op = data.op;
        if (op === 'sketch_start') {
          const cam = cameraRef.current;
          const { width: viewW, height: viewH } = viewSizeRef.current;
          const ctx = canvasRef.current?.getContext('2d');
          const els = elementsRef.current || [];

          // Keep sketches safely below top Board Title + Colors pills and clear of bottom toolbar
          let originX = (Math.max(150, viewW * 0.14) - cam.x) / (cam.zoom || 1);
          let originY = (Math.max(125, viewH * 0.18) - cam.y) / (cam.zoom || 1);
          if (els.length > 0 && ctx) {
            const gb = getGroupBounds(els, ctx);
            originX = gb.maxX + 80;
            originY = Math.max(originY, gb.minY);
          }
          aiStreamSessionRef.current = {
            sketchId: data.sketchId,
            originX: Math.round(originX),
            originY: Math.round(originY),
            nodeCenters: new Map(),
          };
          return;
        }

        if (op === 'add' && data.element) {
          let sess = aiStreamSessionRef.current;
          if (!sess || (data.sketchId && sess.sketchId !== data.sketchId)) {
            const cam = cameraRef.current;
            const { width: viewW, height: viewH } = viewSizeRef.current;
            const ctx = canvasRef.current?.getContext('2d');
            const els = elementsRef.current || [];
            let originX = (Math.max(150, viewW * 0.14) - cam.x) / (cam.zoom || 1);
            let originY = (Math.max(125, viewH * 0.18) - cam.y) / (cam.zoom || 1);
            if (els.length > 0 && ctx) {
              const gb = getGroupBounds(els, ctx);
              originX = gb.maxX + 80;
              originY = Math.max(originY, gb.minY);
            }
            sess = {
              sketchId: data.sketchId || `sketch_${Date.now()}`,
              originX: Math.round(originX),
              originY: Math.round(originY),
              nodeCenters: new Map(),
            };
            aiStreamSessionRef.current = sess;
          }

          let el = data.localCoords
            ? translateElement(data.element, sess.originX, sess.originY)
            : { ...data.element };

          // Keep text readable on dark chalkboard mode automatically
          if (el.type === 'text' && backgroundRef.current === 'dark' && el.color === '#0f172a') {
            el = { ...el, color: '#f8fafc' };
          }

          // Deduplicate by ID & enqueue into smooth 55ms live-drawing queue so user watches Desk AI sketch!
          if (elementsRef.current.some((existing) => existing.id === el.id)) return;
          aiOpQueueRef.current.push(el);
          if (!aiOpQueueTimerRef.current) {
            const drainNext = () => {
              const nextEl = aiOpQueueRef.current.shift();
              if (!nextEl) {
                aiOpQueueTimerRef.current = null;
                scheduleAutoSave(elementsRef.current);
                return;
              }
              if (!elementsRef.current.some((existing) => existing.id === nextEl.id)) {
                appendLiveElements([nextEl]);
                moveAiCursorToElement(nextEl, `Desk AI · ${nextEl.type}`);
              }
              aiOpQueueTimerRef.current = setTimeout(drainNext, 55);
            };
            drainNext();
          }
          return;
        }

        if (op === 'replace_all' && Array.isArray(data.elements)) {
          const next = data.elements;
          elementsRef.current = next;
          baseDirtyRef.current = true;
          setElements(next);
          if (activeBoardKey) {
            socketService.emit('board:sync', { boardId: activeBoardKey, elements: next });
          }
          scheduleAutoSave(next);
          toast.success('Reviewer Agent cleaned up board overlaps!');
          return;
        }

        if (op === 'move' && Array.isArray(data.elementIds)) {
          const moveSet = new Set(data.elementIds);
          const dx = Number(data.dx) || 0;
          const dy = Number(data.dy) || 0;
          const next = elementsRef.current.map((el) =>
            moveSet.has(el.id) ? translateElement(el, dx, dy) : el
          );
          elementsRef.current = next;
          baseDirtyRef.current = true;
          setElements(next);
          if (activeBoardKey) {
            socketService.emit('board:sync', { boardId: activeBoardKey, elements: next });
          }
          const movedSample = next.find((el) => moveSet.has(el.id));
          moveAiCursorToElement(movedSample, 'Desk AI moved');
          scheduleAutoSave(next);
          return;
        }

        if (op === 'update' && Array.isArray(data.updates)) {
          const patchMap = new Map(data.updates.map((u) => [u.id, u]));
          const next = elementsRef.current.map((el) => {
            const p = patchMap.get(el.id);
            return p ? { ...el, ...p } : el;
          });
          elementsRef.current = next;
          baseDirtyRef.current = true;
          setElements(next);
          if (activeBoardKey) {
            socketService.emit('board:sync', { boardId: activeBoardKey, elements: next });
          }
          const updatedSample = next.find((el) => patchMap.has(el.id));
          moveAiCursorToElement(updatedSample, 'Desk AI updated');
          scheduleAutoSave(next);
          return;
        }

        if (op === 'delete' && Array.isArray(data.elementIds)) {
          const rmSet = new Set(data.elementIds);
          const next = elementsRef.current.filter((el) => !rmSet.has(el.id));
          elementsRef.current = next;
          baseDirtyRef.current = true;
          selectedIdsRef.current = selectedIdsRef.current.filter((id) => !rmSet.has(id));
          setElements(next);
          setSelectedIds(selectedIdsRef.current);
          if (activeBoardKey) {
            socketService.emit('board:sync', { boardId: activeBoardKey, elements: next });
          }
          scheduleAutoSave(next);
          return;
        }

        if (op === 'sketch_done') {
          aiStreamSessionRef.current = null;
          scheduleAutoSave(elementsRef.current);
          return;
        }
        return;
      }

      if (eventName === 'board_stream_start') {
        const cam = cameraRef.current;
        const { width: viewW, height: viewH } = viewSizeRef.current;
        const ctx = canvasRef.current?.getContext('2d');
        const els = elementsRef.current || [];

        let originX = (viewW * 0.24 - cam.x) / (cam.zoom || 1);
        let originY = (viewH * 0.22 - cam.y) / (cam.zoom || 1);
        if (els.length > 0 && ctx) {
          const gb = getGroupBounds(els, ctx);
          originX = gb.maxX + 64;
          originY = gb.minY;
        }

        aiStreamSessionRef.current = {
          streamId: data.streamId,
          originX: Math.round(originX),
          originY: Math.round(originY),
          nodeCenters: new Map(),
        };

        if (data.title) {
          appendLiveElements([
            {
              id: createElementId(),
              type: 'text',
              x: Math.round(originX),
              y: Math.round(originY - 38),
              text: String(data.title).trim(),
              color: backgroundRef.current === 'dark' ? '#e0f2fe' : '#0f172a',
              size: 5,
              aiGenerated: true,
            },
          ]);
        }
        return;
      }

      if (eventName === 'board_stream_node') {
        const sess = aiStreamSessionRef.current;
        const node = data.node;
        if (!sess || !node) return;
        const nx = Math.round(sess.originX + (Number(node.x) || 0));
        const ny = Math.round(sess.originY + (Number(node.y) || 0));
        const nw = Math.round(Number(node.width) || 170);
        const nh = Math.round(Number(node.height) || 72);
        sess.nodeCenters.set(node.id, {
          cx: nx + nw / 2,
          cy: ny + nh / 2,
          x1: nx,
          y1: ny,
          x2: nx + nw,
          y2: ny + nh,
        });

        const batch = [];
        if (node.shape === 'sticky') {
          batch.push({
            id: createElementId(),
            type: 'sticky',
            x: nx,
            y: ny,
            text: String(node.label || '').trim(),
            color: '#0f172a',
            bgColor: node.bgColor || '#e0f2fe',
            size: 4,
            aiGenerated: true,
          });
        } else if (node.shape === 'text') {
          batch.push({
            id: createElementId(),
            type: 'text',
            x: nx,
            y: ny,
            text: String(node.label || '').trim(),
            color: backgroundRef.current === 'dark' && node.color === '#0f172a' ? '#ffffff' : node.color || '#2563eb',
            size: 4,
            aiGenerated: true,
          });
        } else {
          batch.push({
            id: createElementId(),
            type: node.shape === 'circle' ? 'circle' : 'rect',
            x1: nx,
            y1: ny,
            x2: nx + nw,
            y2: ny + nh,
            color: node.color || '#2563eb',
            size: 3,
            aiGenerated: true,
          });
          batch.push({
            id: createElementId(),
            type: 'text',
            x: nx + 14,
            y: ny + Math.max(12, Math.round(nh / 2 - 12)),
            text: String(node.label || '').trim(),
            color: backgroundRef.current === 'dark' ? '#f8fafc' : '#0f172a',
            size: 3,
            aiGenerated: true,
          });
        }
        appendLiveElements(batch);
        return;
      }

      if (eventName === 'board_stream_arrow') {
        const sess = aiStreamSessionRef.current;
        const arr = data.arrow;
        if (!sess || !arr) return;
        const from = sess.nodeCenters.get(arr.from);
        const to = sess.nodeCenters.get(arr.to);
        if (!from || !to) return;
        const angle = Math.atan2(to.cy - from.cy, to.cx - from.cx);
        const padFrom = Math.min((from.x2 - from.x1) / 2, (from.y2 - from.y1) / 2) + 6;
        const padTo = Math.min((to.x2 - to.x1) / 2, (to.y2 - to.y1) / 2) + 8;
        const x1 = Math.round(from.cx + Math.cos(angle) * padFrom);
        const y1 = Math.round(from.cy + Math.sin(angle) * padFrom);
        const x2 = Math.round(to.cx - Math.cos(angle) * padTo);
        const y2 = Math.round(to.cy - Math.sin(angle) * padTo);

        const batch = [
          {
            id: createElementId(),
            type: 'arrow',
            x1,
            y1,
            x2,
            y2,
            color: arr.color || '#6366f1',
            size: 3,
            aiGenerated: true,
          },
        ];
        if (arr.label) {
          batch.push({
            id: createElementId(),
            type: 'text',
            x: Math.round((x1 + x2) / 2 - 20),
            y: Math.round((y1 + y2) / 2 - 22),
            text: String(arr.label).trim(),
            color: arr.color || '#6366f1',
            size: 3,
            aiGenerated: true,
          });
        }
        appendLiveElements(batch);
        return;
      }

      if (eventName === 'board_stream_done') {
        aiStreamSessionRef.current = null;
        scheduleAutoSave(elementsRef.current);
      }
    },
    [activeBoardKey, handlePlaceSvgOnBoard, scheduleAutoSave, scheduleRender]
  );

  // Re-render canvas automatically whenever an async SVG diagram image finishes decoding
  useEffect(() => {
    const onSvgLoaded = () => {
      baseDirtyRef.current = true;
      scheduleRender();
    };
    svgLoadListeners.add(onSvgLoaded);
    return () => {
      svgLoadListeners.delete(onSvgLoaded);
    };
  }, [scheduleRender]);

  useEffect(
    () => () => {
      if (aiHighlightTimerRef.current) clearTimeout(aiHighlightTimerRef.current);
      if (aiCursorTimerRef.current) clearTimeout(aiCursorTimerRef.current);
      if (aiOpQueueTimerRef.current) clearTimeout(aiOpQueueTimerRef.current);
    },
    []
  );

  const inlineFontSize = Math.max(16, strokeSize * 5);
  const inlineTextColor = background === 'dark' && color === '#0f172a' ? '#ffffff' : color;
  const activeRemoteUsers = Object.values(remoteCursors);

  const selectTool = (nextTool) => {
    if (inlineEditor) commitInlineEditor(inlineEditor);
    setShapeMenuOpen(false);
    setColorPickerOpen(false);
    setTool(nextTool);
  };

  const inlineScreenPos = inlineEditor ? worldToScreen(inlineEditor.x, inlineEditor.y) : null;
  const currentZoom = cameraRef.current.zoom;
  void overlaySyncTick;

  return (
    <div
      ref={wrapperRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 w-screen h-screen overflow-hidden bg-white dark:bg-slate-950'
          : fullViewport
          ? 'relative w-full h-full rounded-3xl overflow-hidden border border-slate-200/80 dark:border-white/15 shadow-[0_14px_40px_rgba(15,23,42,0.10)] bg-white dark:bg-slate-950 select-none'
          : 'relative w-full h-[68vh] min-h-[520px] rounded-3xl overflow-hidden border border-slate-200/80 dark:border-white/15 shadow-[0_14px_40px_rgba(15,23,42,0.10)] bg-white dark:bg-slate-950 select-none'
      }
    >
      {/* Full-Width & Full-Height Infinite Canvas Layer */}
      <div ref={canvasHostRef} className="absolute inset-0 w-full h-full">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            if (shareMenuOpen) setShareMenuOpen(false);
            if (shapeMenuOpen) setShapeMenuOpen(false);
            if (colorPickerOpen) setColorPickerOpen(false);
            handlePointerDown(e);
          }}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDoubleClick={handleDoubleClick}
          className={`w-full h-full block touch-none ${
            isPanning
              ? 'cursor-grabbing'
              : tool === 'pan' || spaceDownRef.current
              ? 'cursor-grab'
              : !canEdit
              ? 'cursor-default'
              : tool === 'select'
              ? hoverCursor === 'grabbing'
                ? 'cursor-grabbing'
                : hoverCursor === 'grab'
                ? 'cursor-grab'
                : hoverCursor === 'pointer'
                ? 'cursor-pointer'
                : 'cursor-crosshair'
              : tool === 'text' || tool === 'sticky'
              ? 'cursor-text'
              : tool === 'laser'
              ? 'cursor-none'
              : 'cursor-crosshair'
          }`}
        />

        {/* Direct Inline Blinking-Cursor Text / Note Editor (Infinite World-Projected, NO Box!) */}
        {inlineEditor && inlineScreenPos && (
          <>
            {inlineSelectedText && activeBoardKey && (
              <div
                style={{
                  position: 'absolute',
                  left: `${Math.max(12, inlineScreenPos.x)}px`,
                  top: `${Math.max(12, inlineScreenPos.y - 38)}px`,
                  zIndex: 45,
                }}
                onMouseDown={(e) => e.preventDefault()}
              >
                <button
                  type="button"
                  onClick={() => {
                    const picked = inlineSelectedText;
                    const parent = inlineEditor.value || '';
                    const isWord = !/\s/.test(picked);
                    commitInlineEditor(inlineEditor);
                    aiOverlayRef.current?.askFocusedText(picked, {
                      parentText: parent,
                      source: isWord ? 'board_word' : 'board_sentence',
                    });
                  }}
                  className="px-3 py-1.5 rounded-full bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white text-xs font-bold shadow-lg flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FiZap size={12} />
                  <span>
                    Explain &ldquo;{inlineSelectedText.length > 26 ? `${inlineSelectedText.slice(0, 26)}…` : inlineSelectedText}&rdquo; Visually
                  </span>
                </button>
              </div>
            )}
            <textarea
              ref={inlineInputRef}
              className="board-inline-input"
              value={inlineEditor.value}
              onChange={(e) => {
                const ta = e.target;
                ta.style.height = 'auto';
                ta.style.height = `${ta.scrollHeight}px`;
                setInlineEditor((prev) => ({ ...prev, value: ta.value }));
              }}
              onSelect={(e) => {
                const ta = e.target;
                const s = ta.selectionStart;
                const end = ta.selectionEnd;
                const sub = s !== end ? String(ta.value.slice(s, end)).trim() : '';
                setInlineSelectedText(sub.slice(0, 240));
              }}
              onBlur={() => commitInlineEditor(inlineEditor)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                commitInlineEditor(inlineEditor);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                committedSessionRef.current = inlineEditor.sessionKey || null;
                setInlineEditor(null);
              }
            }}
            rows={Math.max(1, String(inlineEditor.value || '').split('\n').length)}
            spellCheck={false}
            placeholder=""
            style={{
              position: 'absolute',
              left: `${inlineScreenPos.x}px`,
              top: `${inlineScreenPos.y}px`,
              fontSize: `${(inlineEditor.type === 'sticky' ? 16 : inlineFontSize) * currentZoom}px`,
              lineHeight: 1.3,
              color: inlineTextColor,
              caretColor: inlineTextColor,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              boxShadow: 'none',
              borderRadius: 0,
              padding: 0,
              margin: 0,
              minWidth: '180px',
              width: `${Math.min(520, Math.max(180, (inlineEditor.value.length + 2) * 12 * currentZoom))}px`,
              maxWidth: '640px',
              resize: 'none',
              overflow: 'hidden',
              fontWeight: inlineEditor.type === 'sticky' ? 500 : 600,
              zIndex: 35,
            }}
            />
          </>
        )}

        {/* Remote Live Laser Pointers (Projected onto Infinite Canvas) */}
        {activeRemoteUsers.map((cur) => {
          const pos = worldToScreen(cur.x * LOGICAL_WIDTH, cur.y * LOGICAL_HEIGHT);
          return (
            <div
              key={cur.userId}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-20"
              style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
            >
              <div className="w-4 h-4 rounded-full bg-red-500 shadow-[0_0_16px_4px_rgba(239,68,68,0.85)] animate-ping absolute inset-0" />
              <div className="w-3.5 h-3.5 rounded-full bg-red-500 ring-2 ring-white relative" />
              <span className="mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-600 text-white whitespace-nowrap block shadow">
                {cur.username}
              </span>
            </div>
          );
        })}
      </div>

      {/* 1. TOP FLOATING BAR UPON THE BOARD (Crisp High-Readability Glass Overlay) */}
      <div className="absolute top-3 inset-x-3 z-30 pointer-events-none flex items-center justify-between gap-2">
        <div className="pointer-events-auto glass-overlay rounded-2xl px-3.5 py-2 flex items-center gap-2.5 min-w-0 max-w-md">
          <FiBookOpen size={17} className="text-slate-700 dark:text-slate-200 flex-shrink-0" />
          {!readOnly && isBoardOwner ? (
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                scheduleAutoSave(elements, background, allowEditing, e.target.value);
              }}
              className="board-inline-input text-sm sm:text-base font-bold text-slate-900 dark:text-white bg-transparent border-none outline-none focus:outline-none w-44 sm:w-56 truncate"
              style={{
                background: 'transparent',
                border: 'none',
                boxShadow: 'none',
              }}
              placeholder="Board title..."
            />
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                {title}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/15 text-sky-600 dark:text-sky-300">
                {allowEditing ? 'Collab' : 'Live View'}
              </span>
            </div>
          )}
        </div>

        {/* Right Controls Pill upon the Board: Avatars + Live Call + Share */}
        <div className="pointer-events-auto glass-overlay rounded-2xl px-2.5 py-1.5 flex items-center gap-2">
          <div className="hidden sm:flex items-center -space-x-1.5 pr-1">
            {currentUser && (
              <div
                className="w-7 h-7 rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-slate-900 shadow-sm"
                title={currentUser.displayName || currentUser.username}
              >
                {(currentUser.displayName || currentUser.username || 'U').charAt(0).toUpperCase()}
              </div>
            )}
            {activeRemoteUsers.slice(0, 2).map((u) => (
              <div
                key={u.userId}
                className="w-7 h-7 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-slate-900 shadow-sm"
                title={u.username}
              >
                {(u.username || 'P').charAt(0).toUpperCase()}
              </div>
            ))}
            {activeRemoteUsers.length > 2 && (
              <div className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-[10px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-slate-900 shadow-sm">
                +{activeRemoteUsers.length - 2}
              </div>
            )}
          </div>

          <BoardCallWidget
            boardId={activeBoardKey}
            boardTitle={title}
            isExternallyLive={isSharedLive || Boolean(roomId)}
            onBeforeCallStart={async () => {
              if (!activeBoardKey) return;
              try {
                await whiteboardService.saveBoard(activeBoardKey, {
                  title,
                  elements: elementsRef.current,
                  background: backgroundRef.current,
                  isPublic: true,
                  allowEditing: allowEditingRef.current,
                });
              } catch {
                // ignore if non-owner
              }
            }}
          />

          <div className="relative">
            <button
              type="button"
              onClick={() => setShareMenuOpen((o) => !o)}
              className="px-3 py-1.5 rounded-full bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-white/15 text-slate-900 dark:text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all"
              title="Share, save, export & board settings"
            >
              <FiShare size={13} />
              <span>Share</span>
            </button>

            {shareMenuOpen && (
              <div className="absolute right-0 mt-2 w-64 rounded-2xl glass-overlay p-3 shadow-2xl z-40 space-y-2.5">
                {onShareToggle && (
                  <button
                    type="button"
                    onClick={() => {
                      onShareToggle(activeBoardKey);
                      setShareMenuOpen(false);
                    }}
                    className={`w-full px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                      isSharedLive
                        ? 'bg-emerald-600 text-white'
                        : 'bg-gradient-to-r from-sky-500 to-blue-600 text-white'
                    }`}
                  >
                    <FiShare2 size={13} />
                    <span>{isSharedLive ? 'Stop Sharing to Stream' : 'Share Live to Stream'}</span>
                  </button>
                )}

                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      handleCopyShareLink();
                      setShareMenuOpen(false);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2"
                  >
                    <FiLink size={14} className="text-blue-600" />
                    <span>Copy Shareable Link</span>
                  </button>

                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        handleManualSave();
                        setShareMenuOpen(false);
                      }}
                      disabled={saving}
                      className="w-full px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2"
                    >
                      <FiSave size={14} className="text-sky-600" />
                      <span>{saving ? 'Saving...' : 'Save Board Now'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      handleExportPNG();
                      setShareMenuOpen(false);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2"
                  >
                    <FiDownload size={14} className="text-emerald-600" />
                    <span>Download PNG</span>
                  </button>

                  {!readOnly && isBoardOwner && (
                    <button
                      type="button"
                      onClick={handleToggleCollaborative}
                      className="w-full px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2"
                    >
                      {allowEditing ? (
                        <FiUnlock size={14} className="text-emerald-600" />
                      ) : (
                        <FiLock size={14} className="text-amber-600" />
                      )}
                      <span>{allowEditing ? 'Collaboration: On' : 'Presenter Only'}</span>
                    </button>
                  )}
                </div>

                {canEdit && (
                  <div className="pt-2 border-t border-slate-200 dark:border-white/10 space-y-2.5">
                    <div>
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        <span className="flex items-center gap-1">
                          <FiSliders size={11} /> Stroke Width
                        </span>
                        <span>{strokeSize}px</span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={16}
                        value={strokeSize}
                        onChange={(e) => setStrokeSize(Number(e.target.value))}
                        className="w-full accent-blue-600"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        handleClear();
                        setShareMenuOpen(false);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center gap-1.5"
                    >
                      <FiTrash2 size={13} />
                      <span>Clear Entire Board</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. TOP-LEFT FLOATING COLOR CHOOSER UPON THE BOARD (100% clear of Board Title & AI Circle!) */}
      {canEdit && (
        <div className="absolute top-[64px] left-3 z-30">
          <div className="pointer-events-auto">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl glass-overlay">
            <button
              type="button"
              onClick={() => setColorPickerOpen((o) => !o)}
              className="flex items-center gap-2 px-1 py-0.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 transition-all"
              title="Choose color or add colors to bottom dock"
            >
              <span
                className="w-5 h-5 rounded-full border border-slate-300 dark:border-white/30 shadow-sm flex-shrink-0"
                style={{ backgroundColor: color }}
              />
              <span className="text-xs font-bold text-slate-900 dark:text-white">Colors</span>
            </button>
            <button
              type="button"
              onClick={() => setColorPickerOpen((o) => !o)}
              className="p-1 rounded-lg bg-blue-600/15 hover:bg-blue-600 text-blue-600 hover:text-white transition-colors"
              title="Add custom color to bottom dock"
            >
              <FiPlus size={13} />
            </button>
          </div>

          {colorPickerOpen && (
            <div className="mt-2 w-64 rounded-2xl glass-overlay shadow-2xl p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Choose &amp; Add Color
                </span>
                <button
                  type="button"
                  onClick={() => setColorPickerOpen(false)}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300"
                >
                  <FiX size={13} />
                </button>
              </div>

              <div className="grid grid-cols-8 gap-1.5">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => handlePickColor(c)}
                    className={`w-6 h-6 rounded-full border transition-transform ${
                      color.toLowerCase() === c.toLowerCase()
                        ? 'ring-2 ring-offset-1 ring-blue-500 dark:ring-offset-slate-900 scale-110 border-white'
                        : 'border-slate-300 dark:border-white/25 hover:scale-110'
                    }`}
                    style={{ backgroundColor: c }}
                    title={c}
                  />
                ))}
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-white/10">
                <input
                  type="color"
                  value={pickerColor}
                  onChange={(e) => handlePickColor(e.target.value)}
                  className="w-8 h-8 rounded-xl cursor-pointer border-0 bg-transparent p-0 flex-shrink-0"
                  title="Pick any custom color"
                />
                <span className="text-[11px] font-mono font-bold text-slate-700 dark:text-slate-200 uppercase flex-1">
                  {pickerColor}
                </span>
                <button
                  type="button"
                  onClick={() => handleAddColorToDock(pickerColor)}
                  className="px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm transition-colors"
                >
                  <FiPlus size={12} />
                  <span>Add</span>
                </button>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-white/10">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Bottom Colors ({dockColors.length}/12)
                  </span>
                  <button
                    type="button"
                    onClick={handleResetDockColors}
                    className="text-[11px] font-semibold text-blue-600 dark:text-sky-400 hover:underline"
                  >
                    Reset
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {dockColors.map((c) => (
                    <div key={c} className="relative group inline-flex items-center">
                      <button
                        type="button"
                        onClick={() => handlePickColor(c)}
                        className="w-6 h-6 rounded-full border border-slate-300 dark:border-white/25 shadow-sm"
                        style={{ backgroundColor: c }}
                        title={c}
                      />
                      {dockColors.length > 2 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveColorFromDock(c)}
                          className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-slate-900 text-white text-[9px] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                          title="Remove from bottom dock"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
          </div>
        </div>
      )}

      {/* 2B. BOTTOM-LEFT ROUND DESK AI CIRCLE (opens full chat only on click, shrinks to circle on Ask AI) */}
      {activeBoardKey && (
        <div className="absolute bottom-16 md:bottom-[60px] left-3 z-40 pointer-events-none">
          <BoardAiOverlay
            ref={aiOverlayRef}
            boardId={activeBoardKey}
            selectedCount={selectedIds.length}
            canEdit={canEdit}
            captureBoardForAi={captureBoardForAi}
            onHighlightElements={handleHighlightElements}
            onBoardStreamEvent={handleAiBoardStreamEvent}
            onPinToBoard={handlePinAiToBoard}
            onDrawBoardDiagram={handleDrawAiDiagramOnBoard}
            onPlaceSvgOnBoard={handlePlaceSvgOnBoard}
          />
        </div>
      )}

      {/* 3. BOTTOM-LEFT INFINITE CANVAS ZOOM & PAN CONTROLS UPON THE BOARD */}
      <div className="hidden md:flex absolute bottom-3 left-3 z-30 items-center gap-1 px-2 py-1.5 rounded-2xl glass-overlay">
        <button
          type="button"
          onClick={() => handleZoomBy(0.85)}
          className="w-7 h-7 rounded-xl text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-white/10 font-bold text-sm flex items-center justify-center"
          title="Zoom out"
        >
          −
        </button>
        <button
          ref={zoomLabelRef}
          type="button"
          onClick={handleResetCamera}
          className="px-2 py-1 rounded-xl text-[11px] font-bold text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-white/10 min-w-[46px]"
          title="Reset zoom & center infinite board"
        >
          100%
        </button>
        <button
          type="button"
          onClick={() => handleZoomBy(1.18)}
          className="w-7 h-7 rounded-xl text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-white/10 font-bold text-sm flex items-center justify-center"
          title="Zoom in"
        >
          +
        </button>
      </div>

      {/* 4. BOTTOM FLOATING STACK UPON THE BOARD (Selection Pill + Marker Dock + Complete Feature Strip) */}
      {canEdit ? (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 max-w-[96%] flex flex-col items-center gap-1.5">
          {/* Word & 1-Sentence Visual Drill-Down Picker for Selected Board Text / Sticky Notes / Labeled Shapes */}
          {selectedIds.length > 0 && wordPickerOpen && (() => {
            const selTextEls = elements.filter(
              (el) => selectedIds.includes(el.id) && Boolean(el.text || el.label)
            );
            const combined = selTextEls.map((el) => String(el.text || el.label || '').trim()).join('\n').trim();
            if (!combined) return null;
            const sentences = combined
              .split(/(?<=[.!?])\s+|\n+/)
              .map((s) => s.trim())
              .filter((s) => s.length >= 2)
              .slice(0, 6);
            const words = Array.from(
              new Set(
                combined
                  .split(/\s+/)
                  .map((w) => w.replace(/^[,.;:!?()"'[\]]+|[,.;:!?()"'[\]]+$/g, '').trim())
                  .filter((w) => w.length >= 2)
              )
            ).slice(0, 24);
            return (
              <div className="max-w-xl rounded-2xl glass-overlay shadow-xl p-2.5 space-y-2 border border-sky-300/60 dark:border-sky-500/30">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1">
                    <FiZap size={11} className="text-sky-600" />
                    <span>Tap any 1 word or 1 sentence to explain visually</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setWordPickerOpen(false)}
                    className="p-0.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    <FiX size={12} />
                  </button>
                </div>

                {sentences.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {sentences.map((sent, i) => (
                      <button
                        key={`s_${i}`}
                        type="button"
                        onClick={() => {
                          setWordPickerOpen(false);
                          aiOverlayRef.current?.askFocusedText(sent, {
                            parentText: combined,
                            source: 'board_sentence',
                          });
                        }}
                        className="px-2.5 py-1 rounded-xl bg-sky-500/12 hover:bg-sky-600 hover:text-white text-sky-900 dark:text-sky-200 text-[11px] font-semibold text-left transition-colors max-w-full truncate"
                        title={`Explain sentence: ${sent}`}
                      >
                        &ldquo;{sent.length > 64 ? `${sent.slice(0, 64)}…` : sent}&rdquo;
                      </button>
                    ))}
                  </div>
                )}

                {words.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-200/70 dark:border-white/10">
                    {words.map((word) => (
                      <button
                        key={word}
                        type="button"
                        onClick={() => {
                          setWordPickerOpen(false);
                          aiOverlayRef.current?.askFocusedText(word, {
                            parentText: combined,
                            source: 'board_word',
                          });
                        }}
                        className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 hover:bg-blue-600 hover:text-white border border-slate-200 dark:border-white/15 text-slate-800 dark:text-slate-100 text-[11px] font-bold transition-colors"
                      >
                        {word}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Selection Quick-Action Pill */}
          {selectedIds.length > 0 && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full glass-overlay shadow-lg">
              {activeBoardKey && (
                <button
                  type="button"
                  onClick={() => aiOverlayRef.current?.askSelection()}
                  className="px-2.5 py-1 rounded-full bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm"
                  title="Ask Desk AI to explain the selected elements visually"
                >
                  <FiZap size={11} />
                  <span>Explain Visually</span>
                </button>
              )}
              {activeBoardKey &&
                elements.some(
                  (el) => selectedIds.includes(el.id) && Boolean(el.text || el.label)
                ) && (
                  <button
                    type="button"
                    onClick={() => setWordPickerOpen((v) => !v)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
                      wordPickerOpen
                        ? 'bg-indigo-600 text-white'
                        : 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/25'
                    }`}
                    title="Pick a single word or 1 sentence from the selected text to explain visually"
                  >
                    Pick Word / Sentence
                  </button>
                )}
              {elements.length > selectedIds.length && (
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="px-2.5 py-1 rounded-full text-[11px] font-bold text-blue-600 dark:text-sky-400 hover:bg-blue-500/10"
                >
                  Select All
                </button>
              )}
              <button
                type="button"
                onClick={handleDeleteSelected}
                className="px-2.5 py-1 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm"
                title="Delete selected elements (Delete / Backspace)"
              >
                <FiTrash2 size={12} />
                <span>Delete ({selectedIds.length})</span>
              </button>
            </div>
          )}

          {/* Shape Sub-Picker Popover right above Shapes icon */}
          {shapeMenuOpen && (
            <div className="inline-flex items-center gap-1 px-2 py-1.5 rounded-2xl glass-overlay shadow-xl">
              {SHAPE_TOOLS.map((sh) => {
                const Icon = sh.icon;
                const active = tool === sh.id;
                return (
                  <button
                    key={sh.id}
                    type="button"
                    onClick={() => {
                      setActiveShape(sh.id);
                      selectTool(sh.id);
                    }}
                    className={`p-2 rounded-xl transition-all ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                    title={sh.label}
                  >
                    <Icon size={16} />
                  </button>
                );
              })}
            </div>
          )}

          {/* Row 1: Main Showcase Marker & Tool Dock */}
          <div className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-2xl glass-overlay overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => selectTool('select')}
              className={`p-2 rounded-xl transition-all flex-shrink-0 ${
                tool === 'select'
                  ? 'bg-blue-600/15 text-blue-600 dark:text-sky-400 ring-1 ring-blue-500/40'
                  : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
              title="Select / Move / Multi-Select"
            >
              <SelectArrowIcon />
            </button>

            <button
              type="button"
              onClick={() => selectTool('pan')}
              className={`p-2 rounded-xl transition-all flex-shrink-0 ${
                tool === 'pan'
                  ? 'bg-blue-600/15 text-blue-600 dark:text-sky-400 ring-1 ring-blue-500/40'
                  : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
              title="Pan Infinite Board (or hold Space + drag / scroll)"
            >
              <FiMove size={17} />
            </button>

            <button
              type="button"
              onClick={() => selectTool('pen')}
              className={`p-2 rounded-xl transition-all flex-shrink-0 ${
                tool === 'pen'
                  ? 'bg-blue-600/15 text-blue-600 dark:text-sky-400 ring-1 ring-blue-500/40'
                  : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
              title="Pen"
            >
              <PenPencilIcon />
            </button>

            <button
              type="button"
              onClick={() => selectTool('highlighter')}
              className={`p-2 rounded-xl transition-all flex-shrink-0 ${
                tool === 'highlighter'
                  ? 'bg-blue-600/15 text-blue-600 dark:text-sky-400 ring-1 ring-blue-500/40'
                  : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
              title="Highlighter"
            >
              <MarkerHighlighterIcon />
            </button>

            <button
              type="button"
              onClick={() => {
                if (SHAPE_IDS.has(tool)) {
                  setShapeMenuOpen((o) => !o);
                } else {
                  if (inlineEditor) commitInlineEditor(inlineEditor);
                  setTool(activeShape);
                  setShapeMenuOpen(true);
                }
              }}
              className={`p-2 rounded-xl transition-all flex-shrink-0 ${
                SHAPE_IDS.has(tool)
                  ? 'bg-blue-600/15 text-blue-600 dark:text-sky-400 ring-1 ring-blue-500/40'
                  : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
              title="Shapes (Rectangle, Circle, Triangle, Line, Arrow)"
            >
              <ShapesOverlapIcon />
            </button>

            <button
              type="button"
              onClick={() => selectTool('text')}
              className={`p-2 rounded-xl transition-all flex-shrink-0 ${
                tool === 'text'
                  ? 'bg-blue-600/15 text-blue-600 dark:text-sky-400 ring-1 ring-blue-500/40'
                  : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
              title="Text (click anywhere to type)"
            >
              <SerifTIcon />
            </button>

            <button
              type="button"
              onClick={() => selectTool('sticky')}
              className={`p-2 rounded-xl transition-all flex-shrink-0 ${
                tool === 'sticky'
                  ? 'bg-blue-600/15 text-blue-600 dark:text-sky-400 ring-1 ring-blue-500/40'
                  : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
              title="Note (click anywhere to type)"
            >
              <StickyNoteIcon />
            </button>

            <button
              type="button"
              onClick={() => selectTool('laser')}
              className={`p-2 rounded-xl transition-all flex-shrink-0 ${
                tool === 'laser'
                  ? 'bg-rose-500/15 text-rose-600 ring-1 ring-rose-500/40'
                  : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
              title="Live Laser Pointer"
            >
              <SparkleLaserIcon />
            </button>

            <button
              type="button"
              onClick={() => selectTool('eraser')}
              className={`p-2 rounded-xl transition-all flex-shrink-0 ${
                tool === 'eraser'
                  ? 'bg-blue-600/15 text-blue-600 dark:text-sky-400 ring-1 ring-blue-500/40'
                  : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
              title="Eraser"
            >
              <BlockEraserIcon />
            </button>

            <div className="w-px h-6 bg-slate-200 dark:bg-white/15 mx-1 flex-shrink-0" />

            {/* Larger Customizable 2-Row Color Column */}
            <div className="grid grid-rows-2 grid-flow-col gap-1.5 px-1.5 py-0.5 flex-shrink-0">
              {dockColors.map((c) => {
                const selected = color.toLowerCase() === c.toLowerCase();
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => handlePickColor(c)}
                    className={`w-5 h-5 rounded-full border transition-transform ${
                      selected
                        ? 'ring-2 ring-offset-1 ring-blue-500 dark:ring-offset-slate-900 scale-110 border-white'
                        : 'border-slate-300 dark:border-white/25 hover:scale-110'
                    }`}
                    style={{ backgroundColor: c }}
                    title={c}
                  />
                );
              })}
            </div>

            <div className="w-px h-6 bg-slate-200 dark:bg-white/15 mx-1 flex-shrink-0" />

            <button
              type="button"
              onClick={handleUndo}
              disabled={elements.length === 0}
              className="p-2 rounded-xl text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-35 transition-all flex-shrink-0"
              title="Undo"
            >
              <UndoCurveIcon />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              className="p-2 rounded-xl text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-35 transition-all flex-shrink-0"
              title="Redo"
            >
              <RedoCurveIcon />
            </button>

            <div className="w-px h-6 bg-slate-200 dark:bg-white/15 mx-1 flex-shrink-0" />

            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/10 dark:hover:bg-white/20 border border-slate-200 dark:border-white/15 text-slate-900 dark:text-white text-xs font-bold whitespace-nowrap transition-all flex-shrink-0"
              title={isFullscreen ? 'Exit Full View (Esc)' : 'Expand Full View'}
            >
              {isFullscreen ? 'Exit Full' : 'Full View'}
            </button>
          </div>

          {/* Row 2: Compact Feature Controls Strip Floating Right Upon the Board */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-2xl glass-overlay overflow-x-auto max-w-full">
            <div className="flex items-center gap-1 pr-2 border-r border-slate-200 dark:border-white/15 flex-shrink-0">
              {SHAPE_TOOLS.map((sh) => {
                const Icon = sh.icon;
                const active = tool === sh.id;
                return (
                  <button
                    key={sh.id}
                    type="button"
                    onClick={() => {
                      setActiveShape(sh.id);
                      selectTool(sh.id);
                    }}
                    className={`p-1.5 rounded-lg transition-all ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                    title={sh.label}
                  >
                    <Icon size={14} />
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 pr-2 border-r border-slate-200 dark:border-white/15 flex-shrink-0">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 w-7">
                {strokeSize}px
              </span>
              <input
                type="range"
                min={2}
                max={16}
                value={strokeSize}
                onChange={(e) => setStrokeSize(Number(e.target.value))}
                className="w-16 accent-blue-600"
                title="Stroke width"
              />
            </div>

            <div className="flex items-center gap-1 pr-2 border-r border-slate-200 dark:border-white/15 flex-shrink-0">
              {BACKGROUNDS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => handleChangeBackground(b.id)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all ${
                    background === b.id
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 flex-shrink-0">
              {elements.length > 0 && (
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="px-2 py-1 rounded-lg text-[11px] font-bold text-blue-600 dark:text-sky-400 hover:bg-blue-500/10"
                >
                  Select All
                </button>
              )}

              {onShareToggle && (
                <button
                  type="button"
                  onClick={() => onShareToggle(activeBoardKey)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
                    isSharedLive ? 'bg-emerald-600 text-white' : 'bg-blue-600 text-white'
                  }`}
                >
                  <FiShare2 size={12} />
                  <span>{isSharedLive ? 'Sharing' : 'Stream'}</span>
                </button>
              )}

              {!readOnly && isBoardOwner && (
                <button
                  type="button"
                  onClick={handleToggleCollaborative}
                  className="px-2 py-1 rounded-lg text-[11px] font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-1"
                >
                  {allowEditing ? (
                    <FiUnlock size={12} className="text-emerald-600" />
                  ) : (
                    <FiLock size={12} className="text-amber-600" />
                  )}
                  <span>{allowEditing ? 'Collab' : 'Host'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleManualSave}
                disabled={saving}
                className="px-2 py-1 rounded-lg text-[11px] font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-1"
                title="Save board"
              >
                <FiSave size={12} />
                <span>{saving ? '...' : 'Save'}</span>
              </button>

              <button
                type="button"
                onClick={handleCopyShareLink}
                className="px-2 py-1 rounded-lg text-[11px] font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-1"
                title="Copy share link"
              >
                <FiLink size={12} />
                <span>Link</span>
              </button>

              <button
                type="button"
                onClick={handleExportPNG}
                className="px-2 py-1 rounded-lg text-[11px] font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-1"
                title="Download PNG"
              >
                <FiDownload size={12} />
                <span>PNG</span>
              </button>

              <button
                type="button"
                onClick={handleClear}
                className="px-2 py-1 rounded-lg text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-1"
                title="Clear entire board"
              >
                <FiTrash2 size={12} />
                <span>Clear</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="absolute bottom-3 right-3 z-30 flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="px-3.5 py-1.5 rounded-xl glass-overlay text-slate-900 dark:text-white text-xs font-bold shadow-md transition-all"
          >
            {isFullscreen ? 'Exit Full' : 'Full View'}
          </button>
        </div>
      )}
    </div>
  );
}
