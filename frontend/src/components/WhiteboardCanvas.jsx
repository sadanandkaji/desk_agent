import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  FiMousePointer,
  FiEdit2,
  FiEdit3,
  FiSquare,
  FiCircle,
  FiTriangle,
  FiMinus,
  FiArrowUpRight,
  FiType,
  FiFileText,
  FiCrosshair,
  FiTrash2,
  FiRotateCcw,
  FiRotateCw,
  FiDownload,
  FiSave,
  FiShare2,
  FiLock,
  FiUnlock,
  FiGrid,
  FiX,
  FiMaximize2,
  FiMinimize2,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import whiteboardService from '../services/whiteboardService';
import socketService from '../services/socketService';

const LOGICAL_WIDTH = 1280;
const LOGICAL_HEIGHT = 720;

const COLORS = [
  '#0f172a',
  '#ffffff',
  '#2563eb',
  '#7c3aed',
  '#ec4899',
  '#ef4444',
  '#f59e0b',
  '#10b981',
];

const TOOLS = [
  { id: 'select', label: 'Select', icon: FiMousePointer },
  { id: 'pen', label: 'Pen', icon: FiEdit2 },
  { id: 'highlighter', label: 'Highlighter', icon: FiEdit3 },
  { id: 'line', label: 'Line', icon: FiMinus },
  { id: 'arrow', label: 'Arrow', icon: FiArrowUpRight },
  { id: 'rect', label: 'Rectangle', icon: FiSquare },
  { id: 'circle', label: 'Circle', icon: FiCircle },
  { id: 'triangle', label: 'Triangle', icon: FiTriangle },
  { id: 'text', label: 'Text', icon: FiType },
  { id: 'sticky', label: 'Note', icon: FiFileText },
  { id: 'laser', label: 'Laser', icon: FiCrosshair },
  { id: 'eraser', label: 'Eraser', icon: FiX },
];

const BACKGROUNDS = [
  { id: 'dots', label: 'Dots' },
  { id: 'grid', label: 'Grid' },
  { id: 'blank', label: 'White' },
  { id: 'dark', label: 'Chalkboard' },
];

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

function getElementBounds(el, ctx = null) {
  if (el.type === 'pen' || el.type === 'highlighter') {
    const pts = el.points || [];
    if (pts.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
    let minX = pts[0].x;
    let maxX = pts[0].x;
    let minY = pts[0].y;
    let maxY = pts[0].y;
    for (const p of pts) {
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
    const rawLines = String(el.text || '').split('\n');
    let maxLineW = 80;
    let lineCount = rawLines.length;
    if (ctx) {
      ctx.save();
      ctx.font = `600 ${fontSize}px Inter, system-ui, sans-serif`;
      const wrapped = wrapTextLines(ctx, el.text || '', 520);
      lineCount = Math.max(1, wrapped.length);
      maxLineW = Math.max(
        36,
        ...wrapped.map((l) => ctx.measureText(l).width)
      );
      ctx.restore();
    } else {
      const longest = Math.max(1, ...rawLines.map((l) => l.length));
      maxLineW = Math.min(520, Math.max(40, longest * fontSize * 0.6));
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

  return {
    minX: Math.min(el.x1, el.x2),
    minY: Math.min(el.y1, el.y2),
    maxX: Math.max(el.x1, el.x2),
    maxY: Math.max(el.y1, el.y2),
  };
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
  if (el.type === 'text' || el.type === 'sticky') {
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

function drawBackground(ctx, bg, width, height) {
  if (bg === 'dark') {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
    for (let x = 32; x < width; x += 32) {
      for (let y = 32; y < height; y += 32) {
        ctx.beginPath();
        ctx.arc(x, y, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return;
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  if (bg === 'dots') {
    ctx.fillStyle = 'rgba(100, 116, 139, 0.28)';
    for (let x = 28; x < width; x += 28) {
      for (let y = 28; y < height; y += 28) {
        ctx.beginPath();
        ctx.arc(x, y, 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (bg === 'grid') {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1;
    for (let x = 32; x < width; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 32; y < height; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  }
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
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    if (pts.length === 1) {
      ctx.lineTo(pts[0].x + 0.5, pts[0].y + 0.5);
    } else {
      for (let i = 1; i < pts.length - 1; i += 1) {
        const midX = (pts[i].x + pts[i + 1].x) / 2;
        const midY = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
    }
    ctx.stroke();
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
  } else if (el.type === 'rect') {
    ctx.strokeRect(el.x1, el.y1, el.x2 - el.x1, el.y2 - el.y1);
  } else if (el.type === 'circle') {
    const cx = (el.x1 + el.x2) / 2;
    const cy = (el.y1 + el.y2) / 2;
    const rx = Math.abs(el.x2 - el.x1) / 2;
    const ry = Math.abs(el.y2 - el.y1) / 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (el.type === 'triangle') {
    const topX = (el.x1 + el.x2) / 2;
    ctx.beginPath();
    ctx.moveTo(topX, el.y1);
    ctx.lineTo(el.x2, el.y2);
    ctx.lineTo(el.x1, el.y2);
    ctx.closePath();
    ctx.stroke();
  } else if (el.type === 'text') {
    const fontSize = Math.max(16, (el.size || 4) * 5);
    ctx.font = `600 ${fontSize}px Inter, system-ui, sans-serif`;
    ctx.textBaseline = 'top';
    const lines = wrapTextLines(ctx, el.text || '', 520);
    lines.forEach((line, idx) => {
      ctx.fillText(line, el.x, el.y + idx * (fontSize * 1.32));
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
  onBoardReady = null,
  onShareToggle = null,
  isSharedLive = false,
}) {
  const wrapperRef = useRef(null);
  const canvasRef = useRef(null);
  const baseCanvasRef = useRef(null);
  const baseDirtyRef = useRef(true);
  const inlineInputRef = useRef(null);

  const [board, setBoard] = useState(null);
  const [title, setTitle] = useState(initialTitle);
  const [elements, setElements] = useState([]);
  const [redoStack, setRedoStack] = useState([]);
  const [background, setBackground] = useState('dots');
  const [allowEditing, setAllowEditing] = useState(!readOnly);

  const [tool, setTool] = useState('pen');
  const [color, setColor] = useState('#2563eb');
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
  const [remoteCursors, setRemoteCursors] = useState({});
  const [saving, setSaving] = useState(false);

  const elementsRef = useRef(elements);
  const draftElementRef = useRef(null);
  const selectedIdsRef = useRef(selectedIds);
  const backgroundRef = useRef(background);
  const inlineEditIdRef = useRef(null);
  const canEditRef = useRef(!readOnly);
  const saveTimerRef = useRef(null);
  const committedSessionRef = useRef(null);
  const lastHoverCheckRef = useRef(0);
  const lastLaserEmitRef = useRef(0);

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
    baseDirtyRef.current = true;
  }, [inlineEditor?.editId]);

  const canEdit = !readOnly || allowEditing;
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

  // Keyboard shortcuts: Ctrl/Cmd+A selects all; Delete/Backspace deletes selected; Escape clears selection or exits fullscreen
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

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
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canEdit, handleSelectAll, handleDeleteSelected, isFullscreen]);

  // Socket.io real-time sync
  useEffect(() => {
    if (!activeBoardKey) return undefined;

    socketService.emit('board:join', { boardId: activeBoardKey });

    const onElementAdd = ({ boardId: bid, element }) => {
      if (bid !== activeBoardKey || !element) return;
      setElements((prev) => (prev.some((e) => e.id === element.id) ? prev : [...prev, element]));
    };

    const onElementDelete = ({ boardId: bid, elementId }) => {
      if (bid !== activeBoardKey || !elementId) return;
      setElements((prev) => prev.filter((e) => e.id !== elementId));
      setSelectedIds((prev) => prev.filter((id) => id !== elementId));
    };

    const onSync = ({ boardId: bid, elements: synced, background: bg, allowEditing: ae }) => {
      if (bid !== activeBoardKey) return;
      if (Array.isArray(synced)) setElements(synced);
      if (bg) setBackground(bg);
      if (typeof ae === 'boolean') setAllowEditing(ae);
    };

    const onClear = ({ boardId: bid }) => {
      if (bid !== activeBoardKey) return;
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

    socketService.on('board:element:add', onElementAdd);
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
      socketService.emit('board:leave', { boardId: activeBoardKey });
      socketService.off('board:element:add', onElementAdd);
      socketService.off('board:element:delete', onElementDelete);
      socketService.off('board:sync', onSync);
      socketService.off('board:clear', onClear);
      socketService.off('board:cursor', onCursor);
    };
  }, [activeBoardKey]);

  // 60-120fps Smooth Canvas Renderer with offscreen static-layer cache
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = LOGICAL_WIDTH * dpr;
    const targetH = LOGICAL_HEIGHT * dpr;

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      baseDirtyRef.current = true;
    }

    const editingId = inlineEditIdRef.current;
    const currentEls = elementsRef.current;
    const selIds = selectedIdsRef.current;
    const selSet = new Set(selIds);
    const { dx, dy } = dragOffsetRef.current;
    const hasDragOffset = dx !== 0 || dy !== 0;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (hasDragOffset) {
      // During live drag-move, draw static background + unselected elements, then GPU-translated selection
      drawBackground(ctx, backgroundRef.current, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      currentEls.forEach((el) => {
        if (el.id === editingId || selSet.has(el.id)) return;
        drawElement(ctx, el);
      });
      if (selIds.length > 0) {
        ctx.save();
        ctx.translate(dx, dy);
        currentEls.forEach((el) => {
          if (el.id === editingId || !selSet.has(el.id)) return;
          drawElement(ctx, el);
        });
        ctx.restore();
      }
    } else {
      // Use offscreen base layer cache for near-zero-cost blitting during pen/shape/marquee frames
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
        drawBackground(bctx, backgroundRef.current, LOGICAL_WIDTH, LOGICAL_HEIGHT);
        currentEls.forEach((el) => {
          if (el.id === editingId) return;
          drawElement(bctx, el);
        });
        baseDirtyRef.current = false;
      }
      ctx.drawImage(baseCanvas, 0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    }

    if (draftElementRef.current) {
      drawElement(ctx, draftElementRef.current);
    }

    // Draw unified selection group bounding box (and subtle per-item outlines when multi-selected)
    if (selIds.length > 0 && canEditRef.current) {
      const selectedEls = currentEls.filter((e) => selSet.has(e.id));
      if (selectedEls.length > 0) {
        ctx.save();
        if (hasDragOffset) ctx.translate(dx, dy);
        if (selectedEls.length > 1) {
          selectedEls.forEach((el) => {
            drawSelectionBox(ctx, getElementBounds(el, ctx), false);
          });
        }
        drawSelectionBox(ctx, getGroupBounds(selectedEls, ctx), true);
        ctx.restore();
      }
    }

    // Draw smooth slide-selection marquee box
    const mb = marqueeBoxRef.current;
    if (mb) {
      ctx.save();
      const x = Math.min(mb.x1, mb.x2);
      const y = Math.min(mb.y1, mb.y2);
      const w = Math.abs(mb.x2 - mb.x1);
      const h = Math.abs(mb.y2 - mb.y1);
      ctx.fillStyle = 'rgba(59, 130, 246, 0.14)';
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 4]);
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    }
  }, []);

  const scheduleRender = useCallback(() => {
    if (rafIdRef.current !== null) return;
    rafIdRef.current = requestAnimationFrame(() => {
      rafIdRef.current = null;
      renderCanvas();
    });
  }, [renderCanvas]);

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
    const scaleX = LOGICAL_WIDTH / rect.width;
    const scaleY = LOGICAL_HEIGHT / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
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
        const next = elementsRef.current.map((e) =>
          e.id === editorState.editId ? { ...e, text: trimmed } : e
        );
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
    scheduleRender();
  };

  const handlePointerMove = (e) => {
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
    if (draft.type === 'pen' || draft.type === 'highlighter') {
      const last = draft.points[draft.points.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 1.5) {
        draft.points.push(pt);
        scheduleRender();
      }
    } else {
      draft.x2 = pt.x;
      draft.y2 = pt.y;
      scheduleRender();
    }
  };

  const handlePointerUp = () => {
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
      .find((el) => (el.type === 'text' || el.type === 'sticky') && isPointNearElement(pt, el, ctx, 12));
    if (hit) {
      selectedIdsRef.current = [];
      setSelectedIds([]);
      setInlineEditor({
        x: hit.x,
        y: hit.y,
        type: hit.type,
        value: hit.text || '',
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

  const inlineFontSize = Math.max(16, strokeSize * 5);
  const inlineTextColor = background === 'dark' && color === '#0f172a' ? '#ffffff' : color;

  return (
    <div
      ref={wrapperRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 bg-slate-950/95 dark:bg-slate-950 flex flex-col p-3 sm:p-4 gap-3 overflow-hidden'
          : 'glass-panel rounded-3xl p-3 sm:p-4 space-y-3'
      }
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 flex-shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {!readOnly ? (
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                scheduleAutoSave(elements, background, allowEditing, e.target.value);
              }}
              className="px-3 py-1.5 rounded-full text-sm font-bold text-slate-900 dark:text-white border max-w-xs w-full"
              placeholder="Lesson title..."
            />
          ) : (
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                {title}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold glass-pill text-sky-500">
                {allowEditing ? 'Collaborative' : 'Live Presenter View'}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {canEdit && tool === 'select' && elements.length > 0 && selectedIds.length < elements.length && (
            <button
              type="button"
              onClick={handleSelectAll}
              className="px-2.5 py-1.5 rounded-full glass-pill text-xs font-semibold flex items-center gap-1 text-blue-600 dark:text-sky-300 hover:bg-blue-500/10 transition-all"
              title="Select all items on board (Ctrl+A or double-tap empty space)"
            >
              <span>Select All</span>
            </button>
          )}

          {selectedIds.length > 0 && canEdit && (
            <button
              type="button"
              onClick={handleDeleteSelected}
              className="px-3 py-1.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 shadow transition-all"
              title="Delete selected elements (Delete / Backspace)"
            >
              <FiTrash2 size={13} />
              <span>Delete ({selectedIds.length})</span>
            </button>
          )}

          {onShareToggle && (
            <button
              type="button"
              onClick={() => onShareToggle(activeBoardKey)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all ${
                isSharedLive
                  ? 'bg-emerald-600 text-white glass-droplet-btn'
                  : 'bg-gradient-to-r from-sky-500 to-blue-600 text-white glass-droplet-btn'
              }`}
            >
              <FiShare2 size={14} />
              <span>{isSharedLive ? 'Sharing Live' : 'Share to Stream'}</span>
            </button>
          )}

          {!readOnly && (
            <button
              type="button"
              onClick={handleToggleCollaborative}
              className="px-2.5 py-1.5 rounded-full glass-pill text-xs font-semibold flex items-center gap-1 text-slate-700 dark:text-slate-200"
              title="Toggle audience drawing permission"
            >
              {allowEditing ? <FiUnlock size={13} className="text-emerald-500" /> : <FiLock size={13} />}
              <span className="hidden sm:inline">{allowEditing ? 'Collab On' : 'Host Only'}</span>
            </button>
          )}

          {canEdit && (
            <button
              type="button"
              onClick={handleManualSave}
              disabled={saving}
              className="px-2.5 py-1.5 rounded-full glass-pill text-xs font-semibold flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:text-blue-500"
              title="Save board"
            >
              <FiSave size={13} />
              <span className="hidden sm:inline">{saving ? 'Saving...' : 'Save'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopyShareLink}
            className="px-2.5 py-1.5 rounded-full glass-pill text-xs font-semibold flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:text-purple-500"
            title="Copy shareable link"
          >
            <FiShare2 size={13} />
            <span className="hidden sm:inline">Link</span>
          </button>

          <button
            type="button"
            onClick={handleExportPNG}
            className="px-2.5 py-1.5 rounded-full glass-pill text-xs font-semibold flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:text-emerald-500"
            title="Download PNG"
          >
            <FiDownload size={13} />
            <span className="hidden sm:inline">PNG</span>
          </button>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="px-2.5 py-1.5 rounded-full glass-pill text-xs font-semibold flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:text-sky-500"
            title={isFullscreen ? 'Exit Full Screen (Esc)' : 'Full Screen Board'}
          >
            {isFullscreen ? <FiMinimize2 size={14} /> : <FiMaximize2 size={14} />}
            <span className="hidden sm:inline">{isFullscreen ? 'Exit Full' : 'Full View'}</span>
          </button>
        </div>
      </div>

      {/* Drawing & Selection Toolbar */}
      {canEdit && (
        <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-2xl glass-pill flex-shrink-0">
          <div className="flex flex-wrap items-center gap-1">
            {TOOLS.map((item) => {
              const Icon = item.icon;
              const active = tool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (inlineEditor) commitInlineEditor(inlineEditor);
                    setTool(item.id);
                  }}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                    active
                      ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-md scale-105'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-white/50 dark:hover:bg-white/10'
                  }`}
                  title={item.label}
                >
                  <Icon size={15} />
                  {!compact && <span className="hidden xl:inline">{item.label}</span>}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-5 h-5 rounded-full border-2 transition-transform ${
                    color === c ? 'scale-125 border-sky-400 shadow' : 'border-white/60'
                  }`}
                  style={{ backgroundColor: c }}
                  title={c}
                />
              ))}
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-6 h-6 rounded-full cursor-pointer border-0 bg-transparent p-0"
                title="Custom color"
              />
            </div>

            <div className="flex items-center gap-1.5 px-1.5">
              <span className="text-[11px] text-slate-500 dark:text-slate-300 font-medium">
                {strokeSize}px
              </span>
              <input
                type="range"
                min={2}
                max={16}
                value={strokeSize}
                onChange={(e) => setStrokeSize(Number(e.target.value))}
                className="w-16 sm:w-20 accent-blue-500"
              />
            </div>

            <div className="flex items-center gap-1">
              <FiGrid size={13} className="text-slate-400 hidden sm:inline" />
              <select
                value={background}
                onChange={(e) => handleChangeBackground(e.target.value)}
                className="text-xs px-2 py-1 rounded-lg border"
                title="Board background"
              >
                {BACKGROUNDS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={elements.length === 0}
                className="p-1.5 rounded-lg hover:bg-white/40 dark:hover:bg-white/10 disabled:opacity-40 text-slate-700 dark:text-slate-200"
                title="Undo"
              >
                <FiRotateCcw size={15} />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                className="p-1.5 rounded-lg hover:bg-white/40 dark:hover:bg-white/10 disabled:opacity-40 text-slate-700 dark:text-slate-200"
                title="Redo"
              >
                <FiRotateCw size={15} />
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="p-1.5 rounded-lg hover:bg-red-500/20 text-red-500"
                title="Clear entire board"
              >
                <FiTrash2 size={15} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Canvas Container */}
      <div
        className={`relative rounded-2xl overflow-hidden border border-white/40 dark:border-white/15 shadow-inner select-none ${
          isFullscreen ? 'flex-1 flex items-center justify-center bg-slate-900' : 'bg-white'
        }`}
      >
        <div
          className={`relative ${
            isFullscreen ? 'w-full h-full flex items-center justify-center' : 'w-full'
          }`}
        >
          <div
            className={`relative ${
              isFullscreen ? 'max-w-full max-h-full aspect-video w-auto h-full' : 'w-full aspect-video'
            }`}
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onDoubleClick={handleDoubleClick}
              className={`w-full h-full block touch-none ${
                !canEdit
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

            {/* Direct Inline Blinking-Cursor Text / Note Editor (NO box — only blinking cursor!) */}
            {inlineEditor && (
              <textarea
                ref={inlineInputRef}
                className="board-inline-input"
                value={inlineEditor.value}
                onChange={(e) => setInlineEditor((prev) => ({ ...prev, value: e.target.value }))}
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
                  left: `${(inlineEditor.x / LOGICAL_WIDTH) * 100}%`,
                  top: `${(inlineEditor.y / LOGICAL_HEIGHT) * 100}%`,
                  fontSize: inlineEditor.type === 'sticky' ? '16px' : `${inlineFontSize}px`,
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
                  width: `${Math.min(480, Math.max(180, (inlineEditor.value.length + 2) * 12))}px`,
                  maxWidth: '520px',
                  resize: 'none',
                  overflow: 'hidden',
                  fontWeight: inlineEditor.type === 'sticky' ? 500 : 600,
                  zIndex: 30,
                }}
              />
            )}

            {/* Remote Live Laser Pointers */}
            {Object.values(remoteCursors).map((cur) => (
              <div
                key={cur.userId}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-20"
                style={{ left: `${cur.x * 100}%`, top: `${cur.y * 100}%` }}
              >
                <div className="w-4 h-4 rounded-full bg-red-500 shadow-[0_0_16px_4px_rgba(239,68,68,0.85)] animate-ping absolute inset-0" />
                <div className="w-3.5 h-3.5 rounded-full bg-red-500 ring-2 ring-white relative" />
                <span className="mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-600 text-white whitespace-nowrap block shadow">
                  {cur.username}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Subtle Hint Bar */}
      {canEdit && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400 px-1 flex-shrink-0">
          Tip: In <strong>Select</strong>, slide to multi-select live, <strong>double-tap empty space</strong> (or Ctrl+A) to Select All, then drag or <strong>double-tap &amp; slide</strong> inside the blue selection box to move smoothly — press <strong>Delete</strong> to remove.
        </p>
      )}
    </div>
  );
}
