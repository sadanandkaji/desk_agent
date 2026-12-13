const redis = require('redis');

const connectRedis = async () => {
  try {
    const redisClient = redis.createClient({
      host: process.env.REDIS_HOST || 'localhost',
      port: process.env.REDIS_PORT || 6379,
      password: process.env.REDIS_PASSWORD || undefined,
      db: process.env.REDIS_DB || 0
    });

    await redisClient.connect();

    redisClient.on('connect', () => {
      console.log('✅ Redis Connected Successfully');
    });

    redisClient.on('error', (err) => {
      console.error('❌ Redis Error:', err);
    });

    return redisClient;
  } catch (error) {
    console.error('❌ Redis Connection Failed:', error.message);
    throw error;
  }
};

module.exports = connectRedis;
