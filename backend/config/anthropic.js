const Anthropic = require('@anthropic-ai/sdk');

let client = null;
let clientCacheKey = '';

const normalizeBaseUrl = (raw) =>
  String(raw || 'https://openrouter.ai/api')
    .trim()
    .replace(/\/v1\/?$/i, '')
    .replace(/\/+$/, '');

const getAnthropicConfig = () => {
  const baseURL = normalizeBaseUrl(process.env.ANTHROPIC_BASE_URL || 'https://openrouter.ai/api');
  const isOpenRouter = baseURL.toLowerCase().includes('openrouter.ai');
  const openRouterToken = (
    process.env.OPENROUTER_API_KEY ||
    process.env.ANTHROPIC_AUTH_TOKEN ||
    ''
  ).trim();
  const directApiKey = (process.env.ANTHROPIC_API_KEY || '').trim();
  const authToken = isOpenRouter ? openRouterToken : openRouterToken || directApiKey;

  return {
    provider: isOpenRouter ? 'openrouter' : 'anthropic',
    isOpenRouter,
    baseURL,
    authToken,
    directApiKey: isOpenRouter ? '' : directApiKey,
    model: (
      process.env.ANTHROPIC_MODEL ||
      (isOpenRouter ? 'anthropic/claude-haiku-4.5' : 'claude-haiku-4-5-20251001')
    ).trim(),
    fastModel: (
      process.env.ANTHROPIC_FAST_MODEL ||
      (isOpenRouter ? 'anthropic/claude-haiku-4.5' : 'claude-haiku-4-5-20251001')
    ).trim(),
    maxTokens: Math.min(8192, Math.max(512, Number(process.env.ANTHROPIC_MAX_TOKENS) || 4096)),
    timeoutMs: Math.min(120000, Math.max(5000, Number(process.env.ANTHROPIC_TIMEOUT_MS) || 45000)),
    maxImageBytes: Math.min(5 * 1024 * 1024, Math.max(65536, Number(process.env.AI_MAX_IMAGE_BYTES) || 4 * 1024 * 1024)),
    historyWindow: Math.min(20, Math.max(2, Number(process.env.AI_HISTORY_WINDOW) || 10)),
    siteUrl: (process.env.OPENROUTER_SITE_URL || 'http://localhost:5173').trim(),
    appName: (process.env.OPENROUTER_APP_NAME || 'Desk Teaching Board').trim(),
    agent: {
      maxSteps: Math.min(8, Math.max(1, Number(process.env.AGENT_MAX_STEPS) || 4)),
      maxToolCalls: Math.min(16, Math.max(1, Number(process.env.AGENT_MAX_TOOL_CALLS) || 6)),
      toolTimeoutMs: Math.min(15000, Math.max(500, Number(process.env.AGENT_TOOL_TIMEOUT_MS) || 3000)),
      wallClockTimeoutMs: Math.min(120000, Math.max(10000, Number(process.env.AGENT_WALL_CLOCK_TIMEOUT_MS) || 60000)),
      maxInputTokens: Math.min(100000, Math.max(4000, Number(process.env.AGENT_MAX_INPUT_TOKENS) || 24000)),
      maxTotalTokens: Math.min(120000, Math.max(4000, Number(process.env.AGENT_MAX_TOTAL_TOKENS) || 32000)),
      maxToolOutputChars: Math.min(12000, Math.max(500, Number(process.env.AGENT_MAX_TOOL_OUTPUT_CHARS) || 4000)),
      enableFallback: String(process.env.AGENT_ENABLE_FALLBACK ?? 'true').toLowerCase() !== 'false',
    },
  };
};

const isAiConfigured = () => {
  const cfg = getAnthropicConfig();
  return Boolean(cfg.authToken || cfg.directApiKey);
};

const getAnthropicClient = () => {
  const cfg = getAnthropicConfig();
  if (!cfg.authToken && !cfg.directApiKey) {
    return null;
  }

  const key = `${cfg.baseURL}|${cfg.authToken.slice(0, 8)}|${cfg.directApiKey.slice(0, 8)}|${cfg.timeoutMs}`;
  if (!client || clientCacheKey !== key) {
    if (cfg.isOpenRouter) {
      client = new Anthropic({
        baseURL: cfg.baseURL,
        authToken: cfg.authToken, // Pass ONLY authToken: SDK sets apiKey=null and ignores ANTHROPIC_API_KEY env
        timeout: cfg.timeoutMs,
        maxRetries: 2,
        defaultHeaders: {
          'HTTP-Referer': cfg.siteUrl,
          'X-Title': cfg.appName,
        },
      });
    } else {
      client = new Anthropic({
        baseURL: cfg.baseURL,
        apiKey: cfg.directApiKey || cfg.authToken,
        timeout: cfg.timeoutMs,
        maxRetries: 2,
      });
    }
    clientCacheKey = key;
  }

  return client;
};

const resetAnthropicClient = () => {
  client = null;
  clientCacheKey = '';
};

module.exports = {
  normalizeBaseUrl,
  getAnthropicConfig,
  isAiConfigured,
  getAnthropicClient,
  resetAnthropicClient,
};
