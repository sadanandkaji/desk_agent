const mongoose = require('mongoose');

const callSchema = new mongoose.Schema({
  // Call Participants
  initiator: {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    username: String,
    displayName: String
  },

  recipient: {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    username: String,
    displayName: String
  },

  // Call Information
  callId: {
    type: String,
    unique: true,
    required: true
  },

  type: {
    type: String,
    enum: ['one-to-one', 'group'],
    default: 'one-to-one'
  },

  status: {
    type: String,
    enum: ['pending', 'ringing', 'active', 'on-hold', 'ended', 'failed', 'cancelled', 'rejected', 'no-answer'],
    default: 'pending'
  },

  // Timing
  startTime: Date,
  endTime: Date,
  duration: {
    type: Number,
    default: 0 // in seconds
  },

  // Recording
  recordingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Recording',
    default: null
  },

  screenShared: {
    type: Boolean,
    default: false
  },

  screenShareDuration: {
    type: Number,
    default: 0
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
      default: 0 // in ms
    },
    packetLoss: {
      type: Number,
      default: 0 // in percentage
    },
    jitter: {
      type: Number,
      default: 0 // in ms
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
      enum: ['wifi', 'mobile', 'fiber', 'unknown'],
      default: 'unknown'
    }
  },

  // Device Information
  deviceInfo: {
    initiator: {
      device: String,
      os: String,
      browser: String
    },
    recipient: {
      device: String,
      os: String,
      browser: String
    }
  },

  // Additional Information
  failureReason: String,
  notes: String,

  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true,
  indexes: [
    { initiator: 1, createdAt: -1 },
    { recipient: 1, createdAt: -1 },
    { callId: 1 },
    { status: 1 },
    { createdAt: -1 }
  ]
});

// Auto-calculate duration when call ends
callSchema.pre('save', function(next) {
  if (this.startTime && this.endTime) {
    this.duration = Math.round((this.endTime - this.startTime) / 1000);
  }
  next();
});

module.exports = mongoose.model('Call', callSchema);
