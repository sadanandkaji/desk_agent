# Backend API Specification

## Overview
Complete REST API specification for VideoStream Pro backend server.

## Base URL
```
Development: http://localhost:5000
Production: https://api.videostream.com
```

## API Versioning
Current Version: v1
Future versions will use `/api/v2`, `/api/v3`, etc.

## Authentication
All endpoints (except public ones) require JWT token in Authorization header:
```
Authorization: Bearer <JWT_TOKEN>
```

## Response Format

### Success Response (200-299)
```json
{
  "success": true,
  "data": { /* response data */ },
  "message": "Operation successful",
  "timestamp": "2024-01-15T10:30:00Z"
}
```

### Error Response (400+)
```json
{
  "success": false,
  "message": "Error description",
  "code": "ERROR_CODE",
  "timestamp": "2024-01-15T10:30:00Z",
  "errors": [
    {
      "field": "email",
      "message": "Invalid email format"
    }
  ]
}
```

## Standard HTTP Status Codes
- `200 OK` - Request successful
- `201 Created` - Resource created
- `204 No Content` - Successful, no content to return
- `400 Bad Request` - Invalid input
- `401 Unauthorized` - Missing/invalid auth
- `403 Forbidden` - Insufficient permissions
- `404 Not Found` - Resource not found
- `409 Conflict` - Resource already exists
- `429 Too Many Requests` - Rate limit exceeded
- `500 Internal Server Error` - Server error
- `503 Service Unavailable` - Server maintenance

## Rate Limiting
- **Free Tier:** 100 requests/minute
- **Premium Tier:** 1,000 requests/minute
- **Streamer Tier:** 5,000 requests/minute
- **Enterprise:** Unlimited

Rate limit headers:
```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1234567890
```

## Pagination

### Request Parameters
```
?page=1&limit=20&sort=-createdAt
```

### Response Structure
```json
{
  "success": true,
  "data": [ /* array of items */ ],
  "pagination": {
    "currentPage": 1,
    "totalPages": 5,
    "totalItems": 100,
    "itemsPerPage": 20,
    "hasNextPage": true,
    "hasPrevPage": false
  }
}
```

---

# AUTHENTICATION ENDPOINTS

## POST /api/auth/register
Register a new user account.

### Request Body
```json
{
  "email": "user@example.com",
  "username": "johndoe",
  "displayName": "John Doe",
  "password": "SecurePass123!@"
}
```

### Response (201 Created)
```json
{
  "success": true,
  "data": {
    "userId": "user_123abc",
    "email": "user@example.com",
    "username": "johndoe",
    "displayName": "John Doe",
    "tier": "free",
    "createdAt": "2024-01-15T10:30:00Z"
  },
  "message": "User registered successfully. Please verify your email."
}
```

### Validation Rules
- Email: Valid format, unique, lowercase
- Username: 3-20 characters, alphanumeric + underscore, unique
- Display Name: 1-50 characters
- Password: Min 8 chars, uppercase, lowercase, number, special char

### Error Codes
- `AUTH_002` - Email already registered
- `AUTH_004` - Username already taken
- `VALIDATION_ERROR` - Invalid input format

---

## POST /api/auth/login
Authenticate user with email/password.

### Request Body
```json
{
  "email": "user@example.com",
  "password": "SecurePass123!@",
  "rememberMe": false
}
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "userId": "user_123abc",
    "email": "user@example.com",
    "username": "johndoe",
    "displayName": "John Doe",
    "tier": "free",
    "accessToken": "eyJhbGc...",
    "refreshToken": "eyJhbGc...",
    "expiresIn": 3600
  },
  "message": "Login successful"
}
```

### Error Codes
- `AUTH_001` - Invalid credentials
- `AUTH_003` - Email not verified
- `AUTH_004` - Account locked (too many attempts)

---

## POST /api/auth/verify-email
Verify email address with token.

### Request Body
```json
{
  "token": "email_verification_token_here"
}
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "userId": "user_123abc",
    "emailVerified": true
  },
  "message": "Email verified successfully"
}
```

### Error Codes
- `AUTH_006` - Invalid token
- `AUTH_005` - Token expired

---

## POST /api/auth/refresh-token
Refresh access token using refresh token.

### Request Body
```json
{
  "refreshToken": "eyJhbGc..."
}
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGc...",
    "expiresIn": 3600
  },
  "message": "Token refreshed"
}
```

### Error Codes
- `AUTH_006` - Invalid refresh token
- `AUTH_005` - Refresh token expired

---

## POST /api/auth/logout
Logout current user (optional - invalidates tokens).

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Response (200 OK)
```json
{
  "success": true,
  "message": "Logged out successfully"
}
```

---

## POST /api/auth/forgot-password
Request password reset email.

### Request Body
```json
{
  "email": "user@example.com"
}
```

### Response (200 OK)
```json
{
  "success": true,
  "message": "Password reset email sent. Check your inbox."
}
```

### Notes
- Always returns success for security (don't reveal if email exists)
- Email expires in 1 hour

---

## POST /api/auth/reset-password
Reset password with token from email.

### Request Body
```json
{
  "token": "password_reset_token",
  "newPassword": "NewSecurePass123!@"
}
```

### Response (200 OK)
```json
{
  "success": true,
  "message": "Password reset successfully. Please login."
}
```

### Error Codes
- `AUTH_006` - Invalid token
- `AUTH_005` - Token expired
- `VALIDATION_ERROR` - Password doesn't meet requirements

---

## POST /api/auth/2fa/enable
Enable two-factor authentication.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Request Body
```json
{
  "method": "email"  // or "sms", "totp"
}
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "2faEnabled": true,
    "method": "email",
    "backupCodes": [
      "ABC-123-DEF",
      "GHI-456-JKL",
      "MNO-789-PQR",
      "STU-012-VWX",
      "YZA-345-BCD"
    ]
  },
  "message": "2FA enabled. Save your backup codes."
}
```

---

## POST /api/auth/2fa/verify
Verify 2FA code during login.

### Request Body
```json
{
  "code": "123456"
}
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGc...",
    "refreshToken": "eyJhbGc..."
  },
  "message": "2FA verified"
}
```

### Error Codes
- `AUTH_008` - Invalid 2FA code
- `AUTH_004` - Too many attempts

---

## POST /api/auth/2fa/disable
Disable two-factor authentication.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Request Body
```json
{
  "password": "current_password"
}
```

### Response (200 OK)
```json
{
  "success": true,
  "message": "2FA disabled"
}
```

---

# USER ENDPOINTS

## GET /api/users/:userId
Get user profile details.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "userId": "user_123abc",
    "email": "user@example.com",
    "username": "johndoe",
    "displayName": "John Doe",
    "bio": "Software developer | Tech enthusiast",
    "avatar": "https://cdn.example.com/avatars/user_123.jpg",
    "tier": "premium",
    "status": "active",
    "phoneNumber": "+1234567890",
    "country": "US",
    "socialLinks": {
      "twitter": "https://twitter.com/johndoe",
      "instagram": "https://instagram.com/johndoe"
    },
    "statistics": {
      "totalCalls": 150,
      "totalStreams": 25,
      "totalFollowers": 500,
      "totalFollowing": 300
    },
    "preferences": {
      "language": "en",
      "timezone": "America/New_York",
      "theme": "dark"
    },
    "privacySettings": {
      "profileVisibility": "public",
      "allowDirectMessages": true,
      "showOnlineStatus": true
    },
    "createdAt": "2024-01-15T10:30:00Z",
    "lastLogin": "2024-01-15T14:45:00Z"
  },
  "message": "User profile retrieved"
}
```

### Error Codes
- `NOT_FOUND` - User not found
- `AUTH_001` - Unauthorized

---

## PUT /api/users/:userId
Update user profile.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Request Body (all fields optional)
```json
{
  "displayName": "John Smith",
  "bio": "Updated bio here",
  "phoneNumber": "+1987654321",
  "address": "456 Main St",
  "country": "CA",
  "socialLinks": {
    "twitter": "https://twitter.com/johnsmith",
    "instagram": "https://instagram.com/johnsmith",
    "youtube": "https://youtube.com/channel/abc123"
  },
  "preferences": {
    "language": "en",
    "timezone": "America/Toronto",
    "theme": "light"
  },
  "privacySettings": {
    "profileVisibility": "friends",
    "allowDirectMessages": true,
    "showOnlineStatus": false
  }
}
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "userId": "user_123abc",
    "displayName": "John Smith",
    "bio": "Updated bio here",
    "updatedAt": "2024-01-15T15:00:00Z"
  },
  "message": "Profile updated successfully"
}
```

### Error Codes
- `VALIDATION_ERROR` - Invalid input
- `AUTH_001` - Unauthorized

---

## PUT /api/users/:userId/avatar
Upload/update user avatar.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
Content-Type: multipart/form-data
```

### Request Body (Form Data)
```
file: <image_file>  (JPG, PNG, WebP, max 5MB)
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "userId": "user_123abc",
    "avatarUrl": "https://cdn.example.com/avatars/user_123_v2.jpg",
    "updatedAt": "2024-01-15T15:05:00Z"
  },
  "message": "Avatar updated successfully"
}
```

### Error Codes
- `VALIDATION_ERROR` - Invalid file type/size
- `AUTH_001` - Unauthorized

---

## PUT /api/users/:userId/settings
Update user settings.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Request Body
```json
{
  "preferences": {
    "language": "es",
    "timezone": "Europe/Madrid",
    "theme": "dark",
    "notifications": "important"
  },
  "privacySettings": {
    "profileVisibility": "public",
    "allowDirectMessages": true,
    "showOnlineStatus": true,
    "allowCallNotifications": true
  }
}
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "userId": "user_123abc",
    "preferences": { /* updated */ },
    "privacySettings": { /* updated */ }
  },
  "message": "Settings updated successfully"
}
```

---

## GET /api/users/:userId/statistics
Get user statistics and analytics.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Query Parameters
```
?timeRange=7days  // 7days, 30days, 90days, 1year, all
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "userId": "user_123abc",
    "calls": {
      "totalCalls": 150,
      "totalDuration": 7500,  // in minutes
      "averageDuration": 50,
      "missedCalls": 5,
      "thisMonth": {
        "calls": 25,
        "duration": 1250,
        "trend": "+15%"
      }
    },
    "streams": {
      "totalStreams": 25,
      "totalViewers": 5000,
      "totalHours": 100,
      "averageViewers": 200,
      "thisMonth": {
        "streams": 5,
        "viewers": 1200,
        "trend": "+20%"
      }
    },
    "social": {
      "followers": 500,
      "following": 300,
      "mutualFriends": 150
    }
  },
  "message": "Statistics retrieved"
}
```

---

## POST /api/users/:userId/follow
Follow another user.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Response (201 Created)
```json
{
  "success": true,
  "data": {
    "followerId": "user_123abc",
    "followingId": "user_456def",
    "followedAt": "2024-01-15T15:10:00Z"
  },
  "message": "User followed successfully"
}
```

### Error Codes
- `NOT_FOUND` - User not found
- `VALIDATION_ERROR` - Cannot follow yourself

---

## DELETE /api/users/:userId/follow
Unfollow a user.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Response (200 OK)
```json
{
  "success": true,
  "message": "User unfollowed successfully"
}
```

---

## GET /api/users/search
Search for users.

### Query Parameters
```
?q=john&limit=20&offset=0
```

### Response (200 OK)
```json
{
  "success": true,
  "data": [
    {
      "userId": "user_123abc",
      "username": "johndoe",
      "displayName": "John Doe",
      "avatar": "https://cdn.example.com/avatars/user_123.jpg",
      "tier": "premium",
      "followers": 500
    },
    {
      "userId": "user_789xyz",
      "username": "johnsmith",
      "displayName": "John Smith",
      "avatar": "https://cdn.example.com/avatars/user_789.jpg",
      "tier": "free",
      "followers": 150
    }
  ],
  "pagination": {
    "total": 2,
    "limit": 20,
    "offset": 0
  },
  "message": "Search results"
}
```

---

## DELETE /api/users/:userId
Delete user account.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Request Body
```json
{
  "password": "current_password",
  "reason": "No longer needed"
}
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "userId": "user_123abc",
    "status": "deleted",
    "deletedAt": "2024-01-15T15:15:00Z"
  },
  "message": "Account deleted. Data will be purged in 30 days."
}
```

### Notes
- Soft delete (30-day recovery period)
- All user data is anonymized after 30 days

---

# CALL ENDPOINTS

## POST /api/calls/initiate
Initiate a new video call.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Request Body
```json
{
  "recipientId": "user_456def",
  "callType": "one-to-one"  // or "group"
}
```

### Response (201 Created)
```json
{
  "success": true,
  "data": {
    "callId": "call_123abc",
    "initiator": {
      "userId": "user_123abc",
      "username": "johndoe"
    },
    "recipient": {
      "userId": "user_456def",
      "username": "janedoe"
    },
    "status": "ringing",
    "type": "one-to-one",
    "startTime": "2024-01-15T15:20:00Z",
    "signalingServer": "wss://signal.videostream.com"
  },
  "message": "Call initiated. Waiting for recipient response."
}
```

### Error Codes
- `CALL_001` - User not found
- `CALL_002` - User offline
- `CALL_009` - Call limit exceeded

---

## POST /api/calls/:callId/accept
Accept an incoming call.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "callId": "call_123abc",
    "status": "active",
    "startTime": "2024-01-15T15:20:30Z",
    "iceCandidates": [ /* ICE server info */ ]
  },
  "message": "Call accepted"
}
```

### Error Codes
- `CALL_003` - Call already ended
- `CALL_004` - Call timeout

---

## POST /api/calls/:callId/reject
Reject an incoming call.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Request Body
```json
{
  "reason": "busy"  // busy, missed, do_not_disturb
}
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "callId": "call_123abc",
    "status": "rejected",
    "rejectedAt": "2024-01-15T15:21:00Z",
    "reason": "busy"
  },
  "message": "Call rejected"
}
```

---

## POST /api/calls/:callId/end
End an active call.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Request Body
```json
{
  "quality": {
    "audioScore": 4.5,
    "videoScore": 4.2,
    "latency": 45,
    "packetLoss": 0.5
  }
}
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "callId": "call_123abc",
    "status": "ended",
    "duration": 900,  // in seconds
    "endTime": "2024-01-15T15:35:00Z",
    "quality": {
      "audioScore": 4.5,
      "videoScore": 4.2,
      "overallScore": 4.35
    },
    "recordingId": "rec_456def"
  },
  "message": "Call ended successfully"
}
```

---

## GET /api/calls/:callId
Get call details.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "callId": "call_123abc",
    "initiator": { /* user data */ },
    "recipient": { /* user data */ },
    "status": "completed",
    "type": "one-to-one",
    "startTime": "2024-01-15T15:20:00Z",
    "endTime": "2024-01-15T15:35:00Z",
    "duration": 900,
    "quality": {
      "audioScore": 4.5,
      "videoScore": 4.2,
      "overallScore": 4.35,
      "latency": 45,
      "packetLoss": 0.5
    },
    "recordingId": "rec_456def",
    "screenShared": false
  },
  "message": "Call details retrieved"
}
```

---

## GET /api/calls/history
Get user's call history.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Query Parameters
```
?page=1&limit=20&status=completed&sort=-createdAt
```

### Response (200 OK)
```json
{
  "success": true,
  "data": [
    {
      "callId": "call_123abc",
      "participant": {
        "userId": "user_456def",
        "username": "janedoe",
        "displayName": "Jane Doe",
        "avatar": "https://cdn.example.com/avatars/user_456.jpg"
      },
      "status": "completed",
      "duration": 900,
      "startTime": "2024-01-15T15:20:00Z",
      "quality": 4.35,
      "type": "outgoing"
    }
  ],
  "pagination": {
    "currentPage": 1,
    "totalPages": 5,
    "totalItems": 100
  },
  "message": "Call history retrieved"
}
```

---

## POST /api/calls/:callId/record
Start recording a call.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "callId": "call_123abc",
    "recordingId": "rec_456def",
    "recordingStarted": true,
    "startTime": "2024-01-15T15:20:30Z"
  },
  "message": "Recording started"
}
```

### Error Codes
- `CALL_007` - Recording not supported
- `AUTH_009` - Subscription tier required

---

## POST /api/calls/:callId/stop-record
Stop recording a call.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "callId": "call_123abc",
    "recordingId": "rec_456def",
    "recordingStopped": true,
    "duration": 600,
    "fileSize": 150000000,
    "downloadUrl": "https://cdn.example.com/recordings/rec_456def.mp4"
  },
  "message": "Recording stopped and processing"
}
```

---

## POST /api/calls/:callId/quality-report
Submit call quality metrics.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Request Body
```json
{
  "quality": {
    "audioQualityScore": 4.5,
    "videoQualityScore": 4.2,
    "averageLatency": 45,
    "packetLoss": 0.5,
    "jitter": 3
  },
  "network": {
    "connectionType": "wifi",
    "bandwidth": "10 Mbps",
    "signalStrength": -50
  },
  "device": {
    "device": "MacBook Pro",
    "os": "macOS 13.1",
    "browser": "Chrome 120"
  }
}
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "callId": "call_123abc",
    "qualityReportId": "qr_789xyz",
    "recorded": true
  },
  "message": "Quality report submitted"
}
```

---

## POST /api/calls/group/create
Create a group call.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Request Body
```json
{
  "participants": [
    "user_456def",
    "user_789xyz",
    "user_012abc"
  ],
  "title": "Team Meeting"
}
```

### Response (201 Created)
```json
{
  "success": true,
  "data": {
    "callId": "call_group_123",
    "title": "Team Meeting",
    "initiator": "user_123abc",
    "participants": [
      { "userId": "user_123abc", "status": "active" },
      { "userId": "user_456def", "status": "invited" },
      { "userId": "user_789xyz", "status": "invited" },
      { "userId": "user_012abc", "status": "invited" }
    ],
    "status": "active",
    "startTime": "2024-01-15T15:40:00Z"
  },
  "message": "Group call created"
}
```

---

# STREAM ENDPOINTS

## POST /api/streams/start
Start a live stream.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Request Body
```json
{
  "title": "My Gaming Stream",
  "category": "gaming",
  "tags": ["gaming", "livestream"],
  "description": "Playing latest games",
  "thumbnail": "https://cdn.example.com/thumbnails/thumb.jpg",
  "isPublic": true,
  "recordStream": true
}
```

### Response (201 Created)
```json
{
  "success": true,
  "data": {
    "streamId": "stream_123abc",
    "streamKey": "rtmp_key_xyz789",
    "rtmpUrl": "rtmp://stream.videostream.com/live",
    "hlsPlaybackUrl": "https://hls.videostream.com/live/stream_123abc.m3u8",
    "title": "My Gaming Stream",
    "status": "active",
    "startTime": "2024-01-15T15:45:00Z",
    "viewers": 0
  },
  "message": "Stream started"
}
```

### Error Codes
- `CALL_009` - Stream limit exceeded
- `AUTH_009` - Subscription tier required

---

## POST /api/streams/:streamId/end
End a live stream.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "streamId": "stream_123abc",
    "status": "ended",
    "duration": 3600,
    "endTime": "2024-01-15T16:45:00Z",
    "totalViewers": 500,
    "recordingId": "rec_123abc",
    "vodUrl": "https://cdn.example.com/vods/stream_123abc.mp4"
  },
  "message": "Stream ended successfully"
}
```

---

## GET /api/streams/:streamId
Get stream details.

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "streamId": "stream_123abc",
    "streamer": { /* user data */ },
    "title": "My Gaming Stream",
    "category": "gaming",
    "status": "active",
    "startTime": "2024-01-15T15:45:00Z",
    "viewers": 150,
    "quality": "1080p",
    "bitrate": 4500,
    "frameRate": 60,
    "chatEnabled": true,
    "recordingEnabled": true
  },
  "message": "Stream details retrieved"
}
```

---

## PUT /api/streams/:streamId
Update stream information.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Request Body (all optional)
```json
{
  "title": "Updated Stream Title",
  "category": "music",
  "description": "Updated description",
  "tags": ["music", "livestream"],
  "thumbnail": "https://cdn.example.com/thumbnails/new_thumb.jpg"
}
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "streamId": "stream_123abc",
    "title": "Updated Stream Title",
    "updatedAt": "2024-01-15T15:50:00Z"
  },
  "message": "Stream updated"
}
```

---

## GET /api/streams/live
Get list of live streams.

### Query Parameters
```
?category=gaming&limit=20&sort=-viewers&search=popular
```

### Response (200 OK)
```json
{
  "success": true,
  "data": [
    {
      "streamId": "stream_123abc",
      "streamer": {
        "userId": "user_123abc",
        "username": "johndoe",
        "displayName": "John Doe",
        "avatar": "https://cdn.example.com/avatars/user_123.jpg"
      },
      "title": "My Gaming Stream",
      "category": "gaming",
      "thumbnail": "https://cdn.example.com/thumbnails/thumb.jpg",
      "viewers": 150,
      "quality": "1080p"
    }
  ],
  "pagination": {
    "currentPage": 1,
    "totalPages": 10,
    "totalItems": 200
  },
  "message": "Live streams retrieved"
}
```

---

## GET /api/streams/:streamId/vod
Get stream VOD (Video on Demand).

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "streamId": "stream_123abc",
    "recordingId": "rec_123abc",
    "title": "My Gaming Stream - VOD",
    "duration": 3600,
    "url": "https://cdn.example.com/vods/stream_123abc.mp4",
    "uploadedAt": "2024-01-15T16:50:00Z",
    "views": 250,
    "quality": "1080p"
  },
  "message": "VOD retrieved"
}
```

---

## GET /api/streams/:streamId/analytics
Get stream analytics.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Query Parameters
```
?timeRange=24hours  // 1hour, 24hours, 7days, 30days
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "streamId": "stream_123abc",
    "overview": {
      "totalViewers": 500,
      "concurrentViewers": 150,
      "peakViewers": 250,
      "avgWatchTime": 45,
      "totalWatchTime": 375
    },
    "engagement": {
      "chatMessages": 500,
      "reactions": 150,
      "donations": {
        "count": 25,
        "total": 250
      }
    },
    "demographics": {
      "topCountries": ["US", "UK", "CA"],
      "ageGroups": {
        "13-17": 10,
        "18-24": 40,
        "25-34": 35,
        "35+": 15
      }
    },
    "trafficSources": {
      "homepage": 100,
      "category": 150,
      "search": 100,
      "social": 100,
      "notifications": 50
    }
  },
  "message": "Analytics retrieved"
}
```

---

## GET /api/streams/:streamId/viewers
Get active viewers for stream.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "streamId": "stream_123abc",
    "totalViewers": 150,
    "viewers": [
      {
        "userId": "user_456def",
        "username": "janedoe",
        "displayName": "Jane Doe",
        "avatar": "https://cdn.example.com/avatars/user_456.jpg",
        "joinedAt": "2024-01-15T15:50:00Z"
      }
    ]
  },
  "message": "Viewers list retrieved"
}
```

---

## POST /api/streams/:streamId/record
Start recording a stream.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "streamId": "stream_123abc",
    "recordingId": "rec_456def",
    "recordingStarted": true
  },
  "message": "Stream recording started"
}
```

---

# MESSAGE ENDPOINTS

## POST /api/messages/send
Send a direct message.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Request Body
```json
{
  "recipientId": "user_456def",
  "content": "Hello! How are you?",
  "type": "text"
}
```

### Response (201 Created)
```json
{
  "success": true,
  "data": {
    "messageId": "msg_123abc",
    "senderId": "user_123abc",
    "recipientId": "user_456def",
    "conversationId": "conv_789xyz",
    "content": "Hello! How are you?",
    "type": "text",
    "status": "sent",
    "createdAt": "2024-01-15T16:00:00Z"
  },
  "message": "Message sent"
}
```

---

## GET /api/messages/:conversationId
Get messages from a conversation.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Query Parameters
```
?limit=50&offset=0&sort=-createdAt
```

### Response (200 OK)
```json
{
  "success": true,
  "data": [
    {
      "messageId": "msg_123abc",
      "senderId": "user_123abc",
      "content": "Hello!",
      "type": "text",
      "status": "read",
      "createdAt": "2024-01-15T15:00:00Z",
      "readAt": "2024-01-15T15:05:00Z"
    }
  ],
  "pagination": {
    "currentPage": 1,
    "totalItems": 100,
    "limit": 50
  },
  "message": "Messages retrieved"
}
```

---

## PUT /api/messages/:messageId
Edit a message.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Request Body
```json
{
  "content": "Updated message content"
}
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "messageId": "msg_123abc",
    "content": "Updated message content",
    "isEdited": true,
    "updatedAt": "2024-01-15T16:05:00Z"
  },
  "message": "Message updated"
}
```

---

## DELETE /api/messages/:messageId
Delete a message.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Response (200 OK)
```json
{
  "success": true,
  "message": "Message deleted"
}
```

---

## POST /api/messages/:messageId/reaction
Add reaction to a message.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Request Body
```json
{
  "emoji": "👍"  // thumbs up, heart, laugh, etc.
}
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "messageId": "msg_123abc",
    "reactions": {
      "👍": ["user_123abc", "user_456def"],
      "❤️": ["user_789xyz"]
    }
  },
  "message": "Reaction added"
}
```

---

## GET /api/messages/conversations
Get all conversations.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Query Parameters
```
?limit=20&sort=-lastMessageTime
```

### Response (200 OK)
```json
{
  "success": true,
  "data": [
    {
      "conversationId": "conv_789xyz",
      "participant": {
        "userId": "user_456def",
        "username": "janedoe",
        "displayName": "Jane Doe",
        "avatar": "https://cdn.example.com/avatars/user_456.jpg"
      },
      "lastMessage": "See you soon!",
      "lastMessageTime": "2024-01-15T15:00:00Z",
      "unreadCount": 2,
      "type": "direct"
    }
  ],
  "pagination": {
    "total": 10
  },
  "message": "Conversations retrieved"
}
```

---

## POST /api/messages/:conversationId/typing
Send typing indicator.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Response (200 OK)
```json
{
  "success": true,
  "message": "Typing indicator sent"
}
```

---

## POST /api/messages/:messageId/read
Mark message as read.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "messageId": "msg_123abc",
    "status": "read",
    "readAt": "2024-01-15T16:10:00Z"
  },
  "message": "Message marked as read"
}
```

---

## POST /api/messages/group/create
Create group chat.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
```

### Request Body
```json
{
  "members": [
    "user_456def",
    "user_789xyz",
    "user_012abc"
  ],
  "groupName": "Team Chat"
}
```

### Response (201 Created)
```json
{
  "success": true,
  "data": {
    "conversationId": "conv_group_123",
    "type": "group",
    "groupName": "Team Chat",
    "members": [ /* member list */ ],
    "createdAt": "2024-01-15T16:15:00Z"
  },
  "message": "Group chat created"
}
```

---

## POST /api/messages/:conversationId/upload
Upload file to message.

### Request Headers
```
Authorization: Bearer <JWT_TOKEN>
Content-Type: multipart/form-data
```

### Request Body (Form Data)
```
file: <file>
conversationId: conv_789xyz
```

### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "messageId": "msg_file_123",
    "fileId": "file_456def",
    "fileName": "document.pdf",
    "fileSize": 2048000,
    "fileType": "application/pdf",
    "downloadUrl": "https://cdn.example.com/files/file_456def.pdf",
    "createdAt": "2024-01-15T16:20:00Z"
  },
  "message": "File uploaded and message sent"
}
```

---

# WHITEBOARD ENDPOINTS

## POST /api/boards
Create a new teaching whiteboard (standalone or attached to a live stream/call room).

## GET /api/boards
List the current user's boards and public boards.

## GET /api/boards/room/:roomId
Get or auto-create the shared whiteboard linked to a `streamId` or `callId`.

## GET /api/boards/:boardId
Get whiteboard details and saved drawing elements.

## PUT /api/boards/:boardId
Update board title, elements JSON array, background style, or collaborative editing permissions.

## DELETE /api/boards/:boardId
Delete a whiteboard (owner only).

---

# HEALTH & UTILITY ENDPOINTS

## GET /health
Server health check.

### Response (200 OK)
```json
{
  "status": "OK",
  "timestamp": "2024-01-15T16:25:00Z",
  "uptime": 86400,
  "environment": "production",
  "database": "Connected",
  "redis": "Connected",
  "version": "1.0.0"
}
```

---

## Common Error Codes Reference

| Code | Status | Description |
|------|--------|-------------|
| AUTH_001 | 401 | Invalid credentials |
| AUTH_002 | 401 | Email already registered |
| AUTH_003 | 403 | Email not verified |
| AUTH_004 | 403 | Account locked |
| AUTH_005 | 401 | Token expired |
| AUTH_006 | 401 | Invalid token |
| AUTH_008 | 401 | Invalid 2FA code |
| AUTH_009 | 403 | Subscription tier required |
| CALL_001 | 404 | User not found |
| CALL_002 | 400 | User offline |
| CALL_003 | 400 | Call already ended |
| CALL_004 | 408 | Call timeout |
| CALL_007 | 400 | Recording not supported |
| CALL_009 | 429 | Call limit exceeded |
| NOT_FOUND | 404 | Resource not found |
| VALIDATION_ERROR | 400 | Input validation failed |
| INTERNAL_ERROR | 500 | Server error |

---

**Last Updated:** January 15, 2024
**API Version:** 1.0
**Status:** Stable
