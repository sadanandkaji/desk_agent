const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const fs = require('fs');
const path = require('path');

const { checkDatabaseHealth } = require('./config/prisma');
const { isRedisConnected } = require('./config/redis');
const { isAiConfigured, getAnthropicConfig } = require('./config/anthropic');
const { errorHandler } = require('./middleware/errorHandler.middleware');
const { apiRateLimiter } = require('./middleware/rateLimiter.middleware');
const { generateRequestId } = require('./utils/ids');
const pkg = require('./package.json');

const authRoutes = require('./routes/auth.routes');
const userRoutes = require('./routes/user.routes');
const callRoutes = require('./routes/call.routes');
const streamRoutes = require('./routes/stream.routes');
const messageRoutes = require('./routes/message.routes');
const notificationRoutes = require('./routes/notification.routes');
const whiteboardRoutes = require('./routes/whiteboard.routes');

const parseCorsOrigins = () => {
  if (process.env.CORS_ORIGIN) {
    return process.env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);
  }
  return ['http://localhost:5173', 'http://localhost:3000'];
};

const createApp = () => {
  const app = express();

  app.set('trust proxy', 1);

  // Request ID & Security headers
  app.use((req, res, next) => {
    req.requestId = req.headers['x-request-id'] || generateRequestId();
    res.setHeader('X-Request-Id', req.requestId);
    next();
  });

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(
    compression({
      filter: (req, res) => {
        if (
          req.headers.accept?.includes('text/event-stream') ||
          String(res.getHeader('Content-Type') || '').includes('text/event-stream')
        ) {
          return false;
        }
        return compression.filter(req, res);
      },
    })
  );
  if (process.env.NODE_ENV !== 'test') {
    app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
  }

  const allowedOrigins = parseCorsOrigins();
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ limit: '10mb', extended: true }));

  // Static uploads directory
  const uploadsDir = path.resolve(process.env.UPLOAD_DIR || './uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  app.use('/uploads', express.static(uploadsDir));

  // Health Check
  app.get('/health', async (req, res) => {
    const dbHealthy = await checkDatabaseHealth();
    const status = dbHealthy ? 'OK' : 'DEGRADED';

    res.status(dbHealthy ? 200 : 503).json({
      status,
      timestamp: new Date().toISOString(),
      uptime: Math.round(process.uptime()),
      environment: process.env.NODE_ENV || 'development',
      database: dbHealthy ? 'Connected (PostgreSQL + Prisma)' : 'Disconnected',
      redis: isRedisConnected() ? 'Connected' : 'In-Memory Fallback',
      aiAgent: isAiConfigured()
        ? `Ready (${getAnthropicConfig().provider}: ${getAnthropicConfig().model})`
        : 'Disabled (No API Key)',
      version: pkg.version,
    });
  });

  // API Routes with rate limiting
  app.use('/api', apiRateLimiter);
  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/calls', callRoutes);
  app.use('/api/streams', streamRoutes);
  app.use('/api/messages', messageRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/boards', whiteboardRoutes);

  // 404 Handler
  app.use((req, res) => {
    res.status(404).json({
      success: false,
      message: 'Route not found',
      code: 'NOT_FOUND',
      statusCode: 404,
      path: req.originalUrl,
      timestamp: new Date().toISOString(),
      requestId: req.requestId,
    });
  });

  // Global Error Handler
  app.use(errorHandler);

  return app;
};

module.exports = {
  createApp,
  parseCorsOrigins,
};
