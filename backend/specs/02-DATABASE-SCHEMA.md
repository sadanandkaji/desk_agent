# Database Schema Specification

## Overview
Complete MongoDB database schema for VideoStream Pro.

## Database Name
```
videostream_production  (production)
videostream_staging     (staging)
videostream_dev         (development)
```

---

# USERS COLLECTION

## Collection Name
```
users
```

## Schema Definition

```javascript
{
  _id: ObjectId,
  
  // Authentication & Credentials
  email: {
    type: String,
    unique: true,
    lowercase: true,
    required: true,
    index: true
  },
  username: {
    type: String,
    unique: true,
    required: true,
    index: true,
    minlength: 3,
    maxlength: 20
  },
  password: {
    type: String,
    required: true,
    select: false,
    minlength: 60  // bcrypt hash
  },
  
  // Profile Information
  displayName: {
    type: String,
    required: true,
    maxlength: 50
  },
  bio: {
    type: String,
    maxlength: 500,
    default: ''
  },
  avatar: {
    url: String,
    uploadedAt: Date,
    fileSize: Number,
    fileType: String
  },
  coverImage: {
    url: String,
    uploadedAt: Date,
    fileSize: Number,
    fileType: String
  },
  
  // Contact Information
  phoneNumber: String,
  phoneVerified: {
    type: Boolean,
    default: false
  },
  address: String,
  country: String,
  
  // Account Information
  tier: {
    type: String,
    enum: ['free', 'premium', 'streamer', 'enterprise'],
    default: 'free',
    index: true
  },
  status: {
    type: String,
    enum: ['active', 'inactive', 'suspended', 'deleted'],
    default: 'active',
    index: true
  },
  
  // Email & Identity Verification
  emailVerified: {
    type: Boolean,
    default: false
  },
  emailVerificationToken: String,
  emailVerificationExpires: Date,
  
  identityVerified: {
    type: Boolean,
    default: false
  },
  streamerBadge: {
    type: Boolean,
    default: false
  },
  
  // Two-Factor Authentication
  twoFactorEnabled: {
    type: Boolean,
    default: false
  },
  twoFactorMethod: {
    type: String,
    enum: ['email', 'sms', 'totp'],
    default: 'email'
  },
  twoFactorSecret: String,
  twoFactorBackupCodes: [String],
  
  // Password Reset
  passwordResetToken: String,
  passwordResetExpires: Date,
  passwordChangedAt: Date,
  
  // User Preferences
  preferences: {
    language: {
      type: String,
      default: 'en'
    },
    timezone: {
      type: String,
      default: 'UTC'
    },
    theme: {
      type: String,
      enum: ['light', 'dark'],
      default: 'dark'
    },
    notifications: {
      type: String,
      enum: ['all', 'important', 'none'],
      default: 'all'
    }
  },
  
  // Privacy Settings
  privacySettings: {
    profileVisibility: {
      type: String,
      enum: ['public', 'friends', 'private'],
      default: 'public'
    },
    allowDirectMessages: {
      type: Boolean,
      default: true
    },
    showOnlineStatus: {
      type: Boolean,
      default: true
    },
    allowCallNotifications: {
      type: Boolean,
      default: true
    },
    allowAnalyticsTracking: {
      type: Boolean,
      default: true
    }
  },
  
  // Social Links
  socialLinks: {
    twitter: String,
    instagram: String,
    youtube: String,
    twitch: String,
    linkedin: String,
    website: String
  },
  
  // Statistics
  statistics: {
    totalCalls: {
      type: Number,
      default: 0
    },
    totalStreams: {
      type: Number,
      default: 0
    },
    totalFollowers: {
      type: Number,
      default: 0
    },
    totalFollowing: {
      type: Number,
      default: 0
    },
    totalDonationsReceived: {
      type: Number,
      default: 0
    },
    totalHoursStreamed: {
      type: Number,
      default: 0
    }
  },
  
  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  updatedAt: {
    type: Date,
    default: Date.now
  },
  lastLogin: Date,
  lastActive: Date,
  
  // Account Deletion (Soft Delete)
  deletedAt: Date,
  deleteScheduledFor: Date
}
```

## Indexes
```javascript
// Primary indexes
db.users.createIndex({ email: 1 }, { unique: true })
db.users.createIndex({ username: 1 }, { unique: true })

// Search indexes
db.users.createIndex({ displayName: 'text', bio: 'text' })

// Query optimization
db.users.createIndex({ tier: 1, createdAt: -1 })
db.users.createIndex({ status: 1 })
db.users.createIndex({ lastLogin: -1 })
db.users.createIndex({ createdAt: -1 })

// Performance
db.users.createIndex({ emailVerified: 1 })
db.users.createIndex({ twoFactorEnabled: 1 })
```

---

# CALLS COLLECTION

## Collection Name
```
calls
```

## Schema Definition

```javascript
{
  _id: ObjectId,
  
  // Call Identification
  callId: {
    type: String,
    unique: true,
    required: true,
    index: true
  },
  
  // Participants
  initiator: {
    userId: {
      type: ObjectId,
      ref: 'users',
      required: true,
      index: true
    },
    username: String,
    displayName: String,
    avatar: String
  },
  
  recipient: {
    userId: {
      type: ObjectId,
      ref: 'users',
      required: true,
      index: true
    },
    username: String,
    displayName: String,
    avatar: String
  },
  
  participants: [
    {
      userId: {
        type: ObjectId,
        ref: 'users'
      },
      joinTime: Date,
      leaveTime: Date,
      status: {
        type: String,
        enum: ['invited', 'active', 'left']
      }
    }
  ],
  
  // Call Information
  type: {
    type: String,
    enum: ['one-to-one', 'group'],
    default: 'one-to-one'
  },
  
  status: {
    type: String,
    enum: ['pending', 'ringing', 'active', 'on-hold', 'ended', 'failed', 'cancelled', 'rejected', 'no-answer'],
    default: 'pending',
    index: true
  },
  
  // Timing
  startTime: Date,
  endTime: Date,
  duration: {
    type: Number,
    default: 0  // in seconds
  },
  
  // Recording
  recordingId: {
    type: ObjectId,
    ref: 'recordings'
  },
  screenShared: {
    type: Boolean,
    default: false
  },
  screenShareDuration: {
    type: Number,
    default: 0  // in seconds
  },
  
  // Quality Metrics
  quality: {
    audioQualityScore: {
      type: Number,
      min: 0,
      max: 5,
      default: 0
    },
    videoQualityScore: {
      type: Number,
      min: 0,
      max: 5,
      default: 0
    },
    overallQualityScore: {
      type: Number,
      min: 0,
      max: 5,
      default: 0
    },
    averageLatency: {
      type: Number,
      default: 0  // in milliseconds
    },
    packetLoss: {
      type: Number,
      default: 0  // in percentage
    },
    jitter: {
      type: Number,
      default: 0  // in milliseconds
    }
  },
  
  // Network Information
  network: {
    initiatorIP: String,
    initiatorISP: String,
    initiatorCountry: String,
    recipientIP: String,
    recipientISP: String,
    recipientCountry: String,
    connectionType: {
      type: String,
      enum: ['wifi', 'mobile', 'fiber', 'ethernet', 'unknown'],
      default: 'unknown'
    }
  },
  
  // Device Information
  deviceInfo: {
    initiator: {
      device: String,
      os: String,
      browser: String,
      osVersion: String
    },
    recipient: {
      device: String,
      os: String,
      browser: String,
      osVersion: String
    }
  },
  
  // Additional Information
  failureReason: String,
  failureCode: String,
  notes: String,
  
  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}
```

## Indexes
```javascript
// Primary indexes
db.calls.createIndex({ callId: 1 }, { unique: true })
db.calls.createIndex({ 'initiator.userId': 1, createdAt: -1 })
db.calls.createIndex({ 'recipient.userId': 1, createdAt: -1 })

// Status queries
db.calls.createIndex({ status: 1 })
db.calls.createIndex({ status: 1, createdAt: -1 })

// Time-range queries
db.calls.createIndex({ createdAt: -1 })
db.calls.createIndex({ startTime: 1 })
db.calls.createIndex({ endTime: 1 })

// Performance optimization
db.calls.createIndex({ duration: 1 })
db.calls.createIndex({ 'quality.overallQualityScore': 1 })
```

---

# STREAMS COLLECTION

## Collection Name
```
streams
```

## Schema Definition

```javascript
{
  _id: ObjectId,
  
  // Stream Identification
  streamId: {
    type: String,
    unique: true,
    required: true,
    index: true
  },
  streamKey: {
    type: String,
    unique: true,
    required: true,
    select: false
  },
  
  // Streamer Information
  streamer: {
    userId: {
      type: ObjectId,
      ref: 'users',
      required: true,
      index: true
    },
    username: String,
    displayName: String,
    avatar: String
  },
  
  // Stream Information
  title: {
    type: String,
    required: true,
    maxlength: 200,
    index: 'text'
  },
  description: {
    type: String,
    maxlength: 2000,
    index: 'text'
  },
  category: {
    type: String,
    required: true,
    index: true
  },
  tags: [String],
  
  // Media
  thumbnail: String,
  coverImage: String,
  
  // Stream Status
  status: {
    type: String,
    enum: ['scheduled', 'active', 'paused', 'ended'],
    default: 'active',
    index: true
  },
  
  // Timing
  startTime: Date,
  endTime: Date,
  duration: {
    type: Number,
    default: 0  // in seconds
  },
  scheduledTime: Date,
  
  // Recording
  recordingId: {
    type: ObjectId,
    ref: 'recordings'
  },
  
  // Stream Settings
  isPublic: {
    type: Boolean,
    default: true
  },
  isPrivate: {
    type: Boolean,
    default: false
  },
  allowChat: {
    type: Boolean,
    default: true
  },
  allowDonations: {
    type: Boolean,
    default: true
  },
  moderators: [
    {
      type: ObjectId,
      ref: 'users'
    }
  ],
  
  // Quality Settings
  quality: {
    resolution: {
      type: String,
      enum: ['480p', '720p', '1080p', '4K'],
      default: '720p'
    },
    bitrate: Number,  // kbps
    frameRate: {
      type: Number,
      enum: [30, 60],
      default: 30
    }
  },
  
  // Viewer Statistics
  viewers: {
    totalViewers: {
      type: Number,
      default: 0
    },
    concurrentViewers: {
      type: Number,
      default: 0
    },
    peakViewers: {
      type: Number,
      default: 0
    },
    averageWatchTime: {
      type: Number,
      default: 0  // in minutes
    }
  },
  
  // Engagement Metrics
  engagement: {
    chatMessages: {
      type: Number,
      default: 0
    },
    reactions: {
      type: Number,
      default: 0
    },
    subscriptions: {
      type: Number,
      default: 0
    },
    donations: {
      count: {
        type: Number,
        default: 0
      },
      total: {
        type: Number,
        default: 0
      }
    }
  },
  
  // Traffic Sources
  trafficSources: {
    homepage: { type: Number, default: 0 },
    category: { type: Number, default: 0 },
    search: { type: Number, default: 0 },
    social: { type: Number, default: 0 },
    direct: { type: Number, default: 0 },
    notifications: { type: Number, default: 0 }
  },
  
  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}
```

## Indexes
```javascript
db.streams.createIndex({ streamId: 1 }, { unique: true })
db.streams.createIndex({ 'streamer.userId': 1, createdAt: -1 })
db.streams.createIndex({ status: 1, createdAt: -1 })
db.streams.createIndex({ title: 'text', description: 'text', tags: 'text' })
db.streams.createIndex({ category: 1 })
db.streams.createIndex({ createdAt: -1 })
db.streams.createIndex({ 'viewers.concurrentViewers': -1 })
```

---

# MESSAGES COLLECTION

## Collection Name
```
messages
```

## Schema Definition

```javascript
{
  _id: ObjectId,
  
  // Message Identification
  messageId: {
    type: String,
    unique: true,
    required: true,
    index: true
  },
  
  // Sender Information
  sender: {
    userId: {
      type: ObjectId,
      ref: 'users',
      required: true,
      index: true
    },
    username: String,
    displayName: String,
    avatar: String
  },
  
  // Recipient/Conversation
  conversationId: {
    type: ObjectId,
    ref: 'conversations',
    required: true,
    index: true
  },
  
  // Message Content
  content: {
    type: String,
    required: true,
    maxlength: 4096,
    index: 'text'
  },
  
  type: {
    type: String,
    enum: ['text', 'image', 'video', 'audio', 'file', 'link', 'emoji', 'system'],
    default: 'text'
  },
  
  // Metadata
  metadata: {
    contentLength: Number,
    isEdited: {
      type: Boolean,
      default: false
    },
    editedAt: Date,
    mentions: [String],
    hashtags: [String],
    urls: [String]
  },
  
  // Reactions
  reactions: {
    type: Map,
    of: [ObjectId]
  },
  
  // Attachments
  attachments: [
    {
      attachmentId: String,
      type: {
        type: String,
        enum: ['image', 'video', 'audio', 'file'],
        required: true
      },
      url: {
        type: String,
        required: true
      },
      size: Number,
      mimeType: String,
      uploadedAt: {
        type: Date,
        default: Date.now
      }
    }
  ],
  
  // Status
  status: {
    type: String,
    enum: ['sent', 'delivered', 'read', 'failed'],
    default: 'sent',
    index: true
  },
  
  // Read Status
  readBy: [
    {
      userId: {
        type: ObjectId,
        ref: 'users'
      },
      readAt: Date
    }
  ],
  
  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  updatedAt: {
    type: Date,
    default: Date.now
  },
  readAt: Date,
  
  // Deletion
  deletedAt: Date,
  deletedBy: String  // 'self', 'other', 'admin'
}
```

## Indexes
```javascript
db.messages.createIndex({ conversationId: 1, createdAt: -1 })
db.messages.createIndex({ 'sender.userId': 1, createdAt: -1 })
db.messages.createIndex({ status: 1 })
db.messages.createIndex({ content: 'text' })
db.messages.createIndex({ createdAt: -1 })
db.messages.createIndex({ 'readBy.userId': 1 })
```

---

# CONVERSATIONS COLLECTION

## Collection Name
```
conversations
```

## Schema Definition

```javascript
{
  _id: ObjectId,
  
  // Conversation Identification
  conversationId: {
    type: String,
    unique: true,
    required: true,
    index: true
  },
  
  // Type
  type: {
    type: String,
    enum: ['direct', 'group'],
    default: 'direct'
  },
  
  // For Direct Messages
  directMembers: [
    {
      type: ObjectId,
      ref: 'users',
      index: true
    }
  ],
  
  // For Group Chats
  groupInfo: {
    groupName: String,
    groupDescription: String,
    groupAvatar: String,
    createdBy: {
      type: ObjectId,
      ref: 'users'
    },
    admins: [
      {
        type: ObjectId,
        ref: 'users'
      }
    ],
    members: [
      {
        userId: {
          type: ObjectId,
          ref: 'users'
        },
        joinedAt: Date,
        role: {
          type: String,
          enum: ['admin', 'moderator', 'member'],
          default: 'member'
        }
      }
    ]
  },
  
  // Last Message
  lastMessage: {
    messageId: {
      type: ObjectId,
      ref: 'messages'
    },
    content: String,
    timestamp: Date,
    senderUsername: String
  },
  
  // Settings
  isArchived: {
    type: Boolean,
    default: false
  },
  isMuted: {
    type: Boolean,
    default: false
  },
  isPinned: {
    type: Boolean,
    default: false
  },
  
  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}
```

## Indexes
```javascript
db.conversations.createIndex({ directMembers: 1 })
db.conversations.createIndex({ type: 1, updatedAt: -1 })
db.conversations.createIndex({ updatedAt: -1 })
db.conversations.createIndex({ createdAt: -1 })
```

---

# RECORDINGS COLLECTION

## Collection Name
```
recordings
```

## Schema Definition

```javascript
{
  _id: ObjectId,
  
  // Recording Identification
  recordingId: {
    type: String,
    unique: true,
    required: true,
    index: true
  },
  
  // Source Information
  sourceType: {
    type: String,
    enum: ['call', 'stream'],
    required: true
  },
  sourceId: {
    type: String,
    required: true,  // callId or streamId
    index: true
  },
  
  // Owner
  owner: {
    userId: {
      type: ObjectId,
      ref: 'users',
      required: true,
      index: true
    },
    username: String,
    displayName: String
  },
  
  // Recording Details
  title: String,
  description: String,
  duration: Number,  // in seconds
  
  // File Information
  file: {
    fileId: String,
    url: String,
    size: Number,  // in bytes
    format: String,  // mp4, webm, etc.
    codec: {
      video: String,
      audio: String
    },
    resolution: String,  // 480p, 720p, 1080p
    frameRate: Number,
    bitrate: Number
  },
  
  // Quality
  quality: {
    videoScore: Number,
    audioScore: Number,
    overallScore: Number
  },
  
  // Privacy
  isPublic: {
    type: Boolean,
    default: false
  },
  shareableLink: String,
  viewPassword: String,
  
  // Access Control
  allowedViewers: [
    {
      type: ObjectId,
      ref: 'users'
    }
  ],
  
  // Statistics
  views: {
    type: Number,
    default: 0
  },
  downloads: {
    type: Number,
    default: 0
  },
  
  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  expiresAt: Date,  // Auto-delete after this date
  
  // Deletion
  deletedAt: Date
}
```

## Indexes
```javascript
db.recordings.createIndex({ recordingId: 1 }, { unique: true })
db.recordings.createIndex({ 'owner.userId': 1, createdAt: -1 })
db.recordings.createIndex({ sourceType: 1, sourceId: 1 })
db.recordings.createIndex({ expiresAt: 1 })
```

---

# NOTIFICATIONS COLLECTION

## Collection Name
```
notifications
```

## Schema Definition

```javascript
{
  _id: ObjectId,
  
  // Notification Identification
  notificationId: {
    type: String,
    unique: true,
    required: true,
    index: true
  },
  
  // Recipient
  recipientId: {
    type: ObjectId,
    ref: 'users',
    required: true,
    index: true
  },
  
  // Notification Details
  type: {
    type: String,
    enum: [
      'call_incoming',
      'message_received',
      'mention',
      'stream_started',
      'friend_request',
      'donation_received',
      'subscription_new',
      'system_announcement'
    ],
    required: true,
    index: true
  },
  
  title: {
    type: String,
    required: true
  },
  
  message: {
    type: String,
    required: true
  },
  
  // Related Data
  relatedEntity: {
    type: {
      type: String,
      enum: ['user', 'call', 'message', 'stream', 'donation']
    },
    id: String
  },
  
  sender: {
    userId: {
      type: ObjectId,
      ref: 'users'
    },
    username: String,
    displayName: String,
    avatar: String
  },
  
  // Status
  isRead: {
    type: Boolean,
    default: false,
    index: true
  },
  readAt: Date,
  
  // Priority
  priority: {
    type: String,
    enum: ['low', 'normal', 'high', 'critical'],
    default: 'normal'
  },
  
  // Delivery Channels
  channels: {
    inApp: {
      sent: { type: Boolean, default: false },
      read: { type: Boolean, default: false }
    },
    email: {
      sent: { type: Boolean, default: false },
      bounced: { type: Boolean, default: false }
    },
    push: {
      sent: { type: Boolean, default: false },
      clicked: { type: Boolean, default: false }
    },
    sms: {
      sent: { type: Boolean, default: false },
      delivered: { type: Boolean, default: false }
    }
  },
  
  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now,
    index: true,
    expires: 2592000  // 30 days TTL
  },
  expiresAt: Date
}
```

## Indexes
```javascript
db.notifications.createIndex({ recipientId: 1, createdAt: -1 })
db.notifications.createIndex({ recipientId: 1, isRead: 1 })
db.notifications.createIndex({ type: 1 })
db.notifications.createIndex({ createdAt: 1 }, { expireAfterSeconds: 2592000 })
```

---

# ANALYTICS COLLECTION

## Collection Name
```
analytics_events
```

## Schema Definition

```javascript
{
  _id: ObjectId,
  
  // Event Identification
  eventId: {
    type: String,
    unique: true,
    required: true,
    index: true
  },
  
  // Event Details
  eventType: {
    type: String,
    enum: [
      'call_started',
      'call_ended',
      'stream_started',
      'stream_ended',
      'message_sent',
      'user_registered',
      'user_login',
      'page_view'
    ],
    required: true,
    index: true
  },
  
  // User Information
  userId: {
    type: ObjectId,
    ref: 'users',
    index: true
  },
  
  // Event Data
  metadata: {
    duration: Number,
    quality: Number,
    participants: Number,
    viewers: Number
  },
  
  // Device & Location
  device: {
    type: String,
    os: String,
    browser: String
  },
  
  location: {
    country: String,
    region: String,
    city: String,
    ip: String
  },
  
  // Timestamp
  timestamp: {
    type: Date,
    default: Date.now,
    index: true
  }
}
```

## Indexes
```javascript
db.analytics_events.createIndex({ eventType: 1, timestamp: -1 })
db.analytics_events.createIndex({ userId: 1, timestamp: -1 })
db.analytics_events.createIndex({ timestamp: 1 })
db.analytics_events.createIndex({ timestamp: 1 }, { expireAfterSeconds: 31536000 })  // 1 year TTL
```

---

## Data Relationships

```
users
├── calls (via initiator.userId, recipient.userId)
├── streams (via streamer.userId)
├── messages (via sender.userId)
├── conversations (via directMembers, groupInfo.members)
├── recordings (via owner.userId)
├── notifications (via recipientId)
└── analytics_events (via userId)

calls
├── users (initiator, recipient)
└── recordings (recordingId)

streams
├── users (streamer, moderators)
└── recordings (recordingId)

messages
├── users (sender, mentions)
├── conversations (conversationId)
└── recordings (attachments)

conversations
├── users (members)
└── messages (relationship)

recordings
├── users (owner, allowedViewers)
├── calls (sourceId)
└── streams (sourceId)

notifications
└── users (recipientId, sender)
```

---

## Backup & Archival

### Hot Data (Active)
- Last 30 days of data
- Full indexing
- Fast queries
- Real-time updates

### Warm Data (Archive)
- 30-90 days old
- Limited indexing
- Slower queries
- Read-only

### Cold Data (Deep Archive)
- 90+ days old
- Compressed
- Off-site storage
- Rarely accessed

---

## Performance Considerations

### Write Performance
- Batch writes for analytics
- Async updates for statistics
- Document validation on insert
- Connection pooling

### Read Performance
- Index all query fields
- Use covered queries
- Projection to limit fields
- Connection pooling
- Query caching via Redis

### Storage Optimization
- TTL indexes for auto-cleanup
- Document size < 16MB
- Array field limits
- Compression for archives

---

**Last Updated:** January 15, 2024
**Version:** 1.0
**Status:** Production Ready
