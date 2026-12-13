# User Profiles & Account Management Specifications

## Overview
Specifications for user profile management, account settings, and user data management in VideoStream Pro.

## User Profile Structure

### User Profile Schema
```json
{
  "_id": "user_123",
  "email": "john@example.com",
  "username": "johnsmith",
  "displayName": "John Smith",
  "bio": "Content creator | Tech enthusiast",
  "avatar": {
    "url": "cdn.example.com/avatars/user_123.jpg",
    "uploadedAt": "2024-01-10T15:30:00Z"
  },
  "coverImage": {
    "url": "cdn.example.com/covers/user_123.jpg",
    "uploadedAt": "2024-01-10T15:30:00Z"
  },
  "socialLinks": {
    "twitter": "https://twitter.com/johnsmith",
    "instagram": "https://instagram.com/johnsmith",
    "youtube": "https://youtube.com/channel/abc123",
    "website": "https://johnsmith.com"
  },
  "contactInfo": {
    "phoneNumber": "+1234567890",
    "phoneVerified": true,
    "address": "123 Main St, City, State",
    "country": "US"
  },
  "preferences": {
    "language": "en",
    "timezone": "America/New_York",
    "theme": "dark",
    "notifications": "all"
  },
  "privacySettings": {
    "profileVisibility": "public",
    "allowDirectMessages": true,
    "showOnlineStatus": true,
    "allowCallNotifications": true
  },
  "account": {
    "tier": "premium",
    "status": "active",
    "createdAt": "2023-01-15T10:00:00Z",
    "updatedAt": "2024-01-15T10:00:00Z",
    "lastLogin": "2024-01-14T18:45:00Z",
    "loginCount": 150
  },
  "statistics": {
    "totalCalls": 500,
    "totalStreams": 50,
    "totalFollowers": 1500,
    "totalFollowing": 300,
    "totalDonationsReceived": 5000
  },
  "verification": {
    "emailVerified": true,
    "phoneVerified": true,
    "identityVerified": false,
    "streamerBadge": false,
    "verifiedAt": null
  }
}
```

## Profile Features

### Display Name & Username
**Rules**:
- Username: 3-20 characters, alphanumeric + underscore
- Display Name: 1-50 characters, any character
- Username must be unique (case-insensitive)
- Cannot contain profanity (checked against blacklist)
- Change username: Once every 30 days (Premium: unlimited)

**Validation**:
```regex
username: /^[a-zA-Z0-9_]{3,20}$/
displayName: /^.{1,50}$/
```

### Bio & About
- **Length**: Max 500 characters
- **Features**: Markdown support (bold, italic, links)
- **Mention support**: @username mentions
- **Hashtag support**: #tags (clickable)
- **Emojis**: Supported

### Avatar & Cover Image
**Avatar**:
- **Size**: Min 100x100px, Max 2000x2000px
- **Formats**: JPG, PNG, WebP
- **Max File Size**: 5MB
- **Aspect Ratio**: Square (1:1)
- **Auto-crop**: To square if rectangular

**Cover Image**:
- **Size**: Min 1200x400px, Max 4000x1333px
- **Formats**: JPG, PNG, WebP
- **Max File Size**: 10MB
- **Aspect Ratio**: 16:9 (3:1)
- **Auto-crop**: To ratio if different

### Social Links
**Supported Platforms**:
- Twitter/X
- Instagram
- YouTube
- TikTok
- Twitch
- LinkedIn
- Personal Website/Blog

**Validation**: URL format validation and 404 check

## Account Settings

### Profile Visibility
```
Public:    Visible to everyone
Friends:   Visible only to friends
Private:   Visible only to self
```

### Privacy Settings
```
Allow direct messages:    Yes/No
Allow call notifications:  Yes/No
Show online status:       Yes/No
Allow profile indexing:   Yes/No (SEO)
Allow analytics tracking: Yes/No
```

### Communication Preferences

**Email Preferences**:
- Newsletter subscription (Weekly/Monthly/Never)
- Call notifications (Immediate/Digest/Never)
- Activity digest (Daily/Weekly/Never)
- Promotional emails (All/Important/Never)
- Security alerts (Always)

**Push Notifications**:
- Calls and messages
- Stream notifications
- Friend requests
- System announcements
- Quiet hours: 10 PM - 8 AM

## Contact & Verification

### Phone Number Verification
- Add phone number to account
- OTP sent via SMS (validity: 10 minutes)
- Max 5 verification attempts per hour
- Used for 2FA and account recovery
- Display masked: +1234****90

### Email Verification
- Primary email for account
- Backup email for recovery
- Verification link (validity: 24 hours)
- Change primary email anytime

### Identity Verification
**For Streamer/Premium Tiers**:
- Government-issued ID verification
- Automated verification via AI
- Manual review if needed
- Liveness check
- Storage: Encrypted, deleted after 90 days

**Verification Steps**:
1. Upload ID photo
2. Selfie capture
3. Liveness check
4. Automated verification
5. Manual review (if needed)
6. Approval notification

## Account Types & Tiers

### Free Tier
- Features:
  - 1-to-1 video calls
  - 60 min/month call duration
  - 1 stream/month (480p)
  - 2GB storage
  - Basic chat
  - Public profile
- Limitations:
  - 2 concurrent calls
  - SD video quality
  - Ads on streams
  - Limited customization

### Premium Tier ($9.99/month)
- Features:
  - Unlimited video calls (up to 10 participants)
  - Unlimited call duration
  - Unlimited streams (720p)
  - 50GB storage
  - Ad-free experience
  - Advanced chat features
  - Screen sharing
  - Recording capability
- Benefits:
  - Early access to new features
  - Priority support
  - Custom branding
  - Analytics dashboard

### Streamer Tier ($29.99/month)
- All Premium features plus:
  - 1080p streaming
  - Monetization (donations, subscriptions)
  - Advanced analytics
  - Co-streaming
  - Chat moderation tools
  - Custom emotes
  - Subscriber badges
  - 500GB storage
  - Priority support

### Enterprise Tier (Custom)
- Custom features
- Dedicated account manager
- SLA guarantee
- Custom integration
- Unlimited everything
- On-premise option

## Subscription Management

### Subscription Status
```
Active:        Current subscription valid
Cancelled:     Subscription cancelled, still active until end date
Expired:       Subscription ended
Pending:       Waiting for payment
Failed:        Payment failed
Paused:        Temporarily paused
```

### Billing

**Billing Cycle**:
- Monthly: Renews on same date each month
- Annual: Renews yearly (20% discount)
- Lifetime: One-time payment

**Payment Methods**:
- Credit card (Visa, Mastercard, Amex)
- Debit card
- PayPal
- Google Pay
- Apple Pay
- Bank transfer (Enterprise)

**Invoicing**:
- Digital invoice emailed on billing date
- Invoice history (searchable)
- Tax calculation based on location
- Refund policy: 30-day money-back guarantee

### Upgrade/Downgrade
- Upgrade: Effective immediately (prorated)
- Downgrade: Effective next billing cycle
- Downgrades locked during trial period

## Account Security

### Password Management
- Change password anytime
- Password history: Last 5 passwords
- Password requirements: 8+ chars, mixed case, numbers, symbols
- Password reset via email (1-hour validity)
- Session invalidation after password change

### Device Management
```
Device List:
├── Device Name
├── Device Type (Desktop/Mobile/Tablet)
├── Browser (Chrome, Firefox, Safari, etc.)
├── Last Activity
├── IP Address (masked)
└── Sign Out / Sign Out All

Remote Logout:
├── Sign out from all other devices
├── Force logout feature
├── Requires password confirmation
```

### Security Events
- Login from new device (notification)
- Login from new location (notification)
- Suspicious activity detection
- Failed login attempts (locked after 5 attempts)
- Password changed notification

### Data Export & Download
- **Data Portability**: GDPR compliant
- **Formats**: JSON, CSV
- **Includes**: Profile, calls, messages, streams, settings
- **Processing Time**: 24-48 hours
- **Valid for**: 7 days download

### Account Deletion
- Soft delete: 30-day grace period (recoverable)
- Hard delete: Permanent (not reversible)
- Data anonymization: User data stripped
- Files retained for legal/compliance: 7 years
- Notification: Deletion confirmed via email

## User Directory & Discovery

### Profile Search
- Search by username, display name, email
- Search filters: Account type, location, interests
- Autocomplete suggestions
- Recent searches

### Recommendations
- Based on mutual connections
- Based on interests/tags
- Based on activity
- Personalized suggestions
- Frequency: Daily refresh

### User Badges & Verification
```
Badges:
├── Verified User (✓ identity verified)
├── Content Creator (streamer)
├── Premium Member
├── Early Adopter
└── Community Moderator

Requirements:
├── Verified: ID verification + phone
├── Creator: 10+ streams + 100+ followers
├── Premium: Active subscription
├── Early: Account created before date
├── Moderator: Appointed by admin
```

## User Notifications

### Notification Types
- Friend request received
- Call incoming
- Message received
- Mention in chat
- Stream started (followed user)
- Achievement unlocked
- Security alerts
- Account changes
- Payment receipt

### Notification Channels
- In-app notification center
- Email notifications
- Browser push notifications
- SMS notifications (Premium)

**Notification Settings**:
- Frequency: Real-time, Digest, Never
- Quiet hours: Custom schedule
- Do Not Disturb: Automatic silence
- Emergency contacts: Always notify

## User Statistics & Analytics

### Personal Statistics
```json
{
  "calls": {
    "totalCalls": 500,
    "totalDuration": 15000,
    "averageDuration": 30,
    "longestCall": 180,
    "callsThisMonth": 25
  },
  "streaming": {
    "totalStreams": 50,
    "totalViewers": 50000,
    "totalHours": 500,
    "averageViewers": 1000,
    "topStream": {
      "title": "Best Stream Yet",
      "viewers": 5000,
      "duration": 240
    }
  },
  "social": {
    "followers": 1500,
    "following": 300,
    "mutualFriends": 150
  },
  "engagement": {
    "messagesReceived": 2000,
    "callsReceived": 100,
    "responseTime": 5,
    "lastActive": "2024-01-14T18:45:00Z"
  }
}
```

### Account Activity
- Login history (last 30 logins)
- Password changes
- Device activity
- API access logs
- Settings changes
- Subscription changes

## Compliance

### Standards
- GDPR Article 15 (Right of Access)
- CCPA Section 1798.100 (Consumer Privacy)
- SOC 2 Type II
- ISO 27001
- HIPAA (Enterprise tier)

### Data Protection
- Encryption at rest: AES-256
- Encryption in transit: TLS 1.3
- Key management: HSM or secure key store
- Data anonymization: Sha-256 hashing
- Right to deletion: 30-day grace period

## Testing Requirements
- Profile creation/editing tests
- Avatar upload tests
- Privacy setting tests
- Subscription management tests
- Security event tests
- Data export tests
- Account deletion tests
- Performance tests (1M user profiles)

## Success Metrics
- Profile completion rate: > 90%
- User retention (30-day): > 85%
- Subscription conversion: > 15%
- Support ticket ratio: < 1 per 500 users
- Data security incidents: 0
- User satisfaction score: > 4.5/5.0
