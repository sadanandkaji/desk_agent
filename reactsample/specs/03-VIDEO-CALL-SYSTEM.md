# Video Call System Specifications

## Overview
Complete specifications for the one-to-one video call functionality in VideoStream Pro.

## Call Types

### 1. Peer-to-Peer (P2P) Calls
- Direct connection between two users
- Minimum latency
- Encrypted end-to-end
- Maximum 2 participants

### 2. Group Calls
- Up to 10 participants (Free: 2, Premium: 10)
- WebRTC mesh topology for small groups
- Selective forwarding for larger groups
- Recording capability

## Technical Architecture

### WebRTC Configuration

**ICE Servers**:
```json
{
  "iceServers": [
    {
      "urls": ["stun:stun.l.google.com:19302"],
      "type": "stun"
    },
    {
      "urls": ["turn:turnserver.example.com:3478"],
      "credential": "password",
      "username": "user",
      "type": "turn"
    }
  ]
}
```

**Codec Support**:
- **Video**: VP8, VP9, H.264
- **Audio**: Opus, G.722, PCMU
- **Preferred**: VP8/Opus for optimal performance

**Media Constraints**:
```json
{
  "audio": {
    "echoCancellation": true,
    "noiseSuppression": true,
    "autoGainControl": true,
    "sampleRate": { "ideal": 48000 }
  },
  "video": {
    "width": { "ideal": 1280 },
    "height": { "ideal": 720 },
    "frameRate": { "ideal": 30 }
  }
}
```

## Call Flow

### Initiation
1. User A requests call to User B
2. Signal sent via signaling server (Socket.io)
3. User B receives call notification
4. User B accepts/rejects call
5. If accepted: ICE candidate exchange begins
6. SDP offer/answer exchange
7. P2P connection established
8. Media streams start flowing

### Call Lifecycle States
```
IDLE → CALLING → CONNECTING → ACTIVE → ENDING → ENDED
        ↓          ↓           ↓       ↓
       REJECTED  FAILED    DISCONNECTED
```

**State Descriptions**:
- **IDLE**: No active call
- **CALLING**: Call initiated, waiting for response (30-second timeout)
- **CONNECTING**: Connection being established
- **ACTIVE**: Connected, media flowing
- **ENDING**: User initiated end
- **ENDED**: Call terminated
- **REJECTED**: Callee rejected the call
- **FAILED**: Connection failed
- **DISCONNECTED**: Unexpected disconnection

### Termination
- Either party can end the call
- Graceful teardown of connections
- Release of media streams
- Database update with call metadata
- Notification sent to both parties

## Media Quality Management

### Adaptive Bitrate (ABR)
- Monitor network bandwidth continuously
- Adjust video bitrate: 250kbps - 2.5Mbps
- Adjust video resolution: 320x240 - 1280x720
- Adjust frame rate: 15fps - 30fps
- Audio bitrate: 16kbps - 128kbps

### Quality Levels
```
Poor (< 1Mbps):     320x240, 15fps, 250kbps
Fair (1-2Mbps):     640x480, 24fps, 750kbps
Good (2-4Mbps):     960x720, 30fps, 1.5Mbps
Excellent (> 4Mbps): 1280x720, 30fps, 2.5Mbps
```

### Statistics Tracking
```json
{
  "audio": {
    "bytesReceived": 125000,
    "bytesSent": 120000,
    "jitter": 5,
    "packetsLost": 2,
    "totalPackets": 2500
  },
  "video": {
    "bytesReceived": 5000000,
    "bytesSent": 4800000,
    "framesDecoded": 1800,
    "framesDropped": 10,
    "framerate": 29,
    "frameWidth": 1280,
    "frameHeight": 720
  },
  "connection": {
    "currentRoundTripTime": 45,
    "availableOutgoingBitrate": 2500000,
    "availableIncomingBitrate": 2400000
  }
}
```

## User Interface Components

### Call Window
- Main video display (caller/callee)
- Self video preview (small corner window)
- Call duration counter
- Network quality indicator
- Control buttons:
  - Mute/Unmute audio
  - Enable/Disable video
  - Screen share
  - Record call
  - End call
  - Settings

### Call Controls
```
Control          | Keyboard | Availability
---|---|---
Mute Audio       | M        | Active call
Mute Video       | V        | Active call
Screen Share     | S        | Active call
Record Call      | R        | Active call + Premium
End Call         | E        | Active call
Full Screen      | F        | Any time
Settings         | Ctrl+,   | Any time
```

### Call Notifications
- **Incoming Call**: Visual + Audio notification (can mute)
- **Call Missed**: Notification + history entry
- **Network Issues**: In-call warning badge
- **Call Ended**: Notification with duration and quality stats

## Recording Specifications

### Recording Features
- Server-side recording for compliance
- Client-side recording for sharing
- Automatic quality selection (480p, 720p, 1080p)
- Maximum duration: 240 minutes
- Storage: 5GB free tier, expandable

### File Format
- **Video Codec**: H.264
- **Audio Codec**: AAC
- **Container**: MP4
- **Frame Rate**: 30fps
- **Bitrate**: 2.5Mbps

### Recording Controls
- Start/Stop recording
- Pause/Resume recording (manual only)
- Download recording
- Delete recording
- Share recording link (private/public)
- Automatic deletion after 30 days (storage overflow)

## Privacy & Security

### End-to-End Encryption (E2EE)
- DTLS-SRTP for media encryption
- TLS 1.3 for signaling
- Perfect forward secrecy
- Key rotation every 24 hours

### Data Protection
- Call metadata encrypted in transit
- IP address masking for privacy
- No plaintext logging of calls
- GDPR-compliant data retention (deleted after 90 days)

### User Consent
- Recording consent before recording
- GDPR pop-up for first-time users
- Call analytics opt-in/opt-out
- Privacy policy acknowledgment

## Connection Management

### Network Recovery
- Auto-reconnection on temporary disconnect (up to 30 seconds)
- ICE candidate refresh if connection fails
- Fallback to alternative network paths
- Maximum reconnection attempts: 5

### Timeout Handling
- Incoming call timeout: 30 seconds
- Connection timeout: 60 seconds
- Idle timeout: 1800 seconds
- Server-side heartbeat: Every 30 seconds

## Performance Requirements

### Target Metrics
| Metric | Target | Maximum |
|--------|--------|---------|
| Connection Setup Time | 2 seconds | 5 seconds |
| Latency | < 100ms | 150ms |
| Packet Loss | < 1% | 3% |
| Audio Delay | < 100ms | 150ms |
| Video Latency | < 200ms | 300ms |
| CPU Usage | 15-25% | 50% |
| Memory Usage | 100-150MB | 300MB |
| Bandwidth (1-to-1) | 1-2Mbps | 2.5Mbps |

## Error Handling

### Common Errors
```
CALL_001: User not found
CALL_002: User offline
CALL_003: User rejected call
CALL_004: Call timeout
CALL_005: Network error
CALL_006: Permission denied (mic/camera)
CALL_007: Codec negotiation failed
CALL_008: ICE connection failed
CALL_009: Call limit exceeded
CALL_010: Invalid session
```

### Recovery Strategies
1. Automatic reconnection
2. Quality degradation
3. Fallback to audio-only
4. User notification with retry option
5. Session refresh if applicable

## Browser Support
- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+
- Mobile browsers: iOS Safari 14.5+, Chrome Android 90+

## Testing Requirements
- Load testing: 1000 concurrent calls
- Latency testing: < 50ms p99
- Quality testing: Packet loss scenarios
- Security testing: Encryption verification
- Compatibility testing: All supported browsers

## Monitoring & Analytics

### KPIs
- Call connect rate: > 99%
- Average call duration
- Call quality score (MOS - Mean Opinion Score)
- Failed connection attempts
- Network metric trends

### Alerts
- Connection failure rate > 5%
- Average latency > 150ms
- Packet loss > 3%
- Server CPU > 80%
- Memory usage > 85%
