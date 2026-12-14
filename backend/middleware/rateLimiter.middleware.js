const { incrementCounter, cacheGet } = require('../config/redis');

const TIER_LIMITS_PER_MIN = {
  free: Number(process.env.API_RATE_LIMIT) || 100,
  premium: 1000,
  streamer: 5000,
  enterprise: Infinity,
};

const getAiTierLimits = () => ({
  perMinute: {
    free: Number(process.env.AI_RATE_LIMIT_FREE) || 10,
    premium: Number(process.env.AI_RATE_LIMIT_PREMIUM) || 30,
    streamer: Number(process.env.AI_RATE_LIMIT_STREAMER) || 60,
    enterprise: Infinity,
  },
  daily: {
    free: Number(process.env.AI_DAILY_QUOTA_FREE) || 50,
    premium: Number(process.env.AI_DAILY_QUOTA_PREMIUM) || 300,
    streamer: Number(process.env.AI_DAILY_QUOTA_STREAMER) || 1000,
    enterprise: Infinity,
  },
});

const getDailyQuotaKey = (identifier) => {
  const day = new Date().toISOString().slice(0, 10);
  return `quota:ai:day:${identifier}:${day}`;
};

const createRateLimiter = ({
  windowSeconds = 60,
  maxRequests = null,
  keyPrefix = 'rl:api',
} = {}) => {
  return async (req, res, next) => {
    try {
      const tier = req.user?.tier || 'free';
      const limit = maxRequests ?? TIER_LIMITS_PER_MIN[tier] ?? 100;

      if (!Number.isFinite(limit)) {
        return next();
      }

      const identifier = req.user?.userId || req.ip || 'anonymous';
      const key = `${keyPrefix}:${identifier}`;
      const { count, ttl } = await incrementCounter(key, windowSeconds);

      const remaining = Math.max(0, limit - count);
      const resetEpoch = Math.floor(Date.now() / 1000) + ttl;

      res.setHeader('X-RateLimit-Limit', String(limit));
      res.setHeader('X-RateLimit-Remaining', String(remaining));
      res.setHeader('X-RateLimit-Reset', String(resetEpoch));

      if (count > limit) {
        return res.status(429).json({
          success: false,
          message: 'Too many requests. Please try again later.',
          code: 'SYS_005',
          statusCode: 429,
          timestamp: new Date().toISOString(),
          retryAfter: ttl,
        });
      }

      return next();
    } catch {
      return next();
    }
  };
};

const apiRateLimiter = createRateLimiter({ windowSeconds: 60, keyPrefix: 'rl:api' });
const authRateLimiter = createRateLimiter({
  windowSeconds: 60,
  maxRequests: Number(process.env.AUTH_RATE_LIMIT) || 30,
  keyPrefix: 'rl:auth',
});

const aiRateLimiter = async (req, res, next) => {
  try {
    const tier = String(req.user?.tier || 'free').toLowerCase();
    const limits = getAiTierLimits();
    const perMinLimit = limits.perMinute[tier] ?? 10;
    const dailyLimit = limits.daily[tier] ?? 50;
    const identifier = req.user?.id || req.user?.userId || req.ip || 'anonymous';

    if (Number.isFinite(perMinLimit)) {
      const { count, ttl } = await incrementCounter(`rl:ai:${identifier}`, 60);
      res.setHeader('X-AI-RateLimit-Limit', String(perMinLimit));
      res.setHeader('X-AI-RateLimit-Remaining', String(Math.max(0, perMinLimit - count)));
      if (count > perMinLimit) {
        return res.status(429).json({
          success: false,
          message: 'AI rate limit exceeded. Please wait a moment and try again.',
          code: 'AI_004',
          statusCode: 429,
          timestamp: new Date().toISOString(),
          retryAfter: ttl,
        });
      }
    }

    if (Number.isFinite(dailyLimit)) {
      const { count: dayCount, ttl: dayTtl } = await incrementCounter(
        getDailyQuotaKey(identifier),
        86400
      );
      req.aiQuotaRemaining = Math.max(0, dailyLimit - dayCount);
      if (dayCount > dailyLimit) {
        return res.status(429).json({
          success: false,
          message: 'Daily AI explanation quota reached for your account tier.',
          code: 'AI_004',
          statusCode: 429,
          timestamp: new Date().toISOString(),
          retryAfter: dayTtl,
        });
      }
    }

    return next();
  } catch {
    return next();
  }
};

const getAiQuotaSnapshot = async (user) => {
  const tier = String(user?.tier || 'free').toLowerCase();
  const limits = getAiTierLimits();
  const perMinute = limits.perMinute[tier] ?? 10;
  const dailyQuota = limits.daily[tier] ?? 50;
  const identifier = user?.id || user?.userId || 'anonymous';

  let dailyUsed = 0;
  try {
    const val = await cacheGet(getDailyQuotaKey(identifier));
    dailyUsed = Number(val) || 0;
  } catch {
    dailyUsed = 0;
  }

  return {
    perMinute: Number.isFinite(perMinute) ? perMinute : null,
    dailyQuota: Number.isFinite(dailyQuota) ? dailyQuota : null,
    dailyUsed,
    dailyRemaining: Number.isFinite(dailyQuota) ? Math.max(0, dailyQuota - dailyUsed) : null,
  };
};

module.exports = {
  createRateLimiter,
  apiRateLimiter,
  authRateLimiter,
  aiRateLimiter,
  getAiQuotaSnapshot,
};
