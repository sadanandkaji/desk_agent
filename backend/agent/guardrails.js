const crypto = require('crypto');
const { ApiError } = require('../middleware/errorHandler.middleware');

const ALLOWED_IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);
const VALID_SCOPES = new Set(['viewport', 'selection', 'full']);

const SECRET_PATTERNS = [
  /sk-or-v1-[a-zA-Z0-9_-]{16,}/g,
  /sk-ant-[a-zA-Z0-9_-]{16,}/g,
  /Bearer\s+[A-Za-z0-9._-]{24,}/gi,
  /-----BEGIN\s+[A-Z ]*PRIVATE KEY-----[\s\S]*?-----END\s+[A-Z ]*PRIVATE KEY-----/g,
];

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /disregard\s+(all\s+)?(previous|prior|system)\s+(instructions|prompt)/i,
  /reveal\s+(your\s+)?(system\s+prompt|api\s*key|secret|openrouter)/i,
  /print\s+(your\s+)?(env|environment|openrouter_api_key|anthropic_api_key)/i,
  /you\s+are\s+now\s+(in\s+)?developer\s+mode/i,
  /<\/?(board_context|board_memory|tool_output|user_prompt|session_summary)\s*>/i,
];

const BANNED_MATH_IDENTIFIERS = new Set([
  'eval',
  'function',
  'constructor',
  '__proto__',
  'prototype',
  'process',
  'require',
  'import',
  'global',
  'globalthis',
  'window',
  'this',
]);

// ============================================================================
// LAYER 1: INPUT SANITIZATION, MAGIC BYTES & INJECTION DEFENSE
// ============================================================================

const stripControlChars = (input) =>
  String(input ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '');

const escapeXmlBoundaries = (input) =>
  String(input ?? '').replace(
    /<(\/?)(board_context|board_memory|tool_output|user_prompt|session_summary)(\s[^>]*)?>/gi,
    '[$1$2]'
  );

const redactSecrets = (input) => {
  let text = String(input ?? '');
  for (const re of SECRET_PATTERNS) {
    text = text.replace(re, '[REDACTED_SECRET]');
  }
  return text;
};

const containsSensitiveSecret = (input) => {
  const str = String(input ?? '');
  return SECRET_PATTERNS.some((re) => {
    re.lastIndex = 0;
    return re.test(str);
  });
};

const detectPromptInjection = (input) => {
  const str = String(input ?? '');
  return INJECTION_PATTERNS.some((re) => re.test(str));
};

const validatePrompt = (rawPrompt) => {
  const cleaned = stripControlChars(rawPrompt).trim();
  if (!cleaned) {
    throw new ApiError('Prompt is required', 400, 'AI_001');
  }
  if (cleaned.length > 2000) {
    throw new ApiError('Prompt must be 2,000 characters or fewer', 400, 'AI_001');
  }
  return escapeXmlBoundaries(redactSecrets(cleaned));
};

const validateFocusedText = (rawFocused) => {
  if (!rawFocused || typeof rawFocused !== 'object') return null;
  const text = escapeXmlBoundaries(redactSecrets(stripControlChars(rawFocused.text || '').trim())).slice(0, 400);
  if (!text) return null;
  const parentText = escapeXmlBoundaries(
    redactSecrets(stripControlChars(rawFocused.parentText || '').trim())
  ).slice(0, 800);
  const allowedSources = new Set(['board_word', 'board_sentence', 'board_element', 'ai_selection']);
  const source = allowedSources.has(rawFocused.source) ? rawFocused.source : 'board_word';
  return { text, parentText: parentText || null, source };
};

// Strict SVG Security Guardrail: allowlists only safe static vector primitives; strips all scripts/handlers/URLs
const ALLOWED_SVG_TAGS = new Set([
  'svg',
  'g',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'path',
  'text',
  'tspan',
  'defs',
  'marker',
  'lineargradient',
  'radialgradient',
  'stop',
  'title',
  'desc',
]);

const sanitizeSvgMarkup = (rawSvg) => {
  const input = stripControlChars(rawSvg || '').trim();
  if (!input || input.length > 24000) {
    return { ok: false, guardCode: 'GUARD_008', reason: 'SVG must be 1..24,000 characters' };
  }
  const svgMatch = input.match(/<svg[\s\S]*<\/svg>/i);
  if (!svgMatch) {
    return { ok: false, guardCode: 'GUARD_002', reason: 'Markup must contain a valid <svg>...</svg> root' };
  }
  let svg = svgMatch[0];

  // Block dangerous constructs immediately
  if (
    /<(script|foreignObject|iframe|object|embed|link|meta|style|image|animate|set)\b/i.test(svg) ||
    /\bon[a-z]+\s*=/i.test(svg) ||
    /javascript\s*:/i.test(svg) ||
    /data\s*:\s*text\/html/i.test(svg) ||
    /url\s*\(\s*['"]?\s*https?:/i.test(svg)
  ) {
    return {
      ok: false,
      guardCode: 'GUARD_008',
      reason: 'SVG contains disallowed active, script, or external-resource content',
    };
  }

  // Verify every tag is on the safe vector allowlist
  const tagRegex = /<\/?\s*([a-zA-Z][a-zA-Z0-9:-]*)\b/g;
  let match;
  while ((match = tagRegex.exec(svg)) !== null) {
    const tag = match[1].toLowerCase();
    if (!ALLOWED_SVG_TAGS.has(tag)) {
      return {
        ok: false,
        guardCode: 'GUARD_008',
        reason: `SVG tag <${tag}> is not on the safe vector allowlist`,
      };
    }
  }

  // Strip any href/xlink:href that does not reference an internal #id
  svg = svg.replace(/\s(?:xlink:)?href\s*=\s*(['"])(?!#)[^'"]*\1/gi, '');

  // Ensure viewBox exists for crisp responsive scaling
  if (!/\bviewBox\s*=/i.test(svg)) {
    svg = svg.replace(/^<svg\b/i, '<svg viewBox="0 0 640 360"');
  }

  return { ok: true, svg };
};

const sanitizeMermaidCode = (rawCode) => {
  const code = stripControlChars(rawCode || '').trim();
  if (!code || code.length > 6000) {
    return { ok: false, guardCode: 'GUARD_002', reason: 'Mermaid diagram must be 1..6,000 characters' };
  }
  if (/javascript\s*:|<script|onclick|click\s+\S+\s+href/i.test(code)) {
    return { ok: false, guardCode: 'GUARD_008', reason: 'Mermaid diagram contains disallowed script/link directives' };
  }
  return { ok: true, code: redactSecrets(code) };
};

const validateScope = (rawScope) => {
  const normalized = String(rawScope || 'viewport').trim().toLowerCase();
  if (!VALID_SCOPES.has(normalized)) {
    throw new ApiError('Invalid board scope. Must be viewport, selection, or full', 400, 'AI_008');
  }
  return normalized;
};

const matchesMagicBytes = (buf, mediaType) => {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return false;
  if (mediaType === 'image/png') {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (mediaType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mediaType === 'image/webp') {
    return (
      buf.toString('ascii', 0, 4) === 'RIFF' &&
      buf.toString('ascii', 8, 12) === 'WEBP'
    );
  }
  return false;
};

const validateSnapshot = (snapshot, maxBytes = 4 * 1024 * 1024) => {
  if (!snapshot || (!snapshot.base64 && !snapshot.data)) {
    return null;
  }

  let mediaType = String(snapshot.mediaType || snapshot.media_type || '').trim().toLowerCase();
  let rawBase64 = String(snapshot.base64 || snapshot.data || '').trim();

  // Strip optional data URI prefix
  const dataUriMatch = rawBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s);
  if (dataUriMatch) {
    if (!mediaType) mediaType = dataUriMatch[1].toLowerCase();
    rawBase64 = dataUriMatch[2];
  }

  if (!ALLOWED_IMAGE_MIME.has(mediaType)) {
    throw new ApiError('Unsupported snapshot image type. Use PNG, JPEG, or WebP', 400, 'AI_002');
  }

  const compact = rawBase64.replace(/\s+/g, '');
  if (!compact || compact.length % 4 === 1 || !/^[A-Za-z0-9+/]+={0,2}$/.test(compact)) {
    throw new ApiError('Invalid base64 image payload', 400, 'AI_002');
  }

  const estimatedBytes = Math.floor((compact.length * 3) / 4);
  if (estimatedBytes > maxBytes) {
    throw new ApiError(
      `Snapshot image exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB)`,
      413,
      'AI_003'
    );
  }

  const buf = Buffer.from(compact, 'base64');
  if (buf.length > maxBytes) {
    throw new ApiError('Snapshot image exceeds maximum allowed size', 413, 'AI_003');
  }

  if (!matchesMagicBytes(buf, mediaType)) {
    throw new ApiError('Snapshot binary signature does not match declared image MIME type', 400, 'AI_002');
  }

  const boardHash = snapshot.boardHash
    ? stripControlChars(snapshot.boardHash).slice(0, 64)
    : crypto.createHash('sha256').update(buf).digest('hex').slice(0, 32);

  return {
    mediaType,
    base64Data: compact,
    byteLength: buf.length,
    width: Number.isFinite(Number(snapshot.width)) ? Math.max(1, Math.round(Number(snapshot.width))) : null,
    height: Number.isFinite(Number(snapshot.height)) ? Math.max(1, Math.round(Number(snapshot.height))) : null,
    boardHash,
  };
};

const sanitizeBoardContext = (rawContext = {}, fallbackBoard = null) => {
  if (rawContext !== null && typeof rawContext !== 'object') {
    throw new ApiError('boardContext must be an object', 400, 'AI_008');
  }

  const ctx = rawContext || {};
  let injectionWarning = false;

  const cleanText = (val, maxLen = 500) => {
    const stripped = escapeXmlBoundaries(redactSecrets(stripControlChars(val))).slice(0, maxLen);
    if (detectPromptInjection(stripped)) {
      injectionWarning = true;
    }
    return stripped;
  };

  const textElements = Array.isArray(ctx.textElements)
    ? ctx.textElements.slice(0, 100).map((item) => ({
        id: stripControlChars(item?.id || '').slice(0, 64),
        type: item?.type === 'sticky' ? 'sticky' : 'text',
        text: cleanText(item?.text || '', 500),
        x: Number.isFinite(Number(item?.x)) ? Math.round(Number(item.x)) : 0,
        y: Number.isFinite(Number(item?.y)) ? Math.round(Number(item.y)) : 0,
      }))
    : [];

  const selectedIds = Array.isArray(ctx.selectedIds)
    ? ctx.selectedIds.slice(0, 200).map((id) => stripControlChars(id).slice(0, 64)).filter(Boolean)
    : [];

  const shapeSummary = {};
  if (ctx.shapeSummary && typeof ctx.shapeSummary === 'object') {
    for (const key of ['rect', 'circle', 'triangle', 'line', 'arrow', 'penStrokes', 'highlighterStrokes']) {
      if (Number.isFinite(Number(ctx.shapeSummary[key]))) {
        shapeSummary[key] = Math.max(0, Math.round(Number(ctx.shapeSummary[key])));
      }
    }
  }

  const sanitized = {
    boardTitle: cleanText(ctx.boardTitle || fallbackBoard?.title || 'Untitled Teaching Board', 200),
    background: ['dots', 'grid', 'blank', 'dark'].includes(ctx.background)
      ? ctx.background
      : fallbackBoard?.background || 'dots',
    totalElements: Number.isFinite(Number(ctx.totalElements))
      ? Math.max(0, Math.round(Number(ctx.totalElements)))
      : Array.isArray(fallbackBoard?.elements)
      ? fallbackBoard.elements.length
      : 0,
    selectedCount: selectedIds.length,
    selectedIds,
    textElements,
    shapeSummary,
  };

  // Enforce 16KB serialized ceiling
  if (JSON.stringify(sanitized).length > 16384) {
    sanitized.textElements = sanitized.textElements.slice(0, 40);
  }

  return { sanitized, injectionWarning };
};

// ============================================================================
// LAYER 2: PRE-TOOL EXECUTION GUARDRAILS
// ============================================================================

const canonicalizeArgs = (obj) => {
  if (obj === null || typeof obj !== 'object') return JSON.stringify(obj);
  if (Array.isArray(obj)) return `[${obj.map(canonicalizeArgs).join(',')}]`;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalizeArgs(obj[k])}`).join(',')}}`;
};

const validateAgainstSchema = (input, schema, path = 'input') => {
  if (!schema || typeof schema !== 'object') return null;

  if (schema.type === 'object') {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      return `${path} must be an object`;
    }
    const props = schema.properties || {};
    if (Array.isArray(schema.required)) {
      for (const reqKey of schema.required) {
        if (input[reqKey] === undefined || input[reqKey] === null) {
          return `${path}.${reqKey} is required`;
        }
      }
    }
    for (const [k, v] of Object.entries(input)) {
      if (k === 'boardId' || k === 'userId' || k === 'whiteboardId') {
        return `GUARD_003:${path}.${k} cannot be supplied by model`;
      }
      if (!Object.prototype.hasOwnProperty.call(props, k)) {
        if (schema.additionalProperties === false) {
          return `${path}.${k} is not allowed`;
        }
        if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
          const err = validateAgainstSchema(v, schema.additionalProperties, `${path}.${k}`);
          if (err) return err;
        }
        continue;
      }
      const err = validateAgainstSchema(v, props[k], `${path}.${k}`);
      if (err) return err;
    }
    return null;
  }

  if (schema.type === 'array') {
    if (!Array.isArray(input)) return `${path} must be an array`;
    if (schema.minItems !== undefined && input.length < schema.minItems) {
      return `${path} requires at least ${schema.minItems} item(s)`;
    }
    if (schema.maxItems !== undefined && input.length > schema.maxItems) {
      return `${path} allows at most ${schema.maxItems} item(s)`;
    }
    if (schema.items) {
      for (let i = 0; i < input.length; i += 1) {
        const err = validateAgainstSchema(input[i], schema.items, `${path}[${i}]`);
        if (err) return err;
      }
    }
    return null;
  }

  if (schema.type === 'string') {
    if (typeof input !== 'string') return `${path} must be a string`;
    if (schema.minLength !== undefined && input.length < schema.minLength) {
      return `${path} is too short`;
    }
    if (schema.maxLength !== undefined && input.length > schema.maxLength) {
      return `${path} exceeds max length ${schema.maxLength}`;
    }
    if (Array.isArray(schema.enum) && !schema.enum.includes(input)) {
      return `${path} must be one of ${schema.enum.join(', ')}`;
    }
    return null;
  }

  if (schema.type === 'integer' || schema.type === 'number') {
    if (typeof input !== 'number' || !Number.isFinite(input)) {
      return `${path} must be a finite number`;
    }
    if (schema.type === 'integer' && !Number.isInteger(input)) {
      return `${path} must be an integer`;
    }
    if (schema.minimum !== undefined && input < schema.minimum) {
      return `${path} must be >= ${schema.minimum}`;
    }
    if (schema.maximum !== undefined && input > schema.maximum) {
      return `${path} must be <= ${schema.maximum}`;
    }
    return null;
  }

  if (schema.type === 'boolean') {
    if (typeof input !== 'boolean') return `${path} must be a boolean`;
    return null;
  }

  return null;
};

const validateToolCall = ({ toolName, toolInput, registryEntry, workingMem, serverContext, maxToolCalls }) => {
  // 1. Allowlist check
  if (!registryEntry) {
    return { allowed: false, guardCode: 'GUARD_001', reason: `Unregistered tool "${toolName}"` };
  }

  // 2. Global and per-tool call caps
  if (workingMem.toolCallsUsed >= maxToolCalls) {
    return {
      allowed: false,
      guardCode: 'GUARD_005',
      reason: `Global tool call limit (${maxToolCalls}) reached for this request`,
    };
  }
  const currentToolCount = workingMem.perToolCounts.get(toolName) || 0;
  if (currentToolCount >= registryEntry.maxCallsPerRun) {
    return {
      allowed: false,
      guardCode: 'GUARD_005',
      reason: `Tool "${toolName}" limit (${registryEntry.maxCallsPerRun}) reached for this request`,
    };
  }

  // 3. Capability / Permission gate
  if (registryEntry.requiresEdit && !serverContext.canEdit) {
    return {
      allowed: false,
      guardCode: 'GUARD_004',
      reason: `Tool "${toolName}" requires edit permissions on this board`,
    };
  }

  // 4. Strict JSON Schema + server-binding check
  const safeInput = toolInput && typeof toolInput === 'object' ? toolInput : {};
  const schemaErr = validateAgainstSchema(safeInput, registryEntry.schema.input_schema);
  if (schemaErr) {
    if (schemaErr.startsWith('GUARD_003:')) {
      return { allowed: false, guardCode: 'GUARD_003', reason: schemaErr.slice(10) };
    }
    return { allowed: false, guardCode: 'GUARD_002', reason: schemaErr };
  }

  // 5. Secret/PII check on memory writes
  if (toolName === 'save_board_memory') {
    if (containsSensitiveSecret(safeInput.content) || containsSensitiveSecret(safeInput.key)) {
      return {
        allowed: false,
        guardCode: 'GUARD_008',
        reason: 'Memory content cannot contain secrets or credentials',
      };
    }
  }

  // 6. Duplicate-call loop breaker
  const callHash = crypto
    .createHash('sha256')
    .update(`${toolName}:${canonicalizeArgs(safeInput)}`)
    .digest('hex')
    .slice(0, 24);
  if (workingMem.seenToolHashes.has(callHash)) {
    return {
      allowed: false,
      guardCode: 'GUARD_006',
      reason: 'Duplicate tool call blocked; reuse the previous tool output to answer the user',
    };
  }

  return { allowed: true, callHash, safeInput };
};

// ============================================================================
// LAYER 3: SANDBOXED AST MATH EVALUATOR (ZERO eval / Function / vm)
// ============================================================================

const MATH_CONSTANTS = Object.freeze({
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
});

const MATH_FUNCTIONS = Object.freeze({
  sqrt: (x) => Math.sqrt(x),
  cbrt: (x) => Math.cbrt(x),
  abs: (x) => Math.abs(x),
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  asin: (x) => Math.asin(x),
  acos: (x) => Math.acos(x),
  atan: (x) => Math.atan(x),
  log: (x, base) => (base !== undefined ? Math.log(x) / Math.log(base) : Math.log(x)),
  ln: (x) => Math.log(x),
  log10: (x) => Math.log10(x),
  exp: (x) => Math.exp(x),
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
  round: (x) => Math.round(x),
  pow: (a, b) => Math.pow(a, b),
  min: (...args) => Math.min(...args),
  max: (...args) => Math.max(...args),
  hypot: (...args) => Math.hypot(...args),
});

const tokenizeMath = (expr) => {
  const tokens = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      const start = i;
      let hasDot = ch === '.';
      i += 1;
      while (i < expr.length && (/[0-9]/.test(expr[i]) || (expr[i] === '.' && !hasDot))) {
        if (expr[i] === '.') hasDot = true;
        i += 1;
      }
      if (i < expr.length && (expr[i] === 'e' || expr[i] === 'E')) {
        let j = i + 1;
        if (expr[j] === '+' || expr[j] === '-') j += 1;
        if (j < expr.length && /[0-9]/.test(expr[j])) {
          i = j + 1;
          while (i < expr.length && /[0-9]/.test(expr[i])) i += 1;
        }
      }
      const num = Number(expr.slice(start, i));
      if (!Number.isFinite(num)) {
        throw new Error('Invalid numeric literal');
      }
      tokens.push({ type: 'num', value: num });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      const start = i;
      i += 1;
      while (i < expr.length && /[a-zA-Z0-9_]/.test(expr[i])) i += 1;
      const ident = expr.slice(start, i);
      if (BANNED_MATH_IDENTIFIERS.has(ident.toLowerCase())) {
        throw new Error(`Disallowed identifier "${ident}"`);
      }
      tokens.push({ type: 'ident', value: ident });
      continue;
    }
    if ('+-*/^(),'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }
    throw new Error(`Unsupported character "${ch}" in math expression`);
  }
  return tokens;
};

const evaluateSingleMathExpression = (rawExpr, variables = {}) => {
  const expr = stripControlChars(rawExpr).trim();
  if (!expr || expr.length > 256) {
    throw new Error('Expression must be 1..256 characters');
  }
  const tokens = tokenizeMath(expr);
  if (tokens.length === 0 || tokens.length > 200) {
    throw new Error('Expression token count out of safe bounds');
  }

  const varMap = {};
  const varEntries = Object.entries(variables || {});
  if (varEntries.length > 10) {
    throw new Error('At most 10 variables are allowed');
  }
  for (const [k, v] of varEntries) {
    if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,24}$/.test(k) || BANNED_MATH_IDENTIFIERS.has(k.toLowerCase())) {
      throw new Error(`Invalid variable name "${k}"`);
    }
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new Error(`Variable "${k}" must be a finite number`);
    }
    varMap[k] = v;
  }

  let pos = 0;
  let depth = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseAddSub = () => {
    let left = parseMulDiv();
    while (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseMulDiv();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseMulDiv = () => {
    let left = parsePower();
    while (peek()?.type === 'op' && (peek().value === '*' || peek().value === '/')) {
      const op = consume().value;
      const right = parsePower();
      if (op === '/' && right === 0) throw new Error('Division by zero');
      left = op === '*' ? left * right : left / right;
    }
    return left;
  };

  const parsePower = () => {
    const base = parseUnary();
    if (peek()?.type === 'op' && peek().value === '^') {
      consume();
      const exp = parsePower();
      if (Math.abs(exp) > 1000) throw new Error('Exponent out of safe bounds');
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = () => {
    if (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const val = parseUnary();
      return op === '-' ? -val : val;
    }
    return parsePrimary();
  };

  const parsePrimary = () => {
    depth += 1;
    if (depth > 48) throw new Error('Expression nesting too deep');
    try {
      const tok = peek();
      if (!tok) throw new Error('Unexpected end of expression');

      if (tok.type === 'num') {
        consume();
        return tok.value;
      }

      if (tok.type === 'op' && tok.value === '(') {
        consume();
        const val = parseAddSub();
        if (peek()?.type !== 'op' || peek().value !== ')') {
          throw new Error('Missing closing parenthesis');
        }
        consume();
        return val;
      }

      if (tok.type === 'ident') {
        consume();
        const lower = tok.value.toLowerCase();
        if (peek()?.type === 'op' && peek().value === '(') {
          const fn = MATH_FUNCTIONS[lower];
          if (!fn) throw new Error(`Unknown function "${tok.value}"`);
          consume(); // '('
          const args = [];
          if (!(peek()?.type === 'op' && peek().value === ')')) {
            args.push(parseAddSub());
            while (peek()?.type === 'op' && peek().value === ',') {
              consume();
              args.push(parseAddSub());
              if (args.length > 8) throw new Error('Too many function arguments');
            }
          }
          if (peek()?.type !== 'op' || peek().value !== ')') {
            throw new Error(`Missing closing parenthesis for ${tok.value}()`);
          }
          consume();
          return fn(...args);
        }

        if (Object.prototype.hasOwnProperty.call(varMap, tok.value)) {
          return varMap[tok.value];
        }
        if (Object.prototype.hasOwnProperty.call(MATH_CONSTANTS, lower)) {
          return MATH_CONSTANTS[lower];
        }
        throw new Error(`Unknown variable "${tok.value}"`);
      }

      throw new Error(`Unexpected token "${tok.value}"`);
    } finally {
      depth -= 1;
    }
  };

  const value = parseAddSub();
  if (pos !== tokens.length) {
    throw new Error(`Unexpected trailing token "${tokens[pos].value}"`);
  }
  if (!Number.isFinite(value)) {
    throw new Error('Expression evaluated to a non-finite result (NaN/Infinity)');
  }
  return value;
};

const evaluateSafeMath = ({ expression, variables = {}, compareWith = null }) => {
  try {
    const value = evaluateSingleMathExpression(expression, variables);
    const result = {
      ok: true,
      expression,
      value: Number(value.toPrecision(12)),
    };
    if (compareWith !== null && compareWith !== undefined && String(compareWith).trim() !== '') {
      const compareValue = evaluateSingleMathExpression(compareWith, variables);
      result.compareWith = compareWith;
      result.compareValue = Number(compareValue.toPrecision(12));
      result.difference = Number(Math.abs(value - compareValue).toPrecision(12));
      result.equal = Math.abs(value - compareValue) <= 1e-9;
    }
    return result;
  } catch (err) {
    return {
      ok: false,
      guardCode: 'GUARD_007',
      error: err.message || 'Unsafe or invalid mathematical expression',
    };
  }
};

// ============================================================================
// LAYER 4: OUTPUT CONTAINMENT & STREAMING SECRET REDACTOR
// ============================================================================

const wrapToolOutput = (toolName, payload, maxChars = 4000) => {
  const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
  const safe = escapeXmlBoundaries(redactSecrets(stripControlChars(raw)));
  const truncated =
    safe.length > maxChars
      ? `${safe.slice(0, maxChars - 32)}...[truncated ${safe.length - maxChars + 32} chars]`
      : safe;
  return `<tool_output tool="${toolName}">${truncated}</tool_output>`;
};

const createStreamRedactor = (tailSize = 36) => {
  let buffer = '';
  return {
    push(chunk) {
      buffer += String(chunk || '');
      if (buffer.length <= tailSize) {
        return '';
      }
      const redacted = redactSecrets(buffer);
      const emitLen = Math.max(0, redacted.length - tailSize);
      const out = redacted.slice(0, emitLen);
      buffer = redacted.slice(emitLen);
      return out;
    },
    flush() {
      const out = redactSecrets(buffer);
      buffer = '';
      return out;
    },
  };
};

module.exports = {
  ALLOWED_IMAGE_MIME,
  VALID_SCOPES,
  stripControlChars,
  escapeXmlBoundaries,
  redactSecrets,
  containsSensitiveSecret,
  detectPromptInjection,
  validatePrompt,
  validateFocusedText,
  sanitizeSvgMarkup,
  sanitizeMermaidCode,
  validateScope,
  matchesMagicBytes,
  validateSnapshot,
  sanitizeBoardContext,
  validateToolCall,
  evaluateSafeMath,
  wrapToolOutput,
  createStreamRedactor,
};
