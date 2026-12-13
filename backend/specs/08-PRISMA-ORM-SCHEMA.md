# Prisma ORM Schema & Setup

## Overview
Complete Prisma ORM setup for VideoStream Pro with PostgreSQL database.

---

## Installation & Setup

### 1. Install Prisma
```bash
npm install @prisma/client
npm install -D prisma
```

### 2. Initialize Prisma
```bash
npx prisma init
```

This creates:
- `prisma/schema.prisma` - Database schema
- `.env` - Environment variables

### 3. Configure Database Connection

**Update `.env`:**
```env
DATABASE_URL="postgresql://videostream:password@localhost:5432/videostream_production?schema=public"

# Optional
DATABASE_POOL_SIZE=20
DATABASE_POOL_TIMEOUT=30
DATABASE_POOL_IDLE_TIMEOUT=30
```

---

## Complete Prisma Schema

```prisma
// prisma/schema.prisma

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// ============================================================================
// USERS MODEL
// ============================================================================

model User {
  id                       String    @id @default(uuid())
  
  // Authentication
  email                    String    @unique
  username                 String    @unique @db.VarChar(20)
  passwordHash             String    @map("password_hash")
  
  // Profile
  displayName              String    @map("display_name") @db.VarChar(50)
  bio                      String?   @db.Text
  avatarUrl                String?   @map("avatar_url") @db.VarChar(500)
  coverImageUrl            String?   @map("cover_image_url") @db.VarChar(500)
  
  // Contact
  phoneNumber              String?   @map("phone_number") @db.VarChar(20)
  phoneVerified            Boolean   @default(false) @map("phone_verified")
  address                  String?   @db.VarChar(255)
  country                  String?   @db.VarChar(100)
  
  // Account
  tier                     Tier      @default(FREE)
  status                   UserStatus @default(ACTIVE)
  
  // Verification
  emailVerified            Boolean   @default(false) @map("email_verified")
  emailVerificationToken   String?   @map("email_verification_token") @db.VarChar(255)
  emailVerificationExpires DateTime? @map("email_verification_expires")
  identityVerified         Boolean   @default(false) @map("identity_verified")
  streamerBadge            Boolean   @default(false) @map("streamer_badge")
  
  // 2FA
  twoFactorEnabled         Boolean   @default(false) @map("two_factor_enabled")
  twoFactorMethod          TwoFAMethod? @map("two_factor_method")
  twoFactorSecret          String?   @map("two_factor_secret") @db.VarChar(255)
  twoFactorBackupCodes     String[]  @map("two_factor_backup_codes")
  
  // Password Reset
  passwordResetToken       String?   @map("password_reset_token") @db.VarChar(255)
  passwordResetExpires     DateTime? @map("password_reset_expires")
  passwordChangedAt        DateTime? @map("password_changed_at")
  
  // Preferences
  language                 String    @default("en") @db.VarChar(10)
  timezone                 String    @default("UTC") @db.VarChar(50)
  theme                    Theme     @default(DARK)
  notifications            NotificationPreference @default(ALL)
  
  // Privacy
  profileVisibility        ProfileVisibility @default(PUBLIC) @map("profile_visibility")
  allowDirectMessages      Boolean   @default(true) @map("allow_direct_messages")
  showOnlineStatus         Boolean   @default(true) @map("show_online_status")
  allowCallNotifications   Boolean   @default(true) @map("allow_call_notifications")
  allowAnalyticsTracking   Boolean   @default(true) @map("allow_analytics_tracking")
  
  // Social Links
  socialLinks              Json      @default("{}") @map("social_links")
  
  // Statistics
  totalCalls               Int       @default(0) @map("total_calls")
  totalStreams             Int       @default(0) @map("total_streams")
  totalFollowers           Int       @default(0) @map("total_followers")
  totalFollowing           Int       @default(0) @map("total_following")
  totalDonationsReceived   Decimal   @default(0) @db.Decimal(10, 2) @map("total_donations_received")
  totalHoursStreamed       Decimal   @default(0) @db.Decimal(10, 2) @map("total_hours_streamed")
  
  // Timestamps
  createdAt                DateTime  @default(now()) @map("created_at")
  updatedAt                DateTime  @updatedAt @map("updated_at")
  lastLogin                DateTime? @map("last_login")
  lastActive               DateTime? @map("last_active")
  deletedAt                DateTime? @map("deleted_at")
  deleteScheduledFor       DateTime? @map("delete_scheduled_for")
  isDeleted                Boolean   @default(false) @map("is_deleted")
  
  // Relations
  initiatedCalls           Call[]    @relation("InitiatorCalls")
  receivedCalls            Call[]    @relation("RecipientCalls")
  streams                  Stream[]
  sentMessages             Message[]
  createdConversations     Conversation[]
  recordings               Recording[]
  notifications            Notification[]
  analyticsEvents          AnalyticsEvent[]
  
  // Followers/Following (self-referential)
  followers                User[]    @relation("UserFollows", references: [id])
  following                User[]    @relation("UserFollows", references: [id])
  
  @@index([email])
  @@index([username])
  @@index([tier])
  @@index([status])
  @@index([createdAt])
  @@index([lastLogin])
  @@index([emailVerified])
  @@fulltext([displayName, bio, username])
}

// Enums for User
enum Tier {
  FREE
  PREMIUM
  STREAMER
  ENTERPRISE
}

enum UserStatus {
  ACTIVE
  INACTIVE
  SUSPENDED
  DELETED
}

enum TwoFAMethod {
  EMAIL
  SMS
  TOTP
}

enum Theme {
  LIGHT
  DARK
}

enum NotificationPreference {
  ALL
  IMPORTANT
  NONE
}

enum ProfileVisibility {
  PUBLIC
  FRIENDS
  PRIVATE
}

// ============================================================================
// CALLS MODEL
// ============================================================================

model Call {
  id                    String    @id @default(uuid())
  callId                String    @unique @map("call_id") @db.VarChar(50)
  
  // Participants
  initiatorId           String    @map("initiator_id")
  initiator             User      @relation("InitiatorCalls", fields: [initiatorId], references: [id], onDelete: Cascade)
  
  recipientId           String    @map("recipient_id")
  recipient             User      @relation("RecipientCalls", fields: [recipientId], references: [id], onDelete: Cascade)
  
  // Call Info
  type                  CallType  @default(ONE_TO_ONE)
  status                CallStatus @default(PENDING)
  
  // Timing
  startTime             DateTime? @map("start_time")
  endTime               DateTime? @map("end_time")
  durationSeconds       Int       @default(0) @map("duration_seconds")
  
  // Recording
  recordingId           String?   @map("recording_id")
  recording             Recording? @relation(fields: [recordingId], references: [id])
  screenShared          Boolean   @default(false) @map("screen_shared")
  screenShareDurationSeconds Int @default(0) @map("screen_share_duration_seconds")
  
  // Quality Metrics
  audioQualityScore     Decimal?  @db.Decimal(3, 1) @map("audio_quality_score")
  videoQualityScore     Decimal?  @db.Decimal(3, 1) @map("video_quality_score")
  overallQualityScore   Decimal?  @db.Decimal(3, 1) @map("overall_quality_score")
  averageLatencyMs      Int?      @map("average_latency_ms")
  packetLossPercentage  Decimal?  @db.Decimal(5, 2) @map("packet_loss_percentage")
  jitterMs              Int?      @map("jitter_ms")
  
  // Network & Device Info
  networkInfo           Json?     @map("network_info")
  deviceInfo            Json?     @map("device_info")
  
  // Additional
  failureReason         String?   @db.VarChar(255) @map("failure_reason")
  failureCode           String?   @db.VarChar(50) @map("failure_code")
  notes                 String?   @db.Text
  
  // Timestamps
  createdAt             DateTime  @default(now()) @map("created_at")
  updatedAt             DateTime  @updatedAt @map("updated_at")
  
  @@index([initiatorId])
  @@index([recipientId])
  @@index([status])
  @@index([createdAt])
  @@index([startTime])
  @@index([endTime])
}

enum CallType {
  ONE_TO_ONE
  GROUP
}

enum CallStatus {
  PENDING
  RINGING
  ACTIVE
  ON_HOLD
  ENDED
  FAILED
  CANCELLED
  REJECTED
  NO_ANSWER
}

// ============================================================================
// STREAMS MODEL
// ============================================================================

model Stream {
  id                    String    @id @default(uuid())
  streamId              String    @unique @map("stream_id") @db.VarChar(50)
  streamKey             String    @unique @map("stream_key") @db.VarChar(100)
  
  // Streamer
  streamerId            String    @map("streamer_id")
  streamer              User      @relation(fields: [streamerId], references: [id], onDelete: Cascade)
  
  // Stream Info
  title                 String    @db.VarChar(200)
  description           String?   @db.Text
  category              String    @db.VarChar(50)
  tags                  String[]
  thumbnailUrl          String?   @map("thumbnail_url") @db.VarChar(500)
  coverImageUrl         String?   @map("cover_image_url") @db.VarChar(500)
  
  // Status
  status                StreamStatus @default(ACTIVE)
  
  // Timing
  startTime             DateTime? @map("start_time")
  endTime               DateTime? @map("end_time")
  durationSeconds       Int       @default(0) @map("duration_seconds")
  scheduledTime         DateTime? @map("scheduled_time")
  
  // Recording
  recordingId           String?   @map("recording_id")
  recording             Recording? @relation(fields: [recordingId], references: [id])
  
  // Settings
  isPublic              Boolean   @default(true) @map("is_public")
  isPrivate             Boolean   @default(false) @map("is_private")
  allowChat             Boolean   @default(true) @map("allow_chat")
  allowDonations        Boolean   @default(true) @map("allow_donations")
  moderators            String[]
  
  // Quality
  resolution            String    @default("720p") @db.VarChar(10)
  bitratekbps           Int?      @map("bitrate_kbps")
  frameRate             Int       @default(30) @map("frame_rate")
  
  // Viewer Statistics
  totalViewers          Int       @default(0) @map("total_viewers")
  concurrentViewers     Int       @default(0) @map("concurrent_viewers")
  peakViewers           Int       @default(0) @map("peak_viewers")
  averageWatchTimeMinutes Int    @default(0) @map("average_watch_time_minutes")
  
  // Engagement
  chatMessages          Int       @default(0) @map("chat_messages")
  reactions             Int       @default(0)
  subscriptions         Int       @default(0)
  donationsCount        Int       @default(0) @map("donations_count")
  donationsTotal        Decimal   @default(0) @db.Decimal(10, 2) @map("donations_total")
  
  // Traffic Sources
  trafficSources        Json      @default("{}") @map("traffic_sources")
  
  // Timestamps
  createdAt             DateTime  @default(now()) @map("created_at")
  updatedAt             DateTime  @updatedAt @map("updated_at")
  
  @@index([streamerId])
  @@index([status])
  @@index([category])
  @@index([createdAt])
  @@index([concurrentViewers])
  @@fulltext([title, description])
}

enum StreamStatus {
  SCHEDULED
  ACTIVE
  PAUSED
  ENDED
}

// ============================================================================
// MESSAGES MODEL
// ============================================================================

model Message {
  id                    String    @id @default(uuid())
  messageId             String    @unique @map("message_id") @db.VarChar(50)
  
  // Sender
  senderId              String    @map("sender_id")
  sender                User      @relation(fields: [senderId], references: [id], onDelete: Cascade)
  
  // Conversation
  conversationId        String    @map("conversation_id")
  conversation          Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  
  // Content
  content               String    @db.Text
  type                  MessageType @default(TEXT)
  
  // Metadata
  metadata              Json?
  
  // Reactions
  reactions             Json      @default("{}") // {emoji: [userId1, userId2]}
  
  // Attachments
  attachments           Json      @default("[]")
  
  // Status
  status                MessageStatus @default(SENT)
  
  // Read tracking
  readBy                Json      @default("[]") // [{userId, readAt}, ...]
  
  // Timestamps
  createdAt             DateTime  @default(now()) @map("created_at")
  updatedAt             DateTime  @updatedAt @map("updated_at")
  readAt                DateTime? @map("read_at")
  deletedAt             DateTime? @map("deleted_at")
  deletedBy             String?   @map("deleted_by") @db.VarChar(10)
  isDeleted             Boolean   @default(false) @map("is_deleted")
  
  @@index([conversationId])
  @@index([senderId])
  @@index([status])
  @@index([createdAt])
  @@fulltext([content])
}

enum MessageType {
  TEXT
  IMAGE
  VIDEO
  AUDIO
  FILE
  LINK
  EMOJI
  SYSTEM
}

enum MessageStatus {
  SENT
  DELIVERED
  READ
  FAILED
}

// ============================================================================
// CONVERSATIONS MODEL
// ============================================================================

model Conversation {
  id                    String    @id @default(uuid())
  conversationId        String    @unique @map("conversation_id") @db.VarChar(50)
  
  // Type
  type                  ConversationType @default(DIRECT)
  
  // Direct Members
  directMembers         String[]  @map("direct_members")
  
  // Group Info
  groupInfo             Json?     @map("group_info")
  
  // Last Message
  lastMessageId         String?   @map("last_message_id")
  lastMessageText       String?   @map("last_message_text") @db.Text
  lastMessageTimestamp  DateTime? @map("last_message_timestamp")
  lastMessageSenderUsername String? @map("last_message_sender_username") @db.VarChar(50)
  
  // Settings
  isArchived            Boolean   @default(false) @map("is_archived")
  isMuted               Boolean   @default(false) @map("is_muted")
  isPinned              Boolean   @default(false) @map("is_pinned")
  
  // Relations
  messages              Message[]
  
  // Timestamps
  createdAt             DateTime  @default(now()) @map("created_at")
  updatedAt             DateTime  @updatedAt @map("updated_at")
  
  @@index([type])
  @@index([updatedAt])
  @@index([createdAt])
}

enum ConversationType {
  DIRECT
  GROUP
}

// ============================================================================
// RECORDINGS MODEL
// ============================================================================

model Recording {
  id                    String    @id @default(uuid())
  recordingId           String    @unique @map("recording_id") @db.VarChar(50)
  
  // Source
  sourceType            RecordingSourceType @map("source_type")
  sourceId              String    @map("source_id") @db.VarChar(50)
  
  // Owner
  ownerId               String    @map("owner_id")
  owner                 User      @relation(fields: [ownerId], references: [id], onDelete: Cascade)
  
  // Details
  title                 String?   @db.VarChar(255)
  description           String?   @db.Text
  durationSeconds       Int?      @map("duration_seconds")
  
  // File Info
  fileInfo              Json?     @map("file_info")
  
  // Quality
  videoScore            Decimal?  @db.Decimal(3, 1) @map("video_score")
  audioScore            Decimal?  @db.Decimal(3, 1) @map("audio_score")
  overallScore          Decimal?  @db.Decimal(3, 1) @map("overall_score")
  
  // Privacy
  isPublic              Boolean   @default(false) @map("is_public")
  shareableLink         String?   @map("shareable_link") @db.VarChar(255)
  viewPassword          String?   @map("view_password") @db.VarChar(255)
  allowedViewers        String[]  @map("allowed_viewers")
  
  // Statistics
  views                 Int       @default(0)
  downloads             Int       @default(0)
  
  // Relations
  calls                 Call[]
  streams               Stream[]
  
  // Timestamps
  createdAt             DateTime  @default(now()) @map("created_at")
  expiresAt             DateTime? @map("expires_at")
  deletedAt             DateTime? @map("deleted_at")
  
  @@index([ownerId])
  @@index([sourceType, sourceId])
  @@index([expiresAt])
}

enum RecordingSourceType {
  CALL
  STREAM
}

// ============================================================================
// NOTIFICATIONS MODEL
// ============================================================================

model Notification {
  id                    String    @id @default(uuid())
  notificationId        String    @unique @map("notification_id") @db.VarChar(50)
  
  // Recipient
  recipientId           String    @map("recipient_id")
  recipient             User      @relation(fields: [recipientId], references: [id], onDelete: Cascade)
  
  // Details
  type                  String    @db.VarChar(50)
  title                 String    @db.VarChar(255)
  message               String    @db.Text
  
  // Related Entity
  relatedEntity         Json?     @map("related_entity")
  
  // Sender
  senderId              String?   @map("sender_id")
  senderUsername        String?   @map("sender_username") @db.VarChar(50)
  senderDisplayName     String?   @map("sender_display_name") @db.VarChar(50)
  senderAvatarUrl       String?   @map("sender_avatar_url") @db.VarChar(500)
  
  // Status
  isRead                Boolean   @default(false) @map("is_read")
  readAt                DateTime? @map("read_at")
  priority              NotificationPriority @default(NORMAL)
  
  // Channels
  channels              Json      @default("{}") // {email: true, push: true, in_app: true}
  
  // Timestamps
  createdAt             DateTime  @default(now()) @map("created_at")
  expiresAt             DateTime? @map("expires_at")
  
  @@index([recipientId])
  @@index([recipientId, isRead])
  @@index([type])
  @@index([createdAt])
}

enum NotificationPriority {
  LOW
  NORMAL
  HIGH
  CRITICAL
}

// ============================================================================
// ANALYTICS_EVENTS MODEL
// ============================================================================

model AnalyticsEvent {
  id                    String    @id @default(uuid())
  eventId               String    @unique @map("event_id") @db.VarChar(50)
  
  // Event
  eventType             String    @map("event_type") @db.VarChar(50)
  userId                String?   @map("user_id")
  user                  User?     @relation(fields: [userId], references: [id], onDelete: SetNull)
  
  // Metadata
  metadata              Json?
  
  // Device & Location
  device                Json?
  location              Json?
  
  // Timestamp
  timestamp             DateTime  @default(now())
  
  @@index([eventType])
  @@index([userId])
  @@index([timestamp])
}
```

---

## Prisma Migration Commands

### Create Initial Migration
```bash
npx prisma migrate dev --name init
```

### Create Migration After Schema Changes
```bash
npx prisma migrate dev --name add_new_fields
```

### Deploy Migration to Production
```bash
npx prisma migrate deploy
```

### Reset Database (Development Only)
```bash
npx prisma migrate reset
```

### View Migration Status
```bash
npx prisma migrate status
```

---

## Prisma Client Setup

### Initialize Prisma Client
```javascript
// lib/prisma.js
import { PrismaClient } from '@prisma/client';

let prisma: PrismaClient;

if (process.env.NODE_ENV === 'production') {
  prisma = new PrismaClient();
} else {
  if (!global.prisma) {
    global.prisma = new PrismaClient();
  }
  prisma = global.prisma;
}

export default prisma;
```

### Environment Setup
```env
# .env
DATABASE_URL="postgresql://videostream:password@localhost:5432/videostream_production?schema=public"
DATABASE_POOL_SIZE=20
NODE_ENV=development
```

---

## Common Prisma Queries

### Create User
```javascript
const user = await prisma.user.create({
  data: {
    email: 'john@example.com',
    username: 'johndoe',
    displayName: 'John Doe',
    passwordHash: hashedPassword,
    tier: 'PREMIUM',
    language: 'en'
  }
});
```

### Find User with Relations
```javascript
const user = await prisma.user.findUnique({
  where: { email: 'john@example.com' },
  include: {
    streams: {
      where: { status: 'ACTIVE' },
      take: 10
    },
    followers: true,
    following: true
  }
});
```

### Update User Profile
```javascript
const updated = await prisma.user.update({
  where: { id: userId },
  data: {
    displayName: 'New Name',
    bio: 'Updated bio',
    avatarUrl: 'https://...',
    tier: 'STREAMER'
  }
});
```

### Delete User (Soft Delete)
```javascript
const deleted = await prisma.user.update({
  where: { id: userId },
  data: {
    isDeleted: true,
    deletedAt: new Date()
  }
});
```

---

## Prisma Transactions

### Multiple Operations in Transaction
```javascript
const result = await prisma.$transaction(async (prisma) => {
  // Create user
  const user = await prisma.user.create({
    data: {
      email: 'test@example.com',
      username: 'test',
      displayName: 'Test User',
      passwordHash: 'hashed'
    }
  });

  // Create notification
  const notification = await prisma.notification.create({
    data: {
      recipientId: user.id,
      type: 'WELCOME',
      title: 'Welcome!',
      message: 'Welcome to VideoStream Pro',
      priority: 'HIGH'
    }
  });

  return { user, notification };
});
```

### Transaction with Error Handling
```javascript
try {
  const result = await prisma.$transaction(async (prisma) => {
    const call = await prisma.call.create({
      data: {
        callId: generateCallId(),
        initiatorId: userId,
        recipientId: recipientId,
        status: 'PENDING'
      }
    });

    await prisma.user.update({
      where: { id: initiatorId },
      data: { totalCalls: { increment: 1 } }
    });

    return call;
  });
} catch (error) {
  console.error('Transaction failed:', error);
}
```

---

## Prisma Middleware

### Add Middleware for Logging
```javascript
prisma.$use(async (params, next) => {
  const before = Date.now();
  const result = await next(params);
  const after = Date.now();
  
  console.log(`Query ${params.model}.${params.action} took ${after - before}ms`);
  return result;
});
```

### Middleware for Soft Deletes
```javascript
prisma.$use(async (params, next) => {
  if (params.model === 'User' && params.action === 'findUnique') {
    params.where = { ...params.where, isDeleted: false };
  }
  
  if (params.model === 'User' && params.action === 'findMany') {
    params.where = { ...params.where, isDeleted: false };
  }
  
  return next(params);
});
```

---

## Prisma Performance Tips

### Use `select` Instead of `include`
```javascript
// Better - only get needed fields
const user = await prisma.user.findUnique({
  where: { id: userId },
  select: {
    id: true,
    email: true,
    displayName: true,
    streams: {
      select: {
        id: true,
        title: true,
        status: true
      }
    }
  }
});

// Avoid - gets all fields
const user = await prisma.user.findUnique({
  where: { id: userId },
  include: { streams: true }
});
```

### Use Pagination
```javascript
const pageSize = 20;
const page = 1;

const users = await prisma.user.findMany({
  skip: (page - 1) * pageSize,
  take: pageSize,
  orderBy: { createdAt: 'desc' }
});

const total = await prisma.user.count();
```

### Use Batch Operations
```javascript
// Update multiple records
const updated = await prisma.user.updateMany({
  where: { tier: 'FREE' },
  data: { notificationPreference: 'IMPORTANT' }
});
```

### Use Raw Queries for Complex Operations
```javascript
const result = await prisma.$queryRaw`
  SELECT u.id, u.email, COUNT(c.id) as total_calls
  FROM users u
  LEFT JOIN calls c ON u.id = c.initiator_id
  WHERE u.tier = $1
  GROUP BY u.id
  ORDER BY total_calls DESC
  LIMIT 10
`;
```

---

## Prisma with TypeScript

### Type-safe Service Class
```typescript
import { PrismaClient, User, Call, Stream } from '@prisma/client';

export class UserService {
  private prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async createUser(data: {
    email: string;
    username: string;
    displayName: string;
    passwordHash: string;
  }): Promise<User> {
    return this.prisma.user.create({ data });
  }

  async getUserProfile(userId: string): Promise<User | null> {
    return this.prisma.user.findUnique({
      where: { id: userId }
    });
  }

  async updateUserProfile(
    userId: string,
    data: Partial<User>
  ): Promise<User> {
    return this.prisma.user.update({
      where: { id: userId },
      data
    });
  }

  async getUserCalls(userId: string, limit: number = 20): Promise<Call[]> {
    return this.prisma.call.findMany({
      where: {
        OR: [
          { initiatorId: userId },
          { recipientId: userId }
        ]
      },
      orderBy: { createdAt: 'desc' },
      take: limit
    });
  }

  async searchUsers(query: string): Promise<User[]> {
    return this.prisma.user.findMany({
      where: {
        OR: [
          { displayName: { search: query } },
          { username: { search: query } },
          { bio: { search: query } }
        ]
      },
      take: 10
    });
  }
}
```

---

## Prisma Studio

### View Database in GUI
```bash
npx prisma studio
```

Opens browser at `http://localhost:5555` to view and edit data.

---

## Best Practices

### 1. Connection Pooling
```env
DATABASE_URL="postgresql://user:password@localhost:5432/db?schema=public&connection_limit=20"
```

### 2. Use Async/Await
```javascript
// Good
const user = await prisma.user.findUnique({
  where: { id: userId }
});

// Avoid
prisma.user.findUnique({ where: { id: userId } }).then(user => {});
```

### 3. Error Handling
```javascript
import { PrismaClientKnownRequestError } from '@prisma/client/runtime';

try {
  const user = await prisma.user.create({
    data: {
      email: 'test@example.com',
      username: 'test',
      displayName: 'Test',
      passwordHash: 'hash'
    }
  });
} catch (error) {
  if (error instanceof PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      // Unique constraint violation
      console.error('User already exists');
    }
  }
}
```

### 4. Use Composable Queries
```javascript
function withUserStreams(query) {
  return query.include({
    streams: { where: { status: 'ACTIVE' } }
  });
}

const user = await withUserStreams(
  prisma.user.findUnique({ where: { id: userId } })
);
```

### 5. Separate Business Logic from Database Access
```javascript
// database.js
export async function getUserById(prisma, userId) {
  return prisma.user.findUnique({ where: { id: userId } });
}

// service.js
export async function getActiveStreams(prisma, userId) {
  const user = await getUserById(prisma, userId);
  return prisma.stream.findMany({
    where: { streamerId: userId, status: 'ACTIVE' }
  });
}
```

---

## Migration from MongoDB to Prisma

### Step 1: Create Prisma Schema (Already Done - See Above)

### Step 2: Create Initial Migration
```bash
npx prisma migrate dev --name init
```

### Step 3: Seed Database (Optional)
```javascript
// prisma/seed.js
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  // Seed data here
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
```

### Step 4: Run Seed
```bash
npx prisma db seed
```

---

## Deployment Checklist

- [ ] Update `DATABASE_URL` with production database
- [ ] Enable SSL: `?sslmode=require`
- [ ] Set `NODE_ENV=production`
- [ ] Run migrations: `npx prisma migrate deploy`
- [ ] Verify connection pooling
- [ ] Enable query logging in production
- [ ] Set up backup strategy
- [ ] Configure monitoring
- [ ] Test rollback procedure

---

**Last Updated:** January 15, 2024
**Version:** 1.0
**Status:** Production Ready
**ORM:** Prisma 5.0+
**Database:** PostgreSQL 13+
