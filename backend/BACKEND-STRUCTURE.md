# Backend Structure Documentation

## Overview

The VideoStream Pro backend is built with Node.js and Express, following a modular architecture with clear separation of concerns.

## Directory Structure

```
backend/
├── config/                    # Configuration and connections
│   ├── database.js           # MongoDB connection setup
│   ├── redis.js              # Redis connection setup
│   └── socketio.js           # Socket.io configuration (TO DO)
│
├── controllers/              # Route handlers and business logic
│   ├── auth.controller.js    # Authentication logic (TO DO)
│   ├── user.controller.js    # User management (TO DO)
│   ├── call.controller.js    # Video call handling (TO DO)
│   ├── stream.controller.js  # Live streaming (TO DO)
│   └── message.controller.js # Messaging system (TO DO)
│
├── middleware/               # Express middleware
│   ├── auth.middleware.js              # JWT verification
│   ├── errorHandler.middleware.js      # Error handling
│   ├── requestLogger.middleware.js     # Request logging (TO DO)
│   ├── rateLimiter.middleware.js       # Rate limiting (TO DO)
│   └── validator.middleware.js         # Input validation (TO DO)
│
├── models/                   # Mongoose schemas
│   ├── User.js              # User model with password hashing
│   ├── Call.js              # Call records model
│   ├── Stream.js            # Stream records (TO DO)
│   ├── Message.js           # Message model (TO DO)
│   ├── Recording.js         # Recording model (TO DO)
│   ├── Notification.js      # Notification model (TO DO)
│   └── Analytics.js         # Analytics model (TO DO)
│
├── routes/                   # API route definitions
│   ├── auth.routes.js       # /api/auth endpoints
│   ├── user.routes.js       # /api/users endpoints
│   ├── call.routes.js       # /api/calls endpoints
│   ├── stream.routes.js     # /api/streams endpoints
│   ├── message.routes.js    # /api/messages endpoints
│   └── index.js             # Route aggregator (TO DO)
│
├── services/                 # Business logic and external integrations
│   ├── auth.service.js      # Authentication logic (TO DO)
│   ├── user.service.js      # User operations (TO DO)
│   ├── call.service.js      # Call management (TO DO)
│   ├── stream.service.js    # Stream operations (TO DO)
│   ├── message.service.js   # Message operations (TO DO)
│   ├── email.service.js     # Email sending (TO DO)
│   ├── payment.service.js   # Payment processing (TO DO)
│   └── storage.service.js   # File storage (AWS S3) (TO DO)
│
├── utils/                    # Utility functions
│   ├── validators.js        # Input validation functions
│   ├── jwt.js               # JWT token utilities
│   ├── logger.js            # Logging utility
│   ├── errors.js            # Error definitions (TO DO)
│   ├── constants.js         # App constants (TO DO)
│   └── helpers.js           # Helper functions (TO DO)
│
├── tests/                    # Test files (TO DO)
│   ├── auth.test.js
│   ├── user.test.js
│   ├── call.test.js
│   └── stream.test.js
│
├── uploads/                  # Uploaded files directory
│   ├── avatars/
│   ├── covers/
│   ├── recordings/
│   └── thumbnails/
│
├── logs/                     # Application logs
│   ├── app.log              # Main application log
│   ├── error.log            # Error log
│   └── access.log           # Access log
│
├── server.js                 # Main server file
├── .env.example              # Environment variables template
├── .env                      # Environment variables (not in git)
├── .gitignore               # Git ignore rules
├── .dockerignore             # Docker ignore rules
├── Dockerfile               # Docker configuration
├── docker-compose.yml       # Docker compose (TO DO)
├── package.json             # Dependencies
├── package-lock.json        # Dependency lock file
├── README.md                # Quick start guide
└── BACKEND-STRUCTURE.md     # This file
```

## Implementation Checklist

### Models ✅ / 🔄
- [x] User.js
- [x] Call.js
- [ ] Stream.js
- [ ] Message.js
- [ ] Recording.js
- [ ] Notification.js
- [ ] Analytics.js

### Routes ✅ / 🔄
- [x] auth.routes.js
- [x] user.routes.js
- [x] call.routes.js
- [x] stream.routes.js
- [x] message.routes.js
- [ ] notification.routes.js
- [ ] analytics.routes.js

### Controllers 🔄
- [ ] auth.controller.js
- [ ] user.controller.js
- [ ] call.controller.js
- [ ] stream.controller.js
- [ ] message.controller.js

### Services 🔄
- [ ] auth.service.js
- [ ] user.service.js
- [ ] call.service.js
- [ ] stream.service.js
- [ ] message.service.js
- [ ] email.service.js
- [ ] payment.service.js
- [ ] storage.service.js

### Middleware 🔄
- [x] auth.middleware.js
- [x] errorHandler.middleware.js
- [ ] requestLogger.middleware.js
- [ ] rateLimiter.middleware.js
- [ ] validator.middleware.js

### Configuration ✅
- [x] database.js
- [x] redis.js
- [ ] socketio.js

## Data Flow Architecture

```
Request
  ↓
Routes (HTTP Handler)
  ↓
Middleware (Auth, Validation)
  ↓
Controllers (Request Processing)
  ↓
Services (Business Logic)
  ↓
Models (Database Queries)
  ↓
Database (MongoDB/Redis)
  ↓
Response (JSON)
```

## API Response Format

All API responses follow a standard format:

### Success Response
```json
{
  "success": true,
  "data": { /* response data */ },
  "message": "Operation successful"
}
```

### Error Response
```json
{
  "success": false,
  "message": "Error message",
  "code": "ERROR_CODE",
  "error": { /* error details */ }
}
```

## Authentication Flow

1. User sends credentials to `/api/auth/login`
2. Server verifies credentials against hashed password
3. JWT token generated (1-hour expiry)
4. Refresh token generated (30-day expiry)
5. Tokens sent to client
6. Client includes Bearer token in Authorization header
7. Middleware verifies token on protected routes
8. Token refresh using refresh token when needed

## Database Schema Overview

### Users Collection
- email, username, displayName
- password (hashed), tier, status
- preferences, privacySettings
- socialLinks, statistics
- timestamps

### Calls Collection
- initiator, recipient, participants
- callId, type, status
- startTime, endTime, duration
- quality metrics, network info
- deviceInfo, recordingId

### Streams Collection (TO DO)
- streamerId, title, description
- category, tags, thumbnail
- status, startTime, endTime
- quality, recordingId
- viewerMetrics

### Messages Collection (TO DO)
- senderId, conversationId
- content, type, metadata
- reactions, attachments
- status (sent/delivered/read)
- createdAt, updatedAt

## Socket.io Events

### Call Events
- `call:initiate` - Initiate call
- `call:incoming` - Notify incoming call
- `call:accept` - Accept call
- `call:reject` - Reject call
- `call:end` - End call
- `call:quality` - Quality metrics

### Stream Events
- `stream:start` - Stream started
- `stream:live` - Stream live (notification)
- `stream:end` - Stream ended
- `stream:viewers` - Viewer count update

### Chat Events
- `chat:message` - New message
- `chat:typing` - User typing
- `chat:reaction` - Message reaction
- `chat:read` - Message read

## Error Codes

| Code | Status | Description |
|------|--------|-------------|
| AUTH_001 | 401 | No token provided |
| AUTH_002 | 401 | Unauthorized |
| AUTH_003 | 403 | Insufficient permissions |
| AUTH_005 | 401 | Token expired |
| AUTH_006 | 401 | Invalid token |
| AUTH_009 | 403 | Subscription tier required |
| VALIDATION_ERROR | 400 | Input validation failed |
| DUPLICATE_ENTRY | 409 | Resource already exists |
| NOT_FOUND | 404 | Resource not found |
| INTERNAL_ERROR | 500 | Server error |

## Key Features to Implement

### Phase 1 - Core
- [x] Database setup
- [x] Redis setup
- [x] JWT authentication
- [ ] User registration/login
- [ ] Video call initiation
- [ ] Call history

### Phase 2 - Streaming
- [ ] Stream endpoints
- [ ] Real-time viewer count
- [ ] Stream recording
- [ ] VOD management

### Phase 3 - Messaging
- [ ] Message sending
- [ ] Group chat
- [ ] File uploads
- [ ] Message reactions

### Phase 4 - Advanced
- [ ] Analytics
- [ ] Notifications
- [ ] Payments/subscriptions
- [ ] Admin dashboard

## Development Tips

### Adding a New Route
1. Create route in `routes/`
2. Create controller in `controllers/`
3. Create service in `services/`
4. Import route in `server.js`
5. Test endpoint

### Best Practices
- Use async/await for cleaner code
- Validate all inputs before processing
- Log important events
- Use consistent error handling
- Write unit tests for new features
- Follow naming conventions
- Keep functions small and focused
- Use environment variables for config
- Document complex logic

### Local Development
```bash
# Terminal 1: Start MongoDB
mongod

# Terminal 2: Start Redis
redis-server

# Terminal 3: Start backend
npm run dev
```

## Performance Optimization

### Database
- Use indexes on frequently queried fields
- Implement pagination for large queries
- Cache frequently accessed data in Redis
- Archive old data regularly

### API
- Use request compression (gzip)
- Implement rate limiting
- Cache static responses
- Use CDN for media files

### Real-time
- Optimize Socket.io namespaces
- Use rooms for targeting messages
- Implement connection pooling
- Monitor active connections

## Security Considerations

✅ Password hashing with bcrypt
✅ JWT token verification
✅ CORS configuration
✅ Input sanitization
✅ Rate limiting
✅ Helmet for security headers
✅ Environment variables for secrets
⚠️ HTTPS enforcement (production)
⚠️ SQL injection prevention (MongoDB)
⚠️ XSS protection (output encoding)
⚠️ CSRF protection (pending)

## Deployment

### Docker
```bash
docker build -t videostream-backend .
docker run -p 5000:5000 --env-file .env videostream-backend
```

### PM2
```bash
npm install -g pm2
pm2 start server.js --name videostream
pm2 save
pm2 startup
```

### Environment-Specific Config
- Development: Local MongoDB, debug logging
- Staging: Cloud MongoDB, info logging
- Production: Cloud MongoDB, error logging, SSL/TLS

## Monitoring

### Logs Location
- Application: `logs/app.log`
- Errors: `logs/error.log`
- Access: `logs/access.log`

### Health Check
```
GET /health
```

Returns uptime, database status, Redis status

## Resources

- [Express Documentation](https://expressjs.com)
- [MongoDB Documentation](https://docs.mongodb.com)
- [Redis Documentation](https://redis.io/documentation)
- [Socket.io Documentation](https://socket.io/docs)
- [JWT Documentation](https://jwt.io)

---

**Last Updated:** January 15, 2024
**Status:** Active Development
