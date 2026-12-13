# Performance Optimization Guide

## Target Metrics

### Response Time
```
p50 (median):   < 100ms
p95 (95th %):   < 200ms
p99 (99th %):   < 500ms
p99.9:          < 1000ms
```

### Throughput
- 10,000 requests/second
- 100,000 concurrent connections
- 10GB/sec network capacity

### Error Rate
- Target: < 0.1%
- Acceptable: < 0.5%
- Warning: > 1%

---

## Database Optimization

### Indexing Strategy

#### Indexes to Create
```javascript
// User Queries
db.users.createIndex({ email: 1 }, { unique: true })
db.users.createIndex({ username: 1 }, { unique: true })
db.users.createIndex({ createdAt: -1 })
db.users.createIndex({ tier: 1, createdAt: -1 })

// Call Queries
db.calls.createIndex({ 'initiator.userId': 1, createdAt: -1 })
db.calls.createIndex({ 'recipient.userId': 1, createdAt: -1 })
db.calls.createIndex({ status: 1, createdAt: -1 })

// Message Queries
db.messages.createIndex({ conversationId: 1, createdAt: -1 })
db.messages.createIndex({ 'sender.userId': 1, createdAt: -1 })

// Stream Queries
db.streams.createIndex({ 'streamer.userId': 1, createdAt: -1 })
db.streams.createIndex({ status: 1, createdAt: -1 })
db.streams.createIndex({ category: 1 })
```

#### Full-Text Search Indexes
```javascript
// Search Messages by Content
db.messages.createIndex({ content: 'text' })

// Search Users by Profile
db.users.createIndex({ 
  displayName: 'text', 
  bio: 'text',
  username: 'text'
})

// Search Streams
db.streams.createIndex({ 
  title: 'text', 
  description: 'text' 
})
```

### Query Optimization

#### Field Projection
```javascript
// ✓ Good - Only select needed fields
db.users.findOne(
  { _id: userId },
  { email: 1, username: 1, displayName: 1 }
)

// ✗ Bad - Retrieve all fields
db.users.findOne({ _id: userId })
```

#### Pagination
```javascript
// ✓ Good - Paginated queries
const page = req.query.page || 1
const limit = req.query.limit || 20
db.calls.find()
  .skip((page - 1) * limit)
  .limit(limit)
  .sort({ createdAt: -1 })

// ✗ Bad - Retrieve all records
db.calls.find()
```

#### Aggregation Pipeline
```javascript
// Efficient aggregation
db.messages.aggregate([
  { $match: { conversationId: convId } },
  { $group: { 
    _id: '$sender.userId',
    count: { $sum: 1 }
  }},
  { $limit: 10 }
])
```

---

## Caching Strategy

### Redis Caching Layers

#### User Data Cache
```javascript
// Key: user:{userId}
// TTL: 1 hour
// Updated on: Profile change, 2FA change

GET user:123abc
SET user:123abc {userObject} EX 3600
```

#### Session Cache
```javascript
// Key: session:{sessionId}
// TTL: 24 hours
// Updated on: Every activity

SET session:xyz789 {sessionData} EX 86400
```

#### Rate Limit Cache
```javascript
// Key: rate-limit:{userId}:{endpoint}
// TTL: 60 seconds
// Updated on: Every request

INCR rate-limit:user_123:POST_/calls/initiate
EXPIRE rate-limit:user_123:POST_/calls/initiate 60
```

#### Token Blacklist
```javascript
// Key: token_blacklist:{tokenHash}
// TTL: Token expiry time

SET token_blacklist:abc123def456 1 EX 3600
```

#### Query Result Cache
```javascript
// Key: query:{query_hash}
// TTL: 5 minutes (adjustable)

SET query:abc123 {queryResults} EX 300
```

### Cache Invalidation
```javascript
// On User Update
user.save() → 
  INVALIDATE user:{userId}
  INVALIDATE session:{allSessions}

// On Call End
call.end() →
  INVALIDATE user:{userId}:statistics
  INVALIDATE call:{callId}

// Time-based Expiry
// Let TTL handle automatic invalidation
```

---

## API Optimization

### Response Compression
```javascript
// Enable gzip compression
app.use(compression({
  level: 6,  // Balance between speed & ratio
  threshold: 1024,  // Only compress > 1KB
  filter: (req, res) => {
    if (req.headers['x-no-compression']) return false
    return compression.filter(req, res)
  }
}))
```

### Payload Size Reduction
```javascript
// ✓ Good - Minimal payload
{
  "data": {
    "id": "user_123",
    "name": "John",
    "email": "john@example.com"
  }
}

// ✗ Bad - Bloated payload
{
  "success": true,
  "status": "ok",
  "code": 200,
  "timestamp": "2024-01-15...",
  "data": {
    "user": {
      "_id": "user_123",
      "email": "john@example.com",
      "password": "...", // Never in response
      "fullUserObject": { /* entire object */ }
    },
    "meta": { "version": "1.0" }
  }
}
```

### Connection Pooling
```javascript
// MongoDB Connection Pool
const mongoOptions = {
  maxPoolSize: 100,
  minPoolSize: 10,
  socketTimeoutMS: 45000,
  maxIdleTimeMS: 60000
}

// Redis Connection Pool
const redisClient = redis.createClient({
  socket: {
    host: 'localhost',
    port: 6379
  },
  maxRetriesPerRequest: 3
})
```

---

## Load Balancing

### Distribution Strategy
```
         ↓ Request
    Load Balancer
   ↙      ↓      ↘
Server1  Server2  Server3  (Round-robin)
```

### Sticky Sessions (if needed)
```javascript
// Use Redis for session store
// Not sticky sessions
// Better scalability

sessionStore: new RedisStore({
  client: redis,
  prefix: 'session:'
})
```

---

## Scaling Strategies

### Horizontal Scaling
```
✓ Add more server instances
✓ Load balance across instances
✓ Stateless application design
✓ Shared session store (Redis)
✓ Shared database (MongoDB)
```

### Vertical Scaling
```
✓ Increase server resources
✓ More CPU cores
✓ More RAM
✓ Faster network
✓ SSD storage
```

### Microservices (Future)
```
├── Auth Service
├── Call Service
├── Stream Service
├── Message Service
├── Analytics Service
└── Notification Service
```

---

## Monitoring & Profiling

### Performance Metrics
```javascript
// Response Time
app.use((req, res, next) => {
  const start = Date.now()
  res.on('finish', () => {
    const duration = Date.now() - start
    logger.info(`${req.method} ${req.path} - ${duration}ms`)
    
    // Alert if slow
    if (duration > 500) {
      logger.warn(`SLOW QUERY: ${duration}ms`)
    }
  })
  next()
})
```

### Database Profiling
```javascript
// Enable MongoDB profiling
db.setProfilingLevel(1, { slowms: 100 })

// View slow queries
db.system.profile.find({ millis: { $gt: 100 } })
```

### APM Tools
```
Recommended:
- New Relic
- Datadog
- Elastic APM
- AWS CloudWatch
- Self-hosted: Prometheus + Grafana
```

---

## Common Performance Issues & Solutions

### N+1 Query Problem
```javascript
// ✗ Bad - N+1 queries
users.forEach(user => {
  calls = Call.find({ userId: user._id })  // N queries
})

// ✓ Good - Single query with aggregation
calls = Call.aggregate([
  { $group: { 
    _id: '$userId',
    calls: { $push: '$$ROOT' }
  }}
])
```

### Large Array Operations
```javascript
// ✗ Bad - Loading all data
users.find({})  // Could be millions

// ✓ Good - Paginated
users.find().limit(100).skip(offset)
```

### Inefficient Joins
```javascript
// ✗ Bad - Multiple queries
user = User.findById(userId)
calls = Call.find({ userId: userId })

// ✓ Good - Populate references
user = User.findById(userId).populate('calls')
```

### Memory Leaks
```javascript
// ✗ Bad - Growing array
const cache = []
app.get('/data', (req, res) => {
  cache.push(req.query)  // Never cleared!
})

// ✓ Good - Use Redis for caching
redis.set(key, value, 'EX', 3600)
```

---

## Optimization Checklist

### Database
- [ ] All query fields indexed
- [ ] Full-text search indexes created
- [ ] Query profiling enabled
- [ ] Slow queries identified & optimized
- [ ] Pagination implemented
- [ ] Field projection used
- [ ] Connection pooling configured

### Caching
- [ ] Redis clusters configured
- [ ] User data cached (1h TTL)
- [ ] Session store in Redis
- [ ] Query results cached (5m TTL)
- [ ] Cache invalidation strategy defined
- [ ] Rate limiting in Redis

### API
- [ ] Response compression enabled
- [ ] Payload minimized
- [ ] API versioning ready
- [ ] CORS optimized
- [ ] Rate limiting implemented
- [ ] Error responses compressed

### Monitoring
- [ ] Response time tracked
- [ ] Error rates monitored
- [ ] Database queries profiled
- [ ] Memory usage monitored
- [ ] CPU usage monitored
- [ ] Disk I/O monitored

### Infrastructure
- [ ] Load balancing configured
- [ ] Auto-scaling setup
- [ ] Database replicas ready
- [ ] CDN configured
- [ ] Logs centralized
- [ ] Alerts configured

---

**Last Updated:** January 15, 2024
**Version:** 1.0
**Status:** Production Ready
