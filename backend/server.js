const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const redis = require('redis');
const { Server } = require('socket.io');
const http = require('http');
const helmet = require('helmet');
const morgan = require('morgan');
const fs = require('fs');
const path = require('path');

// Load environment variables
dotenv.config();

// Initialize Express app
const app = express();
const server = http.createServer(app);

// Initialize Socket.io
const io = new Server(server, {
  cors: {
    origin: process.env.CORS_ORIGIN?.split(',') || ['http://localhost:3000', 'http://localhost:5173'],
    methods: ['GET', 'POST'],
    credentials: true
  }
});

// Middleware
app.use(helmet());
app.use(morgan('combined'));
app.use(cors({
  origin: process.env.CORS_ORIGIN?.split(',') || ['http://localhost:3000', 'http://localhost:5173'],
  credentials: true
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Create uploads directory if it doesn't exist
const uploadsDir = process.env.UPLOAD_DIR || './uploads';
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Serve static files
app.use('/uploads', express.static(uploadsDir));

// ============================================
// DATABASE CONFIGURATION
// ============================================

// MongoDB Connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/videostream', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
})
.then(() => console.log('✅ MongoDB Connected'))
.catch(err => console.error('❌ MongoDB Connection Error:', err));

// Redis Connection
const redisClient = redis.createClient({
  host: process.env.REDIS_HOST || 'localhost',
  port: process.env.REDIS_PORT || 6379,
  password: process.env.REDIS_PASSWORD || undefined
});

redisClient.on('connect', () => console.log('✅ Redis Connected'));
redisClient.on('error', (err) => console.error('❌ Redis Connection Error:', err));

// Make Redis client available to other modules
app.locals.redisClient = redisClient;

// ============================================
// HEALTH CHECK
// ============================================

app.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    database: mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected',
    redis: redisClient.connected ? 'Connected' : 'Disconnected'
  });
});

// ============================================
// API ROUTES (TO BE IMPLEMENTED)
// ============================================

// Auth Routes
app.use('/api/auth', require('./routes/auth.routes'));

// User Routes
app.use('/api/users', require('./routes/user.routes'));

// Call Routes
app.use('/api/calls', require('./routes/call.routes'));

// Stream Routes
app.use('/api/streams', require('./routes/stream.routes'));

// Message Routes
app.use('/api/messages', require('./routes/message.routes'));

// ============================================
// SOCKET.IO EVENT HANDLERS
// ============================================

io.on('connection', (socket) => {
  console.log(`✅ User connected: ${socket.id}`);

  // Call events
  socket.on('call:initiate', (data) => {
    socket.to(data.recipientId).emit('call:incoming', {
      callerId: data.callerId,
      callerName: data.callerName,
      callId: data.callId
    });
  });

  socket.on('call:accept', (data) => {
    io.to(data.callerId).emit('call:accepted', {
      callId: data.callId,
      recipientId: data.recipientId
    });
  });

  socket.on('call:reject', (data) => {
    io.to(data.callerId).emit('call:rejected', {
      callId: data.callId,
      reason: data.reason
    });
  });

  socket.on('call:end', (data) => {
    socket.to(data.participantId).emit('call:ended', {
      callId: data.callId,
      duration: data.duration
    });
  });

  // Message events
  socket.on('message:send', (data) => {
    socket.to(data.recipientId).emit('message:received', {
      senderId: data.senderId,
      content: data.content,
      timestamp: new Date()
    });
  });

  // Stream events
  socket.on('stream:start', (data) => {
    socket.broadcast.emit('stream:live', {
      streamerId: data.streamerId,
      title: data.title,
      thumbnail: data.thumbnail
    });
  });

  socket.on('stream:end', (data) => {
    socket.broadcast.emit('stream:ended', {
      streamerId: data.streamerId
    });
  });

  // Chat events
  socket.on('chat:message', (data) => {
    socket.to(data.roomId).emit('chat:message', {
      userId: data.userId,
      username: data.username,
      message: data.message,
      timestamp: new Date()
    });
  });

  socket.on('disconnect', () => {
    console.log(`❌ User disconnected: ${socket.id}`);
  });
});

// ============================================
// ERROR HANDLING
// ============================================

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
    path: req.originalUrl
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('❌ Error:', err);
  
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error',
    error: process.env.NODE_ENV === 'development' ? err : {}
  });
});

// ============================================
// SERVER START
// ============================================

const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || 'localhost';

server.listen(PORT, HOST, () => {
  console.log(`
╔═══════════════════════════════════════════╗
║   🚀 VideoStream Pro Backend Server 🚀   ║
╠═══════════════════════════════════════════╣
║ Server: Running                           ║
║ URL: http://${HOST}:${PORT}
║ Environment: ${process.env.NODE_ENV}
║ Node: ${process.version}
╚═══════════════════════════════════════════╝
  `);
});

// Graceful Shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  server.close(() => {
    console.log('Server closed');
    mongoose.connection.close();
    redisClient.quit();
    process.exit(0);
  });
});

module.exports = { app, io };
