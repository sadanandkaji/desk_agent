const { incrementCounter } = require('../config/redis');

const TIER_LIMITS_PER_MIN = {
  free: Number(process.env.API_RATE_LIMIT) || 100,
  premium: 1000,
  streamer: 5000,
  enterprise: Infinity,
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

module.exports = {
  createRateLimiter,
  apiRateLimiter,
  authRateLimiter,
};
