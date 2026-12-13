# Messaging & Chat System Specifications

## Overview
Specifications for the real-time messaging and chat features in VideoStream Pro.

## Chat Types

### 1. Direct Messages (1-to-1)
- Private text communication between two users
- Persistent message history
- Typing indicators
- Read receipts
- Message reactions
- File sharing
- End-to-end encryption

### 2. Group Chat
- Multiple participants (up to 100)
- Group name and avatar
- Member roles (Admin, Moderator, Member)
- Message history (searchable)
- File sharing
- Mention functionality (@username)
- Pinned messages

### 3. Stream Chat
- Live chat during video calls
- Real-time messaging
- Message moderation
- Spam detection
- VIP/Subscriber highlighting
- Emotes and reactions
- Last 100 messages visible (scrollable)

### 4. Channel Chat
- One-to-many messaging
- Announcement distribution
- Discussion threads
- Read-only vs discussion mode
- Topic-based organization

## Technical Architecture

### Message Queue
- **Provider**: Redis or RabbitMQ
- **Purpose**: Ensure reliable message delivery
- **Queue Retention**: 24 hours
- **Processing**: FIFO (First In, First Out)

### Real-time Communication
- **Protocol**: WebSocket via Socket.io
- **Namespace**: `/chat`
- **Fallback**: HTTP long-polling
- **Heartbeat**: Every 30 seconds
- **Message Compression**: gzip for large messages

### Message Storage
```
Database: MongoDB
Collection: messages
Indexes:
  - userId (for user message history)
  - recipientId (for receiving messages)
  - conversationId (for conversation threads)
  - timestamp (for time-based queries)
  - searchText (for full-text search)
```

## Message Format

### Message Schema
```json
{
  "_id": "msg_abc123",
  "senderId": "user_123",
  "recipientId": "user_456",
  "conversationId": "conv_789",
  "content": "Hello! How are you?",
  "type": "text",
  "metadata": {
    "contentLength": 24,
    "isEdited": false,
    "mentions": ["@user_456"],
    "hashtags": ["#greeting"],
    "urls": []
  },
  "reactions": {
    "👍": ["user_111", "user_222"],
    "❤️": ["user_333"]
  },
  "attachments": [
    {
      "id": "att_001",
      "type": "image",
      "url": "cdn.example.com/img.jpg",
      "size": 2048000,
      "mimeType": "image/jpeg"
    }
  ],
  "status": "delivered",
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-15T10:35:00Z",
  "readAt": "2024-01-15T10:30:30Z",
  "deletedAt": null
}
```

### Message Types
- **Text**: Plain text messages
- **Image**: Photo attachments
- **Video**: Video attachments
- **File**: Document/file attachments
- **Audio**: Voice messages
- **Link**: URLs with preview
- **Emoji**: Emote reaction
- **System**: Auto-generated system messages
- **Call**: Call initiation/ended notifications

## Message Features

### Typing Indicators
```javascript
emit('typing:start', { conversationId, userId });
// Show "[User is typing...]" for 3 seconds
// Auto-hide if no activity
emit('typing:stop', { conversationId, userId });
```

### Read Receipts
- **Sent**: Message sent to server ✓
- **Delivered**: Message received by recipient ✓✓
- **Read**: Message opened by recipient ✓✓✓
- **Failed**: Message delivery failed ✗

**Display**: Only if both users opt-in

### Message Reactions
**Available Emojis**:
- Thumbs up: 👍
- Heart: ❤️
- Laughing: 😂
- Surprised: 😮
- Sad: 😢
- Angry: 😡
- Fire: 🔥
- Rocket: 🚀

**Features**:
- Add reaction to any message
- Remove own reactions
- View who reacted
- Real-time reaction sync

### Message Editing
- Edit window: 15 minutes after sending
- Edit indicator: "(edited)" shown
- Edit history: Last 5 versions saved
- Cannot edit deleted messages

### Message Deletion
- **Soft Delete**: Message content removed, metadata retained
- **Hard Delete**: Message completely removed (admin only)
- **Delete for Everyone**: Remove from all participants
- **Delete for Me**: Remove from own view

**Limitations**:
- Delete window: 48 hours (can be extended for Premium)
- Permanent deletion: Cannot be undone
- Notification: Recipients notified of deletion

### Message Pinning
- Pin up to 5 messages per conversation
- Pinned messages displayed in header
- Notification sent to participants
- Admin-only control (or any user in DM)

### Mentions & Notifications
```
Syntax: @username or @channel
Trigger notification for mentioned user
Create mention thread (optional)
Search mentions
Mention suggestions (autocomplete)
```

**Mention Permissions**:
- DM: Can mention anyone
- Group: Can mention members or @all/@here
- Channel: Based on channel settings

## File Sharing

### Supported File Types
```
Images: JPG, PNG, GIF, WebP, SVG (Max: 50MB)
Videos: MP4, WebM, MOV (Max: 500MB)
Audio: MP3, WAV, OGG (Max: 100MB)
Documents: PDF, DOCX, XLSX, PPTX (Max: 50MB)
Archives: ZIP, RAR, 7Z (Max: 100MB)
```

### File Upload
- Resumable uploads (auto-resume on disconnect)
- Progress indication
- Virus scanning (ClamAV)
- Malware detection
- Size validation
- Type validation

### File Storage
- **Provider**: AWS S3 or Azure Blob
- **Path**: `/chat-files/{userId}/{conversationId}/{fileId}`
- **Retention**: 30 days (or until deleted)
- **Encryption**: AES-256 at rest
- **Access**: Only participants can download

### File Preview
- Image preview in-line
- Video thumbnail + play button
- Document preview (first page)
- File metadata display (name, size, type)
- Download option

## Voice Messages

### Recording
- Record up to 5 minutes
- One-click recording
- Pause/resume capability
- Microphone permission required
- Automatic upload on send

### Format
- **Codec**: Opus
- **Bitrate**: 32kbps
- **Sample Rate**: 48kHz
- **File Size**: ~1.2MB per minute

### Playback
- In-app playback
- Download option
- Transcription option (Premium)
- Playback speed: 1x, 1.25x, 1.5x, 2x

## Chat Interface

### Message List
```
Display order: Chronological (newest at bottom)
Grouping: By hour
Timestamps: Show time gap > 1 hour
User avatars: On left side
Message bubbles: Different colors (sent/received)
```

### Input Area
```
Text input field (rich text editor)
Mention suggestions dropdown
Emoji picker
File attachment button
Voice message button
Send button (Enter key or click)
Character counter (if applicable)
Markdown support
Link preview
```

### Chat Features
- Search messages (by content, user, date)
- Filter messages (by sender, type)
- Sort options (newest/oldest first)
- Export conversation
- Block/unblock users
- Mute notifications
- Archive conversations

## Moderation Tools

### Moderation Features (Stream Chat)
```
Action              | Moderator+ | Admin
---|---|---
Delete message      | ✓          | ✓
Warn user           | ✓          | ✓
Mute user           | ✓          | ✓
Ban user            | ✓          | ✓
Timeout user        | ✓          | ✓
Clear messages      | ✓          | ✓
```

### Chat Filters
- **Profanity Filter**: Automatic censoring
- **Spam Detection**: Repeated messages, links
- **Cap Lock Detection**: EXCESSIVE CAPS
- **Link Filter**: Allow/block external links
- **Custom Blacklist**: Words/phrases to block

### Moderation Actions
- **Warn**: Show warning to user
- **Mute**: 5 minutes to 24 hours
- **Timeout**: 10 minutes to 7 days
- **Ban**: Permanent removal from chat

**Logging**: All moderation actions logged with reason

## Notifications

### Notification Types
```
Message Received:    "User sent you a message"
Mention:            "User mentioned you: [preview]"
Group Invite:       "User invited you to group chat"
Call Ended:         "Call duration: 45 minutes"
File Shared:        "User shared: document.pdf"
```

### Notification Settings
```
Channels:
  - In-app notification (always enabled)
  - Browser notification (opt-in)
  - Email notification (opt-in)
  - SMS notification (Premium, opt-in)

Schedule:
  - Do Not Disturb: Custom time range
  - Quiet hours: 10 PM - 8 AM (default)
  - Emergency contacts: Always notify
```

## Privacy & Security

### End-to-End Encryption
- Protocol: Double Ratchet Algorithm (Signal Protocol)
- Key Exchange: X3DH (Extended Triple Diffie-Hellman)
- Message Encryption: AES-256-GCM
- Perfect Forward Secrecy: Enabled
- Key Rotation: Every 100 messages

### Data Protection
- Messages encrypted in transit (TLS 1.3)
- Messages encrypted at rest
- Server cannot read encrypted messages
- Key management via key servers

### Content Policies
- Automated content scanning (NLP-based)
- Copyright detection (image/video hashing)
- CSAM detection (National Center for Missing & Exploited Children)
- Phishing detection
- Malware scanning

## Performance Requirements

### Latency Targets
| Metric | Target | Maximum |
|--------|--------|---------|
| Message Send Latency | 100ms | 500ms |
| Message Delivery | 200ms | 1000ms |
| Typing Indicator | 50ms | 200ms |
| Read Receipt | 100ms | 500ms |
| File Upload (1MB) | 1-2 sec | 5 sec |

### Throughput
- 100,000 messages/second platform-wide
- 1,000 concurrent conversations
- 50 concurrent uploads
- 10,000 typing indicators/sec

### Storage
- 1KB per message (average)
- 1 month retention: 2.6GB (1M messages)
- 1 year retention: 31GB
- Archive after 1 year (compressed)

## Error Handling

### Error Codes
```
MSG_001: Message too long (max 4096 chars)
MSG_002: Invalid recipient
MSG_003: User blocked
MSG_004: Conversation not found
MSG_005: File too large
MSG_006: Unsupported file type
MSG_007: Network error
MSG_008: Rate limit exceeded
MSG_009: Encryption failed
MSG_010: Permission denied
```

### Recovery
- Auto-retry on network failure (exponential backoff)
- Offline message queue (send when online)
- Failed message indicator with retry option
- Duplicate prevention (idempotent keys)

## Compliance & Legal

### Standards
- GDPR compliant
- CCPA compliant
- HIPAA compliant (with Enterprise tier)
- SOC 2 Type II
- ISO 27001

### Data Retention
- User messages: 30 days after deletion (then purged)
- Group messages: Until group deleted
- Deleted messages: Logs retained 7 days (audit)
- System messages: 1 year

### Right to Be Forgotten
- User can request data deletion
- Messages deleted within 30 days
- Associated files deleted
- Metadata anonymized

## Testing Requirements
- Load testing: 100k concurrent users
- Encryption testing: Protocol compliance
- Security testing: Penetration testing
- Performance testing: Latency benchmarks
- UI testing: Cross-browser compatibility
- Moderation testing: Filter effectiveness

## Success Metrics
- Message delivery rate: > 99.9%
- Average latency: < 200ms
- User retention: > 85%
- Chat engagement: > 70% of users
- Moderation effectiveness: > 95%
- Spam detection accuracy: > 98%
