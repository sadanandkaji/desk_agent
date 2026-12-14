const http = require('http');
const dotenv = require('dotenv');
const { Server } = require('socket.io');

dotenv.config();

const { createApp, parseCorsOrigins } = require('./app');
const { prisma, checkDatabaseHealth } = require('./config/prisma');
const { connectRedis, disconnectRedis } = require('./config/redis');
const { initSocket } = require('./socket');
const callService = require('./services/call.service');
const logger = require('./utils/logger');

const app = createApp();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: parseCorsOrigins(),
    methods: ['GET', 'POST'],
    credentials: true,
  },
  path: process.env.SOCKET_PATH || '/socket.io',
});

app.set('io', io);
initSocket(io);

const PORT = Number(process.env.PORT) || 5000;
const HOST = process.env.HOST || 'localhost';

const start = async () => {
  await connectRedis();

  const dbOk = await checkDatabaseHealth();
  if (dbOk) {
    logger.success('PostgreSQL connected via Prisma');
    callService.expireStaleRingingCalls().catch(() => {});
  } else {
    logger.warn('PostgreSQL is not reachable yet. Check DATABASE_URL and ensure PostgreSQL is running.');
  }

  server.listen(PORT, HOST, () => {
    logger.success(`Desk (KapardinLabs) Backend running at http://${HOST}:${PORT} (${process.env.NODE_ENV || 'development'})`);
  });
};

const shutdown = async (signal) => {
  logger.info(`${signal} received, shutting down gracefully...`);
  server.close(async () => {
    try {
      io.close();
      await prisma.$disconnect();
      await disconnectRedis();
      logger.info('Shutdown complete');
      process.exit(0);
    } catch (err) {
      logger.error('Error during shutdown', err);
      process.exit(1);
    }
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

if (require.main === module) {
  start();
}

module.exports = { app, server, io };
