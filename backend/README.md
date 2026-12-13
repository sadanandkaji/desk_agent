# VideoStream Pro - Backend Server

Professional Node.js/Express backend for the VideoStream Pro video call and live streaming platform.

## 📋 Table of Contents

- [Project Structure](#project-structure)
- [Installation](#installation)
- [Configuration](#configuration)
- [Running the Server](#running-the-server)
- [API Endpoints](#api-endpoints)
- [Database](#database)
- [Testing](#testing)
- [Deployment](#deployment)

## 🏗️ Project Structure

```
backend/
├── config/              # Configuration files
│   ├── database.js      # MongoDB connection
│   └── redis.js         # Redis connection
├── controllers/         # Route controllers (TO BE IMPLEMENTED)
├── middleware/          # Express middleware
│   ├── auth.middleware.js      # JWT authentication
│   └── errorHandler.middleware.js # Error handling
├── models/              # Mongoose schemas
│   ├── User.js          # User model
│   ├── Call.js          # Call model
│   ├── Stream.js        # Stream model (TO BE IMPLEMENTED)
│   └── Message.js       # Message model (TO BE IMPLEMENTED)
├── routes/              # API routes
│   ├── auth.routes.js       # Authentication routes
│   ├── user.routes.js       # User routes
│   ├── call.routes.js       # Call routes
│   ├── stream.routes.js     # Stream routes
│   └── message.routes.js    # Message routes
├── services/            # Business logic (TO BE IMPLEMENTED)
├── utils/               # Utility functions
│   ├── validators.js    # Input validators
│   ├── jwt.js           # JWT utilities
│   └── logger.js        # Logging utility
├── uploads/             # Uploaded files directory
├── logs/                # Application logs
├── server.js            # Main server file
├── package.json         # Dependencies
└── .env.example         # Environment variables template
```

## 💻 Installation

### Prerequisites

- Node.js 18+ (Download from [nodejs.org](https://nodejs.org))
- MongoDB 4.4+ (Local or Atlas)
- Redis 6.0+ (Local or cloud)
- npm or yarn

### Steps

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd backend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment variables**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

## ⚙️ Configuration

### Environment Variables

Create a `.env` file in the root directory:

```env
# Server
PORT=5000
NODE_ENV=development
HOST=localhost

# Database
MONGODB_URI=mongodb://localhost:27017/videostream
REDIS_HOST=localhost
REDIS_PORT=6379

# JWT
JWT_SECRET=your_super_secret_jwt_key
JWT_REFRESH_SECRET=your_refresh_secret
JWT_EXPIRY=1h
JWT_REFRESH_EXPIRY=30d

# CORS
CORS_ORIGIN=http://localhost:3000,http://localhost:5173

# Logging
LOG_LEVEL=info
```

See `.env.example` for all available options.

## 🚀 Running the Server

### Development Mode
```bash
npm run dev
```

### Production Mode
```bash
npm start
```

### With Nodemon (Auto-restart on changes)
```bash
npm install -D nodemon
npx nodemon server.js
```

The server will start at `http://localhost:5000`

## 📡 API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login user
- `POST /api/auth/logout` - Logout user
- `POST /api/auth/refresh-token` - Refresh JWT token
- `POST /api/auth/verify-email` - Verify email
- `POST /api/auth/2fa/enable` - Enable 2FA
- `POST /api/auth/2fa/verify` - Verify 2FA code
- `POST /api/auth/forgot-password` - Request password reset
- `POST /api/auth/reset-password` - Reset password

### Users
- `GET /api/users/:userId` - Get user profile
- `PUT /api/users/:userId` - Update profile
- `PUT /api/users/:userId/avatar` - Upload avatar
- `GET /api/users/:userId/statistics` - Get user stats
- `POST /api/users/:userId/follow` - Follow user
- `DELETE /api/users/:userId/follow` - Unfollow user
- `GET /api/users/search` - Search users

### Calls
- `POST /api/calls/initiate` - Start a call
- `POST /api/calls/:callId/accept` - Accept call
- `POST /api/calls/:callId/reject` - Reject call
- `POST /api/calls/:callId/end` - End call
- `GET /api/calls/:callId` - Get call details
- `GET /api/calls/history` - Get call history
- `POST /api/calls/:callId/record` - Start recording
- `GET /api/calls/:callId/quality-report` - Quality report

### Streams
- `POST /api/streams/start` - Start stream
- `POST /api/streams/:streamId/end` - End stream
- `GET /api/streams/:streamId` - Get stream details
- `GET /api/streams/live` - Get live streams
- `POST /api/streams/:streamId/record` - Record stream
- `GET /api/streams/:streamId/vod` - Get VOD
- `GET /api/streams/:streamId/analytics` - Stream analytics

### Messages
- `POST /api/messages/send` - Send message
- `GET /api/messages/:conversationId` - Get messages
- `PUT /api/messages/:messageId` - Edit message
- `DELETE /api/messages/:messageId` - Delete message
- `POST /api/messages/:messageId/reaction` - Add reaction
- `GET /api/messages/conversations` - Get conversations
- `POST /api/messages/group/create` - Create group chat

### Health Check
- `GET /health` - Server health status

## 🗄️ Database

### MongoDB Collections

**users** - User accounts and profiles
```json
{
  "email": "user@example.com",
  "username": "username",
  "password": "hashed_password",
  "tier": "premium",
  "createdAt": "2024-01-15T10:00:00Z"
}
```

**calls** - Call history and metadata
```json
{
  "initiator": { "userId": "...", "username": "..." },
  "recipient": { "userId": "...", "username": "..." },
  "status": "completed",
  "duration": 1800,
  "quality": { "audioScore": 4.5, "videoScore": 4.3 }
}
```

**streams** - Live stream records
```json
{
  "streamerId": "...",
  "title": "My Live Stream",
  "status": "active",
  "viewerCount": 150
}
```

**messages** - Chat messages
```json
{
  "senderId": "...",
  "conversationId": "...",
  "content": "Hello!",
  "type": "text",
  "timestamp": "2024-01-15T10:30:00Z"
}
```

### Redis Keys

- `user:{userId}:session` - User session
- `token:blacklist:{token}` - Blacklisted tokens
- `call:{callId}:participants` - Active call participants
- `stream:{streamId}:viewers` - Stream viewer count
- `rate-limit:{ip}` - API rate limiting

## 🧪 Testing

### Unit Tests
```bash
npm test
```

### Integration Tests
```bash
npm run test:integration
```

### Load Testing
```bash
npm run test:load
```

## 📝 Development Guides

### Adding a New Route

1. Create route file in `routes/`
2. Define controller in `controllers/`
3. Import in `server.js`
4. Add middleware for auth/validation

### Adding a New Model

1. Create schema in `models/`
2. Define validations
3. Add indexes for performance
4. Export model

### Error Handling

Use the `ApiError` class for consistent error responses:

```javascript
const { ApiError } = require('./middleware/errorHandler.middleware');

throw new ApiError('User not found', 404, 'USER_NOT_FOUND');
```

### Logging

Use the logger utility:

```javascript
const logger = require('./utils/logger');

logger.info('User logged in', { userId: '123' });
logger.error('Database error', error, { query: 'find' });
```

## 🔒 Security

- Passwords hashed with bcrypt (12 rounds)
- JWT tokens with 1-hour expiry
- CORS configured for allowed origins
- Helmet.js for HTTP headers security
- Input validation and sanitization
- Rate limiting on sensitive endpoints
- SQL injection prevention (MongoDB parameterization)
- XSS protection (input sanitization)
- CSRF tokens for state-changing requests

## 🚢 Deployment

### Using Docker

```bash
# Build image
docker build -t videostream-backend .

# Run container
docker run -p 5000:5000 --env-file .env videostream-backend
```

### Using PM2

```bash
# Install PM2
npm install -g pm2

# Start server
pm2 start server.js --name videostream

# View logs
pm2 logs videostream

# Restart
pm2 restart videostream
```

### Environment-Specific Configuration

**Development**
```
NODE_ENV=development
LOG_LEVEL=debug
```

**Staging**
```
NODE_ENV=staging
LOG_LEVEL=info
```

**Production**
```
NODE_ENV=production
LOG_LEVEL=warn
```

## 📊 Monitoring

### Health Check
```bash
curl http://localhost:5000/health
```

Response:
```json
{
  "status": "OK",
  "uptime": 3600,
  "database": "Connected",
  "redis": "Connected"
}
```

### Logs
Check logs in `./logs/app.log`

### Performance Metrics
- Response time (target: < 200ms)
- Error rate (target: < 0.1%)
- Database query time (target: < 100ms)

## 🤝 Contributing

1. Create a feature branch
2. Make your changes
3. Write tests
4. Submit pull request

## 📄 License

Proprietary - VideoStream Pro

## 🆘 Support

For issues and questions:
- Create an issue on GitHub
- Contact: support@videostream.com

---

**Version:** 1.0.0  
**Last Updated:** January 15, 2024  
**Status:** Active Development
