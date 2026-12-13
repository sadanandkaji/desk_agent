# MongoDB to PostgreSQL Migration Guide

## Overview
Complete guide for migrating from MongoDB to PostgreSQL in VideoStream Pro.

## Migration Strategy

### Phase 1: Preparation (Week 1)
- Set up PostgreSQL environment
- Create schema
- Validate schema design
- Set up replication

### Phase 2: Data Migration (Week 2)
- Export MongoDB data
- Transform data
- Import to PostgreSQL
- Validate data integrity

### Phase 3: Application Updates (Week 3)
- Update connection strings
- Update query logic
- Update ORM/driver
- Run integration tests

### Phase 4: Cutover (Week 4)
- Final sync
- Switch to PostgreSQL
- Monitor performance
- Rollback plan ready

---

## Step 1: PostgreSQL Setup

### Installation
```bash
# macOS
brew install postgresql

# Windows
# Download from https://www.postgresql.org/download/windows/

# Linux
sudo apt-get install postgresql postgresql-contrib
```

### Create Database & User
```sql
-- Create database
CREATE DATABASE videostream_production;

-- Create user with password
CREATE USER videostream WITH PASSWORD 'secure_password_here';

-- Grant privileges
GRANT ALL PRIVILEGES ON DATABASE videostream_production TO videostream;

-- Set connection limit
ALTER ROLE videostream CONNECTION LIMIT 20;
```

### Enable Extensions
```sql
\c videostream_production

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
CREATE EXTENSION IF NOT EXISTS "btree_gin";
CREATE EXTENSION IF NOT EXISTS "btree_gist";
CREATE EXTENSION IF NOT EXISTS "hstore";
```

---

## Step 2: Create PostgreSQL Schema

### Run Migration Scripts
```bash
# Using Flyway
flyway -locations=filesystem:sql migrate

# Using Liquibase
liquibase update

# Or manually
psql -U videostream -d videostream_production -f schema.sql
```

### Schema File
See `06-POSTGRESQL-SCHEMA.md` for complete schema.

---

## Step 3: Data Migration

### Option A: Using pgloader

```bash
# Install pgloader
brew install pgloader  # macOS
apt-get install pgloader  # Linux

# Migration command
pgloader \
  mongodb://user:pass@localhost:27017/videostream_production \
  postgresql://videostream:password@localhost/videostream_production
```

### Option B: Manual Export/Import

```javascript
// 1. Export MongoDB
const mongoose = require('mongoose');

async function exportData() {
  await mongoose.connect('mongodb://localhost:27017/videostream');
  
  const users = await User.find({});
  const calls = await Call.find({});
  const streams = await Stream.find({});
  const messages = await Message.find({});
  
  fs.writeFileSync('users.json', JSON.stringify(users));
  fs.writeFileSync('calls.json', JSON.stringify(calls));
  fs.writeFileSync('streams.json', JSON.stringify(streams));
  fs.writeFileSync('messages.json', JSON.stringify(messages));
}

exportData();
```

```javascript
// 2. Transform Data (Node.js script)
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

function transformUsers(mongoUsers) {
  return mongoUsers.map(user => ({
    id: uuidv4(),
    email: user.email,
    username: user.username,
    password_hash: user.password,  // Already hashed
    display_name: user.displayName,
    bio: user.bio,
    avatar_url: user.avatar?.url,
    // ... other fields
    created_at: user.createdAt || new Date(),
    updated_at: user.updatedAt || new Date()
  }));
}

const mongoUsers = JSON.parse(fs.readFileSync('users.json'));
const pgUsers = transformUsers(mongoUsers);
fs.writeFileSync('users_pg.json', JSON.stringify(pgUsers));
```

```bash
# 3. Import using COPY
psql -U videostream -d videostream_production

COPY users (id, email, username, password_hash, display_name, ...) 
FROM '/path/to/users_pg.csv' WITH (FORMAT csv, HEADER);
```

---

## Step 4: Data Validation

### Check Row Counts
```sql
-- MongoDB → PostgreSQL
SELECT COUNT(*) FROM users;         -- should match
SELECT COUNT(*) FROM calls;         -- should match
SELECT COUNT(*) FROM streams;       -- should match
SELECT COUNT(*) FROM messages;      -- should match
```

### Validate Data Integrity
```sql
-- Check for nulls in required fields
SELECT * FROM users WHERE email IS NULL;
SELECT * FROM calls WHERE initiator_id IS NULL;

-- Check unique constraints
SELECT email, COUNT(*) 
FROM users 
GROUP BY email 
HAVING COUNT(*) > 1;

-- Check referential integrity
SELECT c.* FROM calls c
LEFT JOIN users u ON c.initiator_id = u.id
WHERE u.id IS NULL;
```

### Sample Data Comparison
```javascript
// Compare sample records
const mongoUser = { email: 'john@example.com', username: 'john' };
const pgUser = await pool.query(
  'SELECT * FROM users WHERE email = $1',
  ['john@example.com']
);
console.log('Match:', JSON.stringify(mongoUser) === JSON.stringify(pgUser.rows[0]));
```

---

## Step 5: Update Application Code

### Update Package.json
```json
{
  "dependencies": {
    "pg": "^8.11.0",
    "sequelize": "^6.35.0",
    "typeorm": "^0.3.17"
  }
}
```

### Connection Configuration

#### Before (MongoDB + Mongoose)
```javascript
const mongoose = require('mongoose');

mongoose.connect('mongodb://localhost:27017/videostream', {
  useNewUrlParser: true,
  useUnifiedTopology: true
});
```

#### After (PostgreSQL + pg)
```javascript
const { Pool } = require('pg');

const pool = new Pool({
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
  
  // Connection pooling
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
  
  // SSL
  ssl: process.env.NODE_ENV === 'production'
});

module.exports = pool;
```

### Query Translation Examples

#### User Registration

**MongoDB (Mongoose):**
```javascript
const user = new User({
  email: 'john@example.com',
  username: 'johndoe',
  displayName: 'John Doe',
  password: hashedPassword
});
await user.save();
```

**PostgreSQL (pg):**
```javascript
const result = await pool.query(
  `INSERT INTO users (email, username, display_name, password_hash)
   VALUES ($1, $2, $3, $4)
   RETURNING *`,
  ['john@example.com', 'johndoe', 'John Doe', hashedPassword]
);
const user = result.rows[0];
```

#### Get User Profile

**MongoDB:**
```javascript
const user = await User.findById(userId);
```

**PostgreSQL:**
```javascript
const result = await pool.query(
  'SELECT * FROM users WHERE id = $1',
  [userId]
);
const user = result.rows[0];
```

#### Get Call History

**MongoDB:**
```javascript
const calls = await Call.find({
  $or: [
    { 'initiator.userId': userId },
    { 'recipient.userId': userId }
  ]
})
  .sort({ createdAt: -1 })
  .limit(20)
  .skip((page - 1) * 20);
```

**PostgreSQL:**
```javascript
const result = await pool.query(
  `SELECT * FROM calls
   WHERE initiator_id = $1 OR recipient_id = $1
   ORDER BY created_at DESC
   LIMIT $2 OFFSET $3`,
  [userId, limit, offset]
);
const calls = result.rows;
```

#### Search Messages

**MongoDB:**
```javascript
const messages = await Message.find({
  $text: { $search: searchTerm },
  conversationId: convId
});
```

**PostgreSQL:**
```javascript
const result = await pool.query(
  `SELECT * FROM messages
   WHERE conversation_id = $1
   AND to_tsvector('english', content) @@ plainto_tsquery('english', $2)
   ORDER BY created_at DESC`,
  [convId, searchTerm]
);
const messages = result.rows;
```

---

## Step 6: ORM Migration (Optional)

### Using TypeORM

```typescript
import { DataSource } from 'typeorm';

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT || '5432'),
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  synchronize: process.env.NODE_ENV !== 'production',
  logging: process.env.NODE_ENV === 'development',
  entities: ['src/entities/*.ts'],
  migrations: ['src/migrations/*.ts'],
  subscribers: ['src/subscribers/*.ts']
});

export async function initializeDatabase() {
  if (!AppDataSource.isInitialized) {
    await AppDataSource.initialize();
    await AppDataSource.runMigrations();
  }
}
```

### Entity Example
```typescript
import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  email: string;

  @Column({ unique: true })
  username: string;

  @Column()
  display_name: string;

  @Column()
  password_hash: string;

  @Column({ type: 'boolean', default: false })
  email_verified: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
```

---

## Step 7: Testing

### Unit Tests
```javascript
describe('User Service', () => {
  it('should create user', async () => {
    const user = await createUser({
      email: 'test@example.com',
      username: 'test',
      displayName: 'Test User'
    });
    
    expect(user.id).toBeDefined();
    expect(user.email).toBe('test@example.com');
  });

  it('should get user by id', async () => {
    const user = await getUserById(userId);
    expect(user).toBeDefined();
  });
});
```

### Integration Tests
```javascript
describe('API Endpoints', () => {
  it('POST /api/auth/login', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'test@example.com',
        password: 'password123'
      });
    
    expect(response.status).toBe(200);
    expect(response.body.data.accessToken).toBeDefined();
  });
});
```

---

## Step 8: Performance Tuning

### Create Indexes
```sql
-- Already included in schema, but can add more
CREATE INDEX idx_calls_quality_score ON calls(overall_quality_score DESC);
CREATE INDEX idx_messages_sender_created ON messages(sender_id, created_at DESC);
```

### Analyze Query Performance
```sql
EXPLAIN ANALYZE
SELECT * FROM messages 
WHERE conversation_id = 'abc-123' 
ORDER BY created_at DESC 
LIMIT 20;
```

### Monitor Performance
```bash
# pgAdmin
# DBeaver
# psql

SELECT * FROM pg_stat_statements 
ORDER BY mean_exec_time DESC LIMIT 10;
```

---

## Step 9: Rollback Plan

### Keep MongoDB Running (Dual Write During Transition)
```javascript
async function createUser(userData) {
  // Write to both databases
  const pgUser = await createUserPG(userData);
  const mongoUser = await createUserMongo(userData);
  return pgUser;
}
```

### Database Comparison
```javascript
// Verify both databases have same data
async function compareData() {
  const pgUsers = await pool.query('SELECT COUNT(*) FROM users');
  const mongoUsers = await User.countDocuments();
  
  console.log('PG Users:', pgUsers.rows[0].count);
  console.log('MongoDB Users:', mongoUsers);
}
```

### Quick Rollback
```bash
# If issues occur, switch connection back to MongoDB
# Update connection string in .env
DB_TYPE=mongodb
```

---

## Step 10: Cutover Checklist

- [ ] PostgreSQL environment ready
- [ ] Schema created with all tables and indexes
- [ ] All data migrated successfully
- [ ] Data integrity validated
- [ ] Application code updated
- [ ] All queries tested
- [ ] Unit tests passing
- [ ] Integration tests passing
- [ ] Performance tuning completed
- [ ] Monitoring tools configured
- [ ] Backup strategy in place
- [ ] Rollback plan documented
- [ ] Team trained on new system
- [ ] Monitoring dashboard set up
- [ ] Incident response plan ready

---

## Monitoring After Migration

### Key Metrics
```
- Connection pool utilization
- Query execution times
- Slow query log
- Table sizes
- Index usage
- Replication lag
- Backup status
```

### Recommended Tools
- pgAdmin (Web-based management)
- DBeaver (Database client)
- pg_stat_statements (Query analysis)
- Prometheus + Grafana (Monitoring)

---

## Support & Troubleshooting

### Common Issues

**Issue: UUID mismatch**
```sql
-- Ensure uuid-ossp extension is enabled
SELECT uuid_generate_v4();
```

**Issue: Slow queries**
```sql
-- Check missing indexes
SELECT * FROM pg_stat_statements 
WHERE mean_exec_time > 1000 
ORDER BY mean_exec_time DESC;
```

**Issue: Connection pool exhausted**
```
Solution: Increase max connections in postgresql.conf
max_connections = 200
```

---

**Last Updated:** January 15, 2024
**Version:** 1.0
**Status:** Production Ready
**Estimated Duration:** 4 weeks
