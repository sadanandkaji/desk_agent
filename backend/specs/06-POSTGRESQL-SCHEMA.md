# PostgreSQL Database Schema

## Overview
Complete PostgreSQL database schema for VideoStream Pro, replacing MongoDB.

## Database Configuration

```sql
-- Database Creation
CREATE DATABASE videostream_production
  WITH 
    ENCODING = 'UTF8'
    LC_COLLATE = 'en_US.UTF-8'
    LC_CTYPE = 'en_US.UTF-8'
    TEMPLATE = template0;

-- Enable Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
CREATE EXTENSION IF NOT EXISTS "btree_gin";
CREATE EXTENSION IF NOT EXISTS "btree_gist";
```

## Connection Configuration

```javascript
// PostgreSQL Connection
{
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'videostream_production',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
  
  // Connection Pool
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
  
  // SSL
  ssl: process.env.NODE_ENV === 'production',
  
  // Query Timeout
  query_timeout: 30000
}
```

---

# USERS TABLE

## SQL Schema

```sql
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  -- Authentication
  email VARCHAR(255) NOT NULL UNIQUE,
  username VARCHAR(20) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  
  -- Profile
  display_name VARCHAR(50) NOT NULL,
  bio TEXT,
  avatar_url VARCHAR(500),
  cover_image_url VARCHAR(500),
  
  -- Contact
  phone_number VARCHAR(20),
  phone_verified BOOLEAN DEFAULT FALSE,
  address VARCHAR(255),
  country VARCHAR(100),
  
  -- Account
  tier VARCHAR(20) DEFAULT 'free' CHECK (tier IN ('free', 'premium', 'streamer', 'enterprise')),
  status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended', 'deleted')),
  
  -- Verification
  email_verified BOOLEAN DEFAULT FALSE,
  email_verification_token VARCHAR(255),
  email_verification_expires TIMESTAMP,
  identity_verified BOOLEAN DEFAULT FALSE,
  streamer_badge BOOLEAN DEFAULT FALSE,
  
  -- 2FA
  two_factor_enabled BOOLEAN DEFAULT FALSE,
  two_factor_method VARCHAR(20) CHECK (two_factor_method IN ('email', 'sms', 'totp')),
  two_factor_secret VARCHAR(255),
  two_factor_backup_codes TEXT[],
  
  -- Password Reset
  password_reset_token VARCHAR(255),
  password_reset_expires TIMESTAMP,
  password_changed_at TIMESTAMP,
  
  -- Preferences
  language VARCHAR(10) DEFAULT 'en',
  timezone VARCHAR(50) DEFAULT 'UTC',
  theme VARCHAR(10) DEFAULT 'dark' CHECK (theme IN ('light', 'dark')),
  notifications VARCHAR(20) DEFAULT 'all' CHECK (notifications IN ('all', 'important', 'none')),
  
  -- Privacy
  profile_visibility VARCHAR(20) DEFAULT 'public' CHECK (profile_visibility IN ('public', 'friends', 'private')),
  allow_direct_messages BOOLEAN DEFAULT TRUE,
  show_online_status BOOLEAN DEFAULT TRUE,
  allow_call_notifications BOOLEAN DEFAULT TRUE,
  allow_analytics_tracking BOOLEAN DEFAULT TRUE,
  
  -- Social Links (JSONB for flexibility)
  social_links JSONB DEFAULT '{}',
  
  -- Statistics
  total_calls INTEGER DEFAULT 0,
  total_streams INTEGER DEFAULT 0,
  total_followers INTEGER DEFAULT 0,
  total_following INTEGER DEFAULT 0,
  total_donations_received DECIMAL(10, 2) DEFAULT 0,
  total_hours_streamed DECIMAL(10, 2) DEFAULT 0,
  
  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_login TIMESTAMP,
  last_active TIMESTAMP,
  deleted_at TIMESTAMP,
  delete_scheduled_for TIMESTAMP,
  
  -- Soft Delete Tracking
  is_deleted BOOLEAN DEFAULT FALSE
);

-- Indexes
CREATE UNIQUE INDEX idx_users_email ON users(email) WHERE NOT is_deleted;
CREATE UNIQUE INDEX idx_users_username ON users(username) WHERE NOT is_deleted;
CREATE INDEX idx_users_tier ON users(tier);
CREATE INDEX idx_users_status ON users(status);
CREATE INDEX idx_users_created_at ON users(created_at DESC);
CREATE INDEX idx_users_last_login ON users(last_login DESC);
CREATE INDEX idx_users_email_verified ON users(email_verified);
CREATE INDEX idx_users_tier_created ON users(tier, created_at DESC);

-- Full Text Search
CREATE INDEX idx_users_search ON users USING GIN(
  to_tsvector('english', display_name || ' ' || COALESCE(bio, '') || ' ' || username)
);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
```

---

# CALLS TABLE

## SQL Schema

```sql
CREATE TABLE calls (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  call_id VARCHAR(50) NOT NULL UNIQUE,
  
  -- Participants
  initiator_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  
  -- Call Info
  type VARCHAR(20) DEFAULT 'one-to-one' CHECK (type IN ('one-to-one', 'group')),
  status VARCHAR(30) DEFAULT 'pending' CHECK (status IN ('pending', 'ringing', 'active', 'on-hold', 'ended', 'failed', 'cancelled', 'rejected', 'no-answer')),
  
  -- Timing
  start_time TIMESTAMP,
  end_time TIMESTAMP,
  duration_seconds INTEGER DEFAULT 0,
  
  -- Recording
  recording_id UUID,
  screen_shared BOOLEAN DEFAULT FALSE,
  screen_share_duration_seconds INTEGER DEFAULT 0,
  
  -- Quality Metrics
  audio_quality_score DECIMAL(3, 1),
  video_quality_score DECIMAL(3, 1),
  overall_quality_score DECIMAL(3, 1),
  average_latency_ms INTEGER,
  packet_loss_percentage DECIMAL(5, 2),
  jitter_ms INTEGER,
  
  -- Network Info (JSONB)
  network_info JSONB,
  device_info JSONB,
  
  -- Additional
  failure_reason VARCHAR(255),
  failure_code VARCHAR(50),
  notes TEXT,
  
  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes
CREATE UNIQUE INDEX idx_calls_call_id ON calls(call_id);
CREATE INDEX idx_calls_initiator ON calls(initiator_id, created_at DESC);
CREATE INDEX idx_calls_recipient ON calls(recipient_id, created_at DESC);
CREATE INDEX idx_calls_status ON calls(status, created_at DESC);
CREATE INDEX idx_calls_created_at ON calls(created_at DESC);
CREATE INDEX idx_calls_start_time ON calls(start_time);
CREATE INDEX idx_calls_end_time ON calls(end_time);

-- Trigger
CREATE TRIGGER update_calls_updated_at BEFORE UPDATE ON calls
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
```

---

# STREAMS TABLE

## SQL Schema

```sql
CREATE TABLE streams (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  stream_id VARCHAR(50) NOT NULL UNIQUE,
  stream_key VARCHAR(100) NOT NULL UNIQUE,
  
  -- Streamer
  streamer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  
  -- Stream Info
  title VARCHAR(200) NOT NULL,
  description TEXT,
  category VARCHAR(50) NOT NULL,
  tags TEXT[],
  thumbnail_url VARCHAR(500),
  cover_image_url VARCHAR(500),
  
  -- Status
  status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('scheduled', 'active', 'paused', 'ended')),
  
  -- Timing
  start_time TIMESTAMP,
  end_time TIMESTAMP,
  duration_seconds INTEGER DEFAULT 0,
  scheduled_time TIMESTAMP,
  
  -- Recording
  recording_id UUID,
  
  -- Settings
  is_public BOOLEAN DEFAULT TRUE,
  is_private BOOLEAN DEFAULT FALSE,
  allow_chat BOOLEAN DEFAULT TRUE,
  allow_donations BOOLEAN DEFAULT TRUE,
  moderators UUID[],
  
  -- Quality
  resolution VARCHAR(10) DEFAULT '720p',
  bitrate_kbps INTEGER,
  frame_rate INTEGER DEFAULT 30,
  
  -- Viewer Statistics
  total_viewers INTEGER DEFAULT 0,
  concurrent_viewers INTEGER DEFAULT 0,
  peak_viewers INTEGER DEFAULT 0,
  average_watch_time_minutes INTEGER DEFAULT 0,
  
  -- Engagement
  chat_messages INTEGER DEFAULT 0,
  reactions INTEGER DEFAULT 0,
  subscriptions INTEGER DEFAULT 0,
  donations_count INTEGER DEFAULT 0,
  donations_total DECIMAL(10, 2) DEFAULT 0,
  
  -- Traffic Sources (JSONB)
  traffic_sources JSONB DEFAULT '{}'::jsonb,
  
  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes
CREATE UNIQUE INDEX idx_streams_stream_id ON streams(stream_id);
CREATE INDEX idx_streams_streamer ON streams(streamer_id, created_at DESC);
CREATE INDEX idx_streams_status ON streams(status, created_at DESC);
CREATE INDEX idx_streams_category ON streams(category);
CREATE INDEX idx_streams_created_at ON streams(created_at DESC);
CREATE INDEX idx_streams_concurrent_viewers ON streams(concurrent_viewers DESC);

-- Full Text Search
CREATE INDEX idx_streams_search ON streams USING GIN(
  to_tsvector('english', title || ' ' || COALESCE(description, '') || ' ' || array_to_string(tags, ' '))
);

-- Trigger
CREATE TRIGGER update_streams_updated_at BEFORE UPDATE ON streams
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
```

---

# MESSAGES TABLE

## SQL Schema

```sql
CREATE TABLE messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  message_id VARCHAR(50) NOT NULL UNIQUE,
  
  -- Sender
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  
  -- Conversation
  conversation_id UUID NOT NULL,
  
  -- Content
  content TEXT NOT NULL,
  type VARCHAR(20) DEFAULT 'text' CHECK (type IN ('text', 'image', 'video', 'audio', 'file', 'link', 'emoji', 'system')),
  
  -- Metadata (JSONB)
  metadata JSONB,
  
  -- Reactions (JSONB: {emoji: [user_ids]})
  reactions JSONB DEFAULT '{}',
  
  -- Attachments (JSONB array)
  attachments JSONB DEFAULT '[]',
  
  -- Status
  status VARCHAR(20) DEFAULT 'sent' CHECK (status IN ('sent', 'delivered', 'read', 'failed')),
  
  -- Read tracking (JSONB: [{userId, readAt}, ...])
  read_by JSONB DEFAULT '[]',
  
  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  read_at TIMESTAMP,
  deleted_at TIMESTAMP,
  deleted_by VARCHAR(10),
  
  -- Soft delete
  is_deleted BOOLEAN DEFAULT FALSE
);

-- Indexes
CREATE INDEX idx_messages_conversation ON messages(conversation_id, created_at DESC);
CREATE INDEX idx_messages_sender ON messages(sender_id, created_at DESC);
CREATE INDEX idx_messages_status ON messages(status);
CREATE INDEX idx_messages_created_at ON messages(created_at DESC);

-- Full Text Search
CREATE INDEX idx_messages_search ON messages USING GIN(
  to_tsvector('english', content)
);

-- Trigger
CREATE TRIGGER update_messages_updated_at BEFORE UPDATE ON messages
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
```

---

# CONVERSATIONS TABLE

## SQL Schema

```sql
CREATE TABLE conversations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id VARCHAR(50) NOT NULL UNIQUE,
  
  -- Type
  type VARCHAR(20) DEFAULT 'direct' CHECK (type IN ('direct', 'group')),
  
  -- Direct Members
  direct_members UUID[],
  
  -- Group Info (JSONB)
  group_info JSONB,
  
  -- Last Message
  last_message_id UUID,
  last_message_text TEXT,
  last_message_timestamp TIMESTAMP,
  last_message_sender_username VARCHAR(50),
  
  -- Settings
  is_archived BOOLEAN DEFAULT FALSE,
  is_muted BOOLEAN DEFAULT FALSE,
  is_pinned BOOLEAN DEFAULT FALSE,
  
  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes
CREATE INDEX idx_conversations_direct_members ON conversations USING GIN(direct_members);
CREATE INDEX idx_conversations_type ON conversations(type, updated_at DESC);
CREATE INDEX idx_conversations_updated_at ON conversations(updated_at DESC);
CREATE INDEX idx_conversations_created_at ON conversations(created_at DESC);

-- Trigger
CREATE TRIGGER update_conversations_updated_at BEFORE UPDATE ON conversations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
```

---

# RECORDINGS TABLE

## SQL Schema

```sql
CREATE TABLE recordings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  recording_id VARCHAR(50) NOT NULL UNIQUE,
  
  -- Source
  source_type VARCHAR(20) NOT NULL CHECK (source_type IN ('call', 'stream')),
  source_id VARCHAR(50) NOT NULL,
  
  -- Owner
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  
  -- Details
  title VARCHAR(255),
  description TEXT,
  duration_seconds INTEGER,
  
  -- File Info (JSONB)
  file_info JSONB,
  
  -- Quality
  video_score DECIMAL(3, 1),
  audio_score DECIMAL(3, 1),
  overall_score DECIMAL(3, 1),
  
  -- Privacy
  is_public BOOLEAN DEFAULT FALSE,
  shareable_link VARCHAR(255),
  view_password VARCHAR(255),
  allowed_viewers UUID[],
  
  -- Statistics
  views INTEGER DEFAULT 0,
  downloads INTEGER DEFAULT 0,
  
  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMP,
  deleted_at TIMESTAMP
);

-- Indexes
CREATE UNIQUE INDEX idx_recordings_recording_id ON recordings(recording_id);
CREATE INDEX idx_recordings_owner ON recordings(owner_id, created_at DESC);
CREATE INDEX idx_recordings_source ON recordings(source_type, source_id);
CREATE INDEX idx_recordings_expires_at ON recordings(expires_at);
```

---

# NOTIFICATIONS TABLE

## SQL Schema

```sql
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  notification_id VARCHAR(50) NOT NULL UNIQUE,
  
  -- Recipient
  recipient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  
  -- Details
  type VARCHAR(50) NOT NULL,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  
  -- Related Entity (JSONB)
  related_entity JSONB,
  
  -- Sender
  sender_id UUID REFERENCES users(id) ON DELETE SET NULL,
  sender_username VARCHAR(50),
  sender_display_name VARCHAR(50),
  sender_avatar_url VARCHAR(500),
  
  -- Status
  is_read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP,
  priority VARCHAR(20) DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'critical')),
  
  -- Channels (JSONB)
  channels JSONB DEFAULT '{}',
  
  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMP
);

-- Indexes
CREATE INDEX idx_notifications_recipient ON notifications(recipient_id, created_at DESC);
CREATE INDEX idx_notifications_recipient_unread ON notifications(recipient_id, is_read);
CREATE INDEX idx_notifications_type ON notifications(type);
CREATE INDEX idx_notifications_created_at ON notifications(created_at DESC);
```

---

# ANALYTICS_EVENTS TABLE

## SQL Schema

```sql
CREATE TABLE analytics_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id VARCHAR(50) NOT NULL UNIQUE,
  
  -- Event
  event_type VARCHAR(50) NOT NULL,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  
  -- Metadata (JSONB)
  metadata JSONB,
  
  -- Device & Location (JSONB)
  device JSONB,
  location JSONB,
  
  -- Timestamp
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes
CREATE INDEX idx_analytics_event_type ON analytics_events(event_type, timestamp DESC);
CREATE INDEX idx_analytics_user ON analytics_events(user_id, timestamp DESC);
CREATE INDEX idx_analytics_timestamp ON analytics_events(timestamp DESC);
```

---

# RELATIONSHIPS DIAGRAM

```
users (1) ──→ (N) calls (initiator, recipient)
users (1) ──→ (N) streams
users (1) ──→ (N) messages
users (1) ──→ (N) recordings
users (1) ──→ (N) notifications
users (1) ──→ (N) analytics_events

calls (1) ──→ (1) recordings
streams (1) ──→ (1) recordings
messages (N) ──→ (1) conversations
conversations (N) ──→ (N) users (members)
```

---

# DATA TYPES MAPPING

| PostgreSQL | Use Case |
|------------|----------|
| UUID | Primary keys, foreign keys |
| VARCHAR(n) | Fixed-length strings |
| TEXT | Long text content |
| INTEGER | Counters, integers |
| DECIMAL(p,s) | Money, precise decimals |
| BOOLEAN | True/false flags |
| TIMESTAMP | Dates and times |
| JSONB | Flexible nested data |
| TEXT[] | Arrays of strings |
| UUID[] | Arrays of UUIDs |

---

# BACKUP STRATEGY

## Daily Backups
```sql
pg_dump videostream_production > backup_$(date +%Y%m%d).sql
```

## Replication
```
Primary Server: videostream-db-primary
Replica Server: videostream-db-replica
Replication Lag: < 1 second
```

## Recovery
```sql
-- Full Recovery
psql videostream_production < backup_20240115.sql

-- Point-in-Time Recovery
-- Use WAL (Write-Ahead Logging)
```

---

# PERFORMANCE TUNING

## Connection Settings
```sql
-- postgresql.conf
max_connections = 200
shared_buffers = 256MB
effective_cache_size = 1GB
maintenance_work_mem = 64MB
```

## Query Optimization
```sql
-- Analyze query plans
EXPLAIN ANALYZE SELECT * FROM users WHERE email = 'test@example.com';

-- Vacuum
VACUUM ANALYZE;
```

---

# MIGRATION FROM MONGODB

## Tools
- pgloader (MongoDB → PostgreSQL)
- Liquibase (Schema versioning)
- Flyway (Database migrations)

## Steps
1. Install pgloader
2. Create PostgreSQL schema
3. Run migration: `pgloader mongodb:// postgresql://`
4. Verify data integrity
5. Update application connection
6. Run integration tests

---

**Last Updated:** January 15, 2024
**Version:** 1.0
**Status:** Production Ready
**Database:** PostgreSQL 13+
