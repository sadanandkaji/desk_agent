# Error Handling Guide

## Error Response Format

### Standard Error Response
```json
{
  "success": false,
  "message": "Human-readable error message",
  "code": "ERROR_CODE_123",
  "statusCode": 400,
  "timestamp": "2024-01-15T10:30:00Z",
  "requestId": "req_xyz789",
  "errors": [
    {
      "field": "email",
      "message": "Invalid email format",
      "code": "INVALID_FORMAT"
    }
  ],
  "suggestions": [
    "Check your email format",
    "Make sure to include @ symbol"
  ]
}
```

---

## HTTP Status Codes

### 2xx Success
- `200 OK` - Request successful, returning data
- `201 Created` - Resource created successfully
- `202 Accepted` - Request accepted for processing
- `204 No Content` - Successful, no content to return

### 3xx Redirection
- `301 Moved Permanently` - Resource moved
- `302 Found` - Temporary redirect
- `304 Not Modified` - Use cached version

### 4xx Client Error
- `400 Bad Request` - Invalid request format/parameters
- `401 Unauthorized` - Missing/invalid authentication
- `403 Forbidden` - Valid auth but insufficient permissions
- `404 Not Found` - Resource doesn't exist
- `409 Conflict` - Resource already exists (duplicate)
- `429 Too Many Requests` - Rate limit exceeded
- `422 Unprocessable Entity` - Validation failed

### 5xx Server Error
- `500 Internal Server Error` - Unexpected server error
- `501 Not Implemented` - Feature not implemented
- `502 Bad Gateway` - Gateway error
- `503 Service Unavailable` - Server maintenance/overload
- `504 Gateway Timeout` - Request timeout

---

## Error Code Reference

### Authentication Errors (AUTH_xxx)
```
AUTH_001  |  401  |  Invalid credentials
AUTH_002  |  409  |  Email already registered
AUTH_003  |  403  |  Email not verified
AUTH_004  |  423  |  Account locked
AUTH_005  |  401  |  Token expired
AUTH_006  |  401  |  Invalid token
AUTH_007  |  401  |  2FA required
AUTH_008  |  401  |  Invalid 2FA code
AUTH_009  |  403  |  Subscription tier required
AUTH_010  |  401  |  Session expired
```

### User Errors (USER_xxx)
```
USER_001  |  404  |  User not found
USER_002  |  409  |  Username already taken
USER_003  |  400  |  Invalid username format
USER_004  |  400  |  User is deleted
USER_005  |  403  |  User is blocked
USER_006  |  400  |  Cannot follow yourself
USER_007  |  404  |  Profile not found
USER_008  |  400  |  Invalid profile data
```

### Call Errors (CALL_xxx)
```
CALL_001  |  404  |  User not found
CALL_002  |  400  |  User offline
CALL_003  |  400  |  Call already ended
CALL_004  |  408  |  Call timeout
CALL_005  |  400  |  Network error
CALL_006  |  400  |  Permission denied
CALL_007  |  400  |  Recording not supported
CALL_008  |  400  |  ICE connection failed
CALL_009  |  429  |  Call limit exceeded
CALL_010  |  400  |  Invalid session
```

### Stream Errors (STREAM_xxx)
```
STREAM_001  |  404  |  Stream not found
STREAM_002  |  400  |  Stream already ended
STREAM_003  |  400  |  Invalid stream key
STREAM_004  |  400  |  Bitrate too high
STREAM_005  |  408  |  Stream timeout
STREAM_006  |  400  |  Encoder error
STREAM_007  |  413  |  Storage quota exceeded
STREAM_008  |  400  |  Geographical restriction
```

### Message Errors (MSG_xxx)
```
MSG_001  |  400  |  Message too long
MSG_002  |  404  |  Recipient not found
MSG_003  |  403  |  Recipient blocked you
MSG_004  |  404  |  Conversation not found
MSG_005  |  413  |  File too large
MSG_006  |  415  |  Unsupported file type
MSG_007  |  429  |  Rate limit exceeded
MSG_008  |  400  |  Encryption failed
MSG_009  |  404  |  Message not found
MSG_010  |  403  |  Cannot delete message
```

### Validation Errors (VALIDATION_xxx)
```
VALIDATION_001  |  400  |  Required field missing
VALIDATION_002  |  400  |  Invalid field format
VALIDATION_003  |  400  |  Field too long
VALIDATION_004  |  400  |  Field too short
VALIDATION_005  |  400  |  Invalid email format
VALIDATION_006  |  400  |  Invalid password format
VALIDATION_007  |  400  |  Passwords don't match
VALIDATION_008  |  400  |  Invalid date format
VALIDATION_009  |  400  |  Invalid number format
VALIDATION_010  |  400  |  Invalid choice
```

### Database Errors (DB_xxx)
```
DB_001  |  500  |  Connection failed
DB_002  |  500  |  Query timeout
DB_003  |  500  |  Duplicate key error
DB_004  |  500  |  Invalid query
DB_005  |  500  |  Transaction failed
```

### System Errors (SYS_xxx)
```
SYS_001  |  500  |  Internal server error
SYS_002  |  500  |  Configuration error
SYS_003  |  503  |  Service unavailable
SYS_004  |  504  |  Gateway timeout
SYS_005  |  429  |  Rate limit exceeded
SYS_006  |  413  |  Payload too large
```

---

## Implementation Examples

### Authentication Error
```javascript
// Request
POST /api/auth/login
{
  "email": "user@example.com",
  "password": "wrong_password"
}

// Response (401)
{
  "success": false,
  "message": "Invalid email or password",
  "code": "AUTH_001",
  "statusCode": 401,
  "timestamp": "2024-01-15T10:30:00Z"
}
```

### Validation Error
```javascript
// Request
POST /api/users
{
  "email": "invalid-email",
  "username": "ab",  // too short
  "password": "weak"  // doesn't meet requirements
}

// Response (400)
{
  "success": false,
  "message": "Validation failed",
  "code": "VALIDATION_002",
  "statusCode": 400,
  "errors": [
    {
      "field": "email",
      "message": "Invalid email format",
      "code": "VALIDATION_005"
    },
    {
      "field": "username",
      "message": "Username must be 3-20 characters",
      "code": "VALIDATION_004"
    },
    {
      "field": "password",
      "message": "Password must contain uppercase, lowercase, number and special char",
      "code": "VALIDATION_006"
    }
  ],
  "suggestions": [
    "Use valid email (example@domain.com)",
    "Username must be 3-20 characters",
    "Password must be 8+ chars with mixed case, number, and special character"
  ]
}
```

### Resource Not Found Error
```javascript
// Request
GET /api/users/invalid_id

// Response (404)
{
  "success": false,
  "message": "User not found",
  "code": "USER_001",
  "statusCode": 404,
  "timestamp": "2024-01-15T10:30:00Z"
}
```

### Permission Error
```javascript
// Request
DELETE /api/users/other_user_id

// Response (403)
{
  "success": false,
  "message": "Insufficient permissions to delete this user",
  "code": "AUTH_009",
  "statusCode": 403,
  "timestamp": "2024-01-15T10:30:00Z",
  "suggestions": [
    "You can only delete your own account",
    "Contact admin if you need help"
  ]
}
```

### Rate Limit Error
```javascript
// Response (429)
{
  "success": false,
  "message": "Too many requests, please try again later",
  "code": "SYS_005",
  "statusCode": 429,
  "timestamp": "2024-01-15T10:30:00Z",
  "retryAfter": 30,
  "headers": {
    "Retry-After": "30",
    "X-RateLimit-Limit": "100",
    "X-RateLimit-Remaining": "0",
    "X-RateLimit-Reset": "1234567890"
  }
}
```

### Server Error
```javascript
// Response (500)
{
  "success": false,
  "message": "An unexpected error occurred",
  "code": "SYS_001",
  "statusCode": 500,
  "timestamp": "2024-01-15T10:30:00Z",
  "requestId": "req_xyz789",
  "suggestions": [
    "Please try again later",
    "If problem persists, contact support"
  ],
  "supportContact": "support@videostream.com",
  "errorTracking": "Contact support with Request ID: req_xyz789"
}
```

---

## Error Handling Best Practices

### Client-Side Handling
```javascript
// Always check success flag
if (response.data.success) {
  // Handle success
} else {
  // Handle error
  const error = response.data;
  
  // Log error
  console.error(`Error: ${error.code}`, error.message);
  
  // Show user-friendly message
  showError(error.message);
  
  // Handle specific errors
  switch (error.code) {
    case 'AUTH_005':
      // Token expired - refresh or login again
      refreshToken();
      break;
    case 'SYS_005':
      // Rate limited - wait and retry
      scheduleRetry(error.retryAfter);
      break;
    default:
      // Generic error handling
      break;
  }
}
```

### Server-Side Handling
```javascript
// Global Error Handler
app.use((err, req, res, next) => {
  const errorCode = err.code || 'SYS_001';
  const statusCode = err.statusCode || 500;
  
  logger.error(`Error [${errorCode}]: ${err.message}`);
  
  res.status(statusCode).json({
    success: false,
    message: err.message,
    code: errorCode,
    statusCode,
    timestamp: new Date().toISOString(),
    requestId: req.id,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

// Custom Error Class
class AppError extends Error {
  constructor(message, statusCode, code) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    Error.captureStackTrace(this, this.constructor);
  }
}

// Usage
throw new AppError(
  'Email already registered',
  409,
  'AUTH_002'
);
```

---

## Logging Best Practices

### Log Levels
```
DEBUG: Detailed information for debugging
INFO: General informational messages
WARN: Warning messages (potential issues)
ERROR: Error messages (problems occurred)
FATAL: Fatal errors (system crash)
```

### What to Log
```
✓ User authentication events (login, logout, 2FA)
✓ Permission changes
✓ API errors with context
✓ Database errors
✓ Performance issues (slow queries)
✗ Passwords or sensitive data
✗ Full user data in logs
✗ API keys or tokens
```

### Log Format
```
[TIMESTAMP] [LEVEL] [CONTEXT] MESSAGE
[2024-01-15T10:30:00.123Z] [ERROR] [AUTH] Failed login attempt - user: john@example.com, IP: 192.168.1.1
```

---

**Last Updated:** January 15, 2024
**Version:** 1.0
**Status:** Production Ready
