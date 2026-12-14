const toNumber = (val, fallback = 0) => {
  if (val === null || val === undefined) return fallback;
  const num = Number(val);
  return Number.isNaN(num) ? fallback : num;
};

const serializeUserPublic = (user) => {
  if (!user) return null;
  return {
    id: user.id,
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
    bio: user.bio || '',
    avatarUrl: user.avatarUrl || null,
    avatar: user.avatarUrl || null,
    coverImageUrl: user.coverImageUrl || null,
    tier: (user.tier || 'FREE').toLowerCase(),
    role: (user.role || 'USER').toLowerCase(),
    status: (user.status || 'ACTIVE').toLowerCase(),
    emailVerified: Boolean(user.emailVerified),
    identityVerified: Boolean(user.identityVerified),
    streamerBadge: Boolean(user.streamerBadge),
    country: user.country || null,
    socialLinks: user.socialLinks || {},
    statistics: {
      totalCalls: user.totalCalls || 0,
      totalStreams: user.totalStreams || 0,
      totalFollowers: user.totalFollowers || 0,
      totalFollowing: user.totalFollowing || 0,
      totalDonationsReceived: toNumber(user.totalDonationsReceived),
      totalHoursStreamed: toNumber(user.totalHoursStreamed),
    },
    createdAt: user.createdAt,
    lastActive: user.lastActive,
  };
};

const serializeUserSelf = (user) => {
  if (!user) return null;
  return {
    ...serializeUserPublic(user),
    email: user.email,
    phoneNumber: user.phoneNumber || null,
    phoneVerified: Boolean(user.phoneVerified),
    address: user.address || null,
    twoFactorEnabled: Boolean(user.twoFactorEnabled),
    twoFactorMethod: user.twoFactorMethod ? user.twoFactorMethod.toLowerCase() : null,
    preferences: {
      language: user.language || 'en',
      timezone: user.timezone || 'UTC',
      theme: (user.theme || 'DARK').toLowerCase(),
      notifications: (user.notifications || 'ALL').toLowerCase(),
    },
    privacySettings: {
      profileVisibility: (user.profileVisibility || 'PUBLIC').toLowerCase(),
      allowDirectMessages: Boolean(user.allowDirectMessages),
      showOnlineStatus: Boolean(user.showOnlineStatus),
      allowCallNotifications: Boolean(user.allowCallNotifications),
      allowAnalyticsTracking: Boolean(user.allowAnalyticsTracking),
    },
    lastLogin: user.lastLogin,
    updatedAt: user.updatedAt,
  };
};

const serializeCall = (call, currentUserId = null) => {
  if (!call) return null;
  const initiator = call.initiator
    ? {
        id: call.initiator.id,
        userId: call.initiator.id,
        username: call.initiator.username,
        displayName: call.initiator.displayName,
        avatarUrl: call.initiator.avatarUrl || null,
        avatar: call.initiator.avatarUrl || null,
      }
    : null;
  const recipient = call.recipient
    ? {
        id: call.recipient.id,
        userId: call.recipient.id,
        username: call.recipient.username,
        displayName: call.recipient.displayName,
        avatarUrl: call.recipient.avatarUrl || null,
        avatar: call.recipient.avatarUrl || null,
      }
    : null;

  const isOutgoing = currentUserId ? call.initiatorId === currentUserId : undefined;
  const otherParticipant = currentUserId
    ? isOutgoing
      ? recipient
      : initiator
    : recipient;

  return {
    id: call.id,
    callId: call.callId,
    title: call.title || null,
    initiatorId: call.initiatorId,
    initiatorName: initiator?.displayName || initiator?.username || null,
    initiator,
    recipientId: call.recipientId,
    recipientName: recipient?.displayName || recipient?.username || null,
    recipient,
    participant: otherParticipant,
    direction: currentUserId ? (isOutgoing ? 'outgoing' : 'incoming') : undefined,
    type: (call.type || 'ONE_TO_ONE').toLowerCase().replace('_', '-'),
    status: (call.status || 'PENDING').toLowerCase(),
    startTime: call.startTime,
    endTime: call.endTime,
    duration: call.durationSeconds || 0,
    durationSeconds: call.durationSeconds || 0,
    isRecording: Boolean(call.isRecording),
    recordingId: call.recordingId || null,
    screenShared: Boolean(call.screenShared),
    screenShareDurationSeconds: call.screenShareDurationSeconds || 0,
    quality: {
      audioScore: toNumber(call.audioQualityScore, null),
      videoScore: toNumber(call.videoQualityScore, null),
      overallScore: toNumber(call.overallQualityScore, null),
      latency: call.averageLatencyMs ?? null,
      packetLoss: toNumber(call.packetLossPercentage, null),
      jitter: call.jitterMs ?? null,
    },
    networkInfo: call.networkInfo || null,
    deviceInfo: call.deviceInfo || null,
    participants: call.participants
      ? call.participants.map((p) => ({
          userId: p.userId,
          status: p.status.toLowerCase(),
          joinedAt: p.joinedAt,
          leftAt: p.leftAt,
          user: p.user ? serializeUserPublic(p.user) : undefined,
        }))
      : undefined,
    failureReason: call.failureReason || null,
    createdAt: call.createdAt,
    updatedAt: call.updatedAt,
  };
};

const serializeStream = (stream, includeKey = false) => {
  if (!stream) return null;
  const rtmpBase = process.env.RTMP_URL || 'rtmp://localhost:1935/live';
  const hlsBase = process.env.HLS_URL || 'http://localhost:8080/live';

  const result = {
    id: stream.id,
    streamId: stream.streamId,
    streamerId: stream.streamerId,
    streamer: stream.streamer
      ? {
          id: stream.streamer.id,
          userId: stream.streamer.id,
          username: stream.streamer.username,
          displayName: stream.streamer.displayName,
          avatarUrl: stream.streamer.avatarUrl || null,
          avatar: stream.streamer.avatarUrl || null,
          streamerBadge: Boolean(stream.streamer.streamerBadge),
        }
      : null,
    title: stream.title,
    description: stream.description || '',
    category: stream.category,
    tags: stream.tags || [],
    thumbnailUrl: stream.thumbnailUrl || null,
    thumbnail: stream.thumbnailUrl || null,
    coverImageUrl: stream.coverImageUrl || null,
    status: (stream.status || 'ACTIVE').toLowerCase(),
    startTime: stream.startTime,
    startedAt: stream.startTime,
    endTime: stream.endTime,
    scheduledTime: stream.scheduledTime,
    duration: stream.durationSeconds || 0,
    durationSeconds: stream.durationSeconds || 0,
    recordingId: stream.recordingId || null,
    isPublic: Boolean(stream.isPublic),
    isPrivate: Boolean(stream.isPrivate),
    allowChat: Boolean(stream.allowChat),
    chatEnabled: Boolean(stream.allowChat),
    allowDonations: Boolean(stream.allowDonations),
    quality: stream.resolution || '720p',
    resolution: stream.resolution || '720p',
    bitrate: stream.bitratekbps || 2500,
    frameRate: stream.frameRate || 30,
    viewers: stream.concurrentViewers || 0,
    concurrentViewers: stream.concurrentViewers || 0,
    totalViewers: stream.totalViewers || 0,
    peakViewers: stream.peakViewers || 0,
    chatMessages: stream.chatMessages || 0,
    reactions: stream.reactions || 0,
    donationsCount: stream.donationsCount || 0,
    donationsTotal: toNumber(stream.donationsTotal),
    hlsPlaybackUrl: `${hlsBase}/${stream.streamId}.m3u8`,
    createdAt: stream.createdAt,
    updatedAt: stream.updatedAt,
  };

  if (includeKey) {
    result.streamKey = stream.streamKey;
    result.rtmpUrl = rtmpBase;
  }

  return result;
};

const serializeMessage = (message, currentUserId = null) => {
  if (!message) return null;
  return {
    id: message.id,
    messageId: message.messageId,
    conversationId: message.conversationId,
    senderId: message.senderId,
    isOwn: currentUserId ? message.senderId === currentUserId : undefined,
    sender: message.sender
      ? {
          id: message.sender.id,
          userId: message.sender.id,
          username: message.sender.username,
          displayName: message.sender.displayName,
          avatarUrl: message.sender.avatarUrl || null,
        }
      : null,
    content: message.isDeleted ? '[Message deleted]' : message.content,
    type: (message.type || 'TEXT').toLowerCase(),
    metadata: message.metadata || null,
    reactions: message.reactions || {},
    attachments: message.attachments || [],
    status: (message.status || 'SENT').toLowerCase(),
    readBy: message.readBy || [],
    isEdited: Boolean(message.isEdited),
    editedAt: message.editedAt,
    isDeleted: Boolean(message.isDeleted),
    createdAt: message.createdAt,
    updatedAt: message.updatedAt,
    readAt: message.readAt,
  };
};

const serializeConversation = (conv, currentUserId, unreadCount = 0) => {
  if (!conv) return null;
  const participants = (conv.participants || []).map((p) => ({
    userId: p.userId,
    role: p.role.toLowerCase(),
    lastReadAt: p.lastReadAt,
    user: p.user ? serializeUserPublic(p.user) : null,
  }));

  const otherParticipant =
    conv.type === 'DIRECT'
      ? participants.find((p) => p.userId !== currentUserId)?.user || null
      : null;

  const name =
    conv.type === 'GROUP'
      ? conv.groupInfo?.name || 'Group Chat'
      : otherParticipant?.displayName || otherParticipant?.username || 'Direct Message';

  return {
    id: conv.id,
    conversationId: conv.conversationId,
    type: (conv.type || 'DIRECT').toLowerCase(),
    name,
    groupInfo: conv.groupInfo || null,
    participant: otherParticipant,
    participants,
    lastMessage: conv.lastMessageText || '',
    lastMessageText: conv.lastMessageText || '',
    lastMessageTime: conv.lastMessageTimestamp,
    lastMessageTimestamp: conv.lastMessageTimestamp,
    lastMessageSenderUsername: conv.lastMessageSenderUsername || null,
    unreadCount,
    isArchived: Boolean(conv.isArchived),
    isMuted: Boolean(conv.isMuted),
    isPinned: Boolean(conv.isPinned),
    createdAt: conv.createdAt,
    updatedAt: conv.updatedAt,
  };
};

const serializeNotification = (notif) => {
  if (!notif) return null;
  return {
    id: notif.id,
    notificationId: notif.notificationId,
    recipientId: notif.recipientId,
    type: notif.type,
    title: notif.title,
    message: notif.message,
    relatedEntity: notif.relatedEntity || null,
    sender: notif.senderId
      ? {
          userId: notif.senderId,
          username: notif.senderUsername,
          displayName: notif.senderDisplayName,
          avatarUrl: notif.senderAvatarUrl,
        }
      : null,
    isRead: Boolean(notif.isRead),
    readAt: notif.readAt,
    priority: (notif.priority || 'NORMAL').toLowerCase(),
    channels: notif.channels || {},
    createdAt: notif.createdAt,
  };
};

module.exports = {
  serializeUserPublic,
  serializeUserSelf,
  serializeCall,
  serializeStream,
  serializeMessage,
  serializeConversation,
  serializeNotification,
};
