const { createClient } = require('redis');
const logger = require('../utils/logger');

let client = null;
let isConnected = false;

// In-memory fallback store when Redis is unavailable
const memoryStore = new Map();

const getRedisUrl = () => {
  if (process.env.REDIS_URL) return process.env.REDIS_URL;
  const host = process.env.REDIS_HOST || 'localhost';
  const port = process.env.REDIS_PORT || 6379;
  const password = process.env.REDIS_PASSWORD;
  const db = process.env.REDIS_DB || 0;
  return password
    ? `redis://:${encodeURIComponent(password)}@${host}:${port}/${db}`
    : `redis://${host}:${port}/${db}`;
};

const connectRedis = async () => {
  if (process.env.DISABLE_REDIS === 'true') {
    logger.info('Redis disabled via DISABLE_REDIS=true, using in-memory store');
    return null;
  }

  try {
    client = createClient({
      url: getRedisUrl(),
      socket: {
        connectTimeout: 3000,
        reconnectStrategy: (retries) => {
          if (retries > 3) {
            return false;
          }
          return Math.min(retries * 200, 1000);
        },
      },
    });

    client.on('ready', () => {
      isConnected = true;
      logger.success('Redis connected');
    });

    client.on('end', () => {
      isConnected = false;
    });

    client.on('error', (err) => {
      if (isConnected) {
        logger.warn('Redis error, falling back to in-memory store', { error: err.message });
      }
      isConnected = false;
    });

    await client.connect();
    isConnected = true;
    return client;
  } catch (err) {
    isConnected = false;
    logger.warn('Redis unavailable, falling back to in-memory cache/rate-limiting', {
      error: err.message,
    });
    return null;
  }
};

const disconnectRedis = async () => {
  if (client && isConnected) {
    try {
      await client.quit();
    } catch {
      // ignore
    }
  }
  isConnected = false;
};

const isRedisConnected = () => isConnected;

// Helper cache operations with automatic memory fallback
const cacheGet = async (key) => {
  if (isConnected && client) {
    try {
      const val = await client.get(key);
      return val ? JSON.parse(val) : null;
    } catch {
      // fallback
    }
  }
  const entry = memoryStore.get(key);
  if (!entry) return null;
  if (entry.expiresAt && entry.expiresAt < Date.now()) {
    memoryStore.delete(key);
    return null;
  }
  return entry.value;
};

const cacheSet = async (key, value, ttlSeconds = 300) => {
  if (isConnected && client) {
    try {
      await client.set(key, JSON.stringify(value), { EX: ttlSeconds });
      return;
    } catch {
      // fallback
    }
  }
  memoryStore.set(key, {
    value,
    expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : null,
  });
};

const cacheDel = async (key) => {
  if (isConnected && client) {
    try {
      await client.del(key);
    } catch {
      // ignore
    }
  }
  memoryStore.delete(key);
};

const incrementCounter = async (key, windowSeconds = 60) => {
  if (isConnected && client) {
    try {
      const count = await client.incr(key);
      if (count === 1) {
        await client.expire(key, windowSeconds);
      }
      const ttl = await client.ttl(key);
      return { count, ttl: ttl > 0 ? ttl : windowSeconds };
    } catch {
      // fallback
    }
  }
  const now = Date.now();
  const entry = memoryStore.get(key);
  if (!entry || entry.expiresAt < now) {
    memoryStore.set(key, { value: 1, expiresAt: now + windowSeconds * 1000 });
    return { count: 1, ttl: windowSeconds };
  }
  entry.value += 1;
  return { count: entry.value, ttl: Math.max(1, Math.ceil((entry.expiresAt - now) / 1000)) };
};

module.exports = {
  connectRedis,
  disconnectRedis,
  isRedisConnected,
  getClient: () => client,
  cacheGet,
  cacheSet,
  cacheDel,
  incrementCounter,
};
