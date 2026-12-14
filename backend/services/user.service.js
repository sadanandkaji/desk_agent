const bcrypt = require('bcryptjs');
const { prisma } = require('../config/prisma');
const { ApiError } = require('../middleware/errorHandler.middleware');
const { serializeUserPublic, serializeUserSelf, serializeStream } = require('../utils/serializers');
const { sanitizeString } = require('../utils/validators');
const { buildPagination } = require('../utils/response');
const notificationService = require('./notification.service');

const resolveUser = async (userIdOrUsername) => {
  const user = await prisma.user.findFirst({
    where: {
      isDeleted: false,
      OR: [{ id: userIdOrUsername }, { username: userIdOrUsername }],
    },
  });
  if (!user) {
    throw new ApiError('User not found', 404, 'USER_001');
  }
  return user;
};

const assertSelfOrAdmin = (reqUser, targetUserId) => {
  if (reqUser.id !== targetUserId && reqUser.role !== 'admin') {
    throw new ApiError('You do not have permission to modify this user', 403, 'AUTH_009');
  }
};

const getUserProfile = async (userId, requesterId = null) => {
  const user = await resolveUser(userId);
  const isSelf = requesterId === user.id;

  const isFollowing =
    requesterId && !isSelf
      ? Boolean(
          await prisma.follow.findUnique({
            where: {
              followerId_followingId: {
                followerId: requesterId,
                followingId: user.id,
              },
            },
          })
        )
      : false;

  const serialized = isSelf ? serializeUserSelf(user) : serializeUserPublic(user);
  return { ...serialized, isFollowing };
};

const updateUserProfile = async (targetUserId, requester, body) => {
  const user = await resolveUser(targetUserId);
  assertSelfOrAdmin(requester, user.id);

  const data = {};
  if (body.displayName !== undefined) data.displayName = sanitizeString(body.displayName, 50);
  if (body.bio !== undefined) data.bio = sanitizeString(body.bio, 500);
  if (body.phoneNumber !== undefined) data.phoneNumber = sanitizeString(body.phoneNumber, 20);
  if (body.address !== undefined) data.address = sanitizeString(body.address, 255);
  if (body.country !== undefined) data.country = sanitizeString(body.country, 100);
  if (body.location !== undefined && body.country === undefined) {
    data.country = sanitizeString(body.location, 100);
  }

  if (body.socialLinks && typeof body.socialLinks === 'object') {
    data.socialLinks = { ...(user.socialLinks || {}), ...body.socialLinks };
  }
  if (body.website !== undefined) {
    data.socialLinks = {
      ...(data.socialLinks || user.socialLinks || {}),
      website: sanitizeString(body.website, 300),
    };
  }

  if (body.preferences && typeof body.preferences === 'object') {
    if (body.preferences.language) data.language = sanitizeString(body.preferences.language, 10);
    if (body.preferences.timezone) data.timezone = sanitizeString(body.preferences.timezone, 50);
    if (body.preferences.theme) {
      const theme = String(body.preferences.theme).toUpperCase();
      if (['LIGHT', 'DARK'].includes(theme)) data.theme = theme;
    }
    if (body.preferences.notifications) {
      const notif = String(body.preferences.notifications).toUpperCase();
      if (['ALL', 'IMPORTANT', 'NONE'].includes(notif)) data.notifications = notif;
    }
  }

  if (body.privacySettings && typeof body.privacySettings === 'object') {
    const p = body.privacySettings;
    if (p.profileVisibility) {
      const vis = String(p.profileVisibility).toUpperCase();
      if (['PUBLIC', 'FRIENDS', 'PRIVATE'].includes(vis)) data.profileVisibility = vis;
    }
    if (typeof p.allowDirectMessages === 'boolean') data.allowDirectMessages = p.allowDirectMessages;
    if (typeof p.showOnlineStatus === 'boolean') data.showOnlineStatus = p.showOnlineStatus;
    if (typeof p.allowCallNotifications === 'boolean') data.allowCallNotifications = p.allowCallNotifications;
    if (typeof p.allowAnalyticsTracking === 'boolean') data.allowAnalyticsTracking = p.allowAnalyticsTracking;
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data,
  });

  return serializeUserSelf(updated);
};

const updateAvatar = async (targetUserId, requester, file) => {
  const user = await resolveUser(targetUserId);
  assertSelfOrAdmin(requester, user.id);

  if (!file) {
    throw new ApiError('Avatar image file is required', 400, 'VALIDATION_001');
  }

  const baseUrl = process.env.CDN_URL || `http://${process.env.HOST || 'localhost'}:${process.env.PORT || 5000}`;
  const avatarUrl = `${baseUrl}/uploads/avatars/${file.filename}`;

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { avatarUrl },
  });

  return {
    userId: updated.id,
    avatarUrl: updated.avatarUrl,
    url: updated.avatarUrl,
    updatedAt: updated.updatedAt,
  };
};

const getUserSettings = async (targetUserId, requester) => {
  const user = await resolveUser(targetUserId);
  assertSelfOrAdmin(requester, user.id);

  return {
    userId: user.id,
    preferences: {
      language: user.language,
      timezone: user.timezone,
      theme: user.theme.toLowerCase(),
      notifications: user.notifications.toLowerCase(),
    },
    privacySettings: {
      profileVisibility: user.profileVisibility.toLowerCase(),
      allowDirectMessages: user.allowDirectMessages,
      showOnlineStatus: user.showOnlineStatus,
      allowCallNotifications: user.allowCallNotifications,
      allowAnalyticsTracking: user.allowAnalyticsTracking,
    },
    twoFactorEnabled: user.twoFactorEnabled,
    twoFactorMethod: user.twoFactorMethod ? user.twoFactorMethod.toLowerCase() : null,
  };
};

const updateUserSettings = async (targetUserId, requester, body) => {
  const updated = await updateUserProfile(targetUserId, requester, body);
  return {
    userId: updated.id,
    preferences: updated.preferences,
    privacySettings: updated.privacySettings,
  };
};

const getUserStatistics = async (targetUserId, timeRange = '30days') => {
  const user = await resolveUser(targetUserId);

  const rangeMap = {
    '7days': 7,
    '30days': 30,
    '90days': 90,
    '1year': 365,
  };
  const days = rangeMap[timeRange];
  const since = days ? new Date(Date.now() - days * 24 * 60 * 60 * 1000) : null;
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

  const callWhere = {
    OR: [{ initiatorId: user.id }, { recipientId: user.id }],
    ...(since ? { createdAt: { gte: since } } : {}),
  };

  const [calls, monthCalls, streams, monthStreams, followerIds, followingIds] = await Promise.all([
    prisma.call.findMany({
      where: callWhere,
      select: { durationSeconds: true, status: true },
    }),
    prisma.call.findMany({
      where: {
        OR: [{ initiatorId: user.id }, { recipientId: user.id }],
        createdAt: { gte: monthStart },
      },
      select: { durationSeconds: true },
    }),
    prisma.stream.findMany({
      where: {
        streamerId: user.id,
        ...(since ? { createdAt: { gte: since } } : {}),
      },
      select: { totalViewers: true, durationSeconds: true, peakViewers: true },
    }),
    prisma.stream.findMany({
      where: {
        streamerId: user.id,
        createdAt: { gte: monthStart },
      },
      select: { totalViewers: true },
    }),
    prisma.follow.findMany({
      where: { followingId: user.id },
      select: { followerId: true },
    }),
    prisma.follow.findMany({
      where: { followerId: user.id },
      select: { followingId: true },
    }),
  ]);

  const totalCallDurationSec = calls.reduce((sum, c) => sum + (c.durationSeconds || 0), 0);
  const missedCalls = calls.filter((c) => ['NO_ANSWER', 'REJECTED', 'CANCELLED'].includes(c.status)).length;
  const monthCallDurationMin = Math.round(
    monthCalls.reduce((sum, c) => sum + (c.durationSeconds || 0), 0) / 60
  );

  const totalStreamViewers = streams.reduce((sum, s) => sum + (s.totalViewers || 0), 0);
  const totalStreamHours = Number(
    (streams.reduce((sum, s) => sum + (s.durationSeconds || 0), 0) / 3600).toFixed(2)
  );
  const monthStreamViewers = monthStreams.reduce((sum, s) => sum + (s.totalViewers || 0), 0);

  const followerSet = new Set(followerIds.map((f) => f.followerId));
  const mutualFriends = followingIds.filter((f) => followerSet.has(f.followingId)).length;

  return {
    userId: user.id,
    // Flat fields for quick dashboard consumption
    totalCalls: Math.max(user.totalCalls, calls.length),
    totalStreams: Math.max(user.totalStreams, streams.length),
    totalFollowers: user.totalFollowers,
    totalFollowing: user.totalFollowing,
    totalHoursStreamed: Math.max(Number(user.totalHoursStreamed || 0), totalStreamHours),
    avgCallDuration: calls.length ? Math.round(totalCallDurationSec / calls.length) : 0,
    avgViewers: streams.length ? Math.round(totalStreamViewers / streams.length) : 0,
    // Spec structured fields
    calls: {
      totalCalls: calls.length,
      totalDuration: Math.round(totalCallDurationSec / 60),
      averageDuration: calls.length ? Math.round(totalCallDurationSec / 60 / calls.length) : 0,
      missedCalls,
      thisMonth: {
        calls: monthCalls.length,
        duration: monthCallDurationMin,
      },
    },
    streams: {
      totalStreams: streams.length,
      totalViewers: totalStreamViewers,
      totalHours: totalStreamHours,
      averageViewers: streams.length ? Math.round(totalStreamViewers / streams.length) : 0,
      thisMonth: {
        streams: monthStreams.length,
        viewers: monthStreamViewers,
      },
    },
    social: {
      followers: user.totalFollowers,
      following: user.totalFollowing,
      mutualFriends,
    },
  };
};

const followUser = async (followerId, targetUserId) => {
  const target = await resolveUser(targetUserId);
  if (followerId === target.id) {
    throw new ApiError('Cannot follow yourself', 400, 'USER_006');
  }

  const existing = await prisma.follow.findUnique({
    where: {
      followerId_followingId: { followerId, followingId: target.id },
    },
  });

  if (existing) {
    return {
      followerId,
      followingId: target.id,
      followedAt: existing.createdAt,
      alreadyFollowing: true,
    };
  }

  const [follow, followerUser] = await prisma.$transaction([
    prisma.follow.create({
      data: { followerId, followingId: target.id },
    }),
    prisma.user.update({
      where: { id: followerId },
      data: { totalFollowing: { increment: 1 } },
    }),
    prisma.user.update({
      where: { id: target.id },
      data: { totalFollowers: { increment: 1 } },
    }),
  ]);

  notificationService
    .createNotification({
      recipientId: target.id,
      type: 'NEW_FOLLOWER',
      title: 'New Follower',
      message: `${followerUser.displayName} (@${followerUser.username}) started following you.`,
      sender: followerUser,
      relatedEntity: { type: 'user', id: followerUser.id },
    })
    .catch(() => {});

  return {
    followerId,
    followingId: target.id,
    followedAt: follow.createdAt,
  };
};

const unfollowUser = async (followerId, targetUserId) => {
  const target = await resolveUser(targetUserId);

  const existing = await prisma.follow.findUnique({
    where: {
      followerId_followingId: { followerId, followingId: target.id },
    },
  });

  if (!existing) {
    return { unfollowed: true };
  }

  await prisma.$transaction([
    prisma.follow.delete({
      where: {
        followerId_followingId: { followerId, followingId: target.id },
      },
    }),
    prisma.user.update({
      where: { id: followerId },
      data: { totalFollowing: { decrement: 1 } },
    }),
    prisma.user.update({
      where: { id: target.id },
      data: { totalFollowers: { decrement: 1 } },
    }),
  ]);

  return { unfollowed: true };
};

const getFollowers = async (targetUserId, { page = 1, limit = 20 } = {}) => {
  const user = await resolveUser(targetUserId);
  const take = Math.min(100, Math.max(1, Number(limit) || 20));
  const currentPage = Math.max(1, Number(page) || 1);

  const [follows, totalItems] = await Promise.all([
    prisma.follow.findMany({
      where: { followingId: user.id },
      include: { follower: true },
      orderBy: { createdAt: 'desc' },
      skip: (currentPage - 1) * take,
      take,
    }),
    prisma.follow.count({ where: { followingId: user.id } }),
  ]);

  return {
    followers: follows.map((f) => serializeUserPublic(f.follower)),
    pagination: buildPagination({ page: currentPage, limit: take, totalItems }),
  };
};

const getFollowing = async (targetUserId, { page = 1, limit = 20 } = {}) => {
  const user = await resolveUser(targetUserId);
  const take = Math.min(100, Math.max(1, Number(limit) || 20));
  const currentPage = Math.max(1, Number(page) || 1);

  const [follows, totalItems] = await Promise.all([
    prisma.follow.findMany({
      where: { followerId: user.id },
      include: { following: true },
      orderBy: { createdAt: 'desc' },
      skip: (currentPage - 1) * take,
      take,
    }),
    prisma.follow.count({ where: { followerId: user.id } }),
  ]);

  return {
    following: follows.map((f) => serializeUserPublic(f.following)),
    pagination: buildPagination({ page: currentPage, limit: take, totalItems }),
  };
};

const searchUsers = async ({ q = '', limit = 20, offset = 0, page = null } = {}) => {
  const take = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = page ? (Math.max(1, Number(page)) - 1) * take : Math.max(0, Number(offset) || 0);
  const query = String(q || '').trim();

  const where = {
    isDeleted: false,
    status: 'ACTIVE',
    ...(query
      ? {
          OR: [
            { username: { contains: query, mode: 'insensitive' } },
            { displayName: { contains: query, mode: 'insensitive' } },
            { bio: { contains: query, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [users, totalItems] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: [{ totalFollowers: 'desc' }, { createdAt: 'desc' }],
      skip,
      take,
    }),
    prisma.user.count({ where }),
  ]);

  return {
    users: users.map((u) => ({
      ...serializeUserPublic(u),
      followers: u.totalFollowers,
    })),
    pagination: {
      total: totalItems,
      totalItems,
      limit: take,
      offset: skip,
    },
  };
};

const getUserStreams = async (targetUserId, { page = 1, limit = 20 } = {}) => {
  const user = await resolveUser(targetUserId);
  const take = Math.min(100, Math.max(1, Number(limit) || 20));
  const currentPage = Math.max(1, Number(page) || 1);

  const [streams, totalItems] = await Promise.all([
    prisma.stream.findMany({
      where: { streamerId: user.id },
      include: { streamer: true },
      orderBy: { createdAt: 'desc' },
      skip: (currentPage - 1) * take,
      take,
    }),
    prisma.stream.count({ where: { streamerId: user.id } }),
  ]);

  return {
    streams: streams.map((s) => serializeStream(s, false)),
    pagination: buildPagination({ page: currentPage, limit: take, totalItems }),
  };
};

const deleteAccount = async (targetUserId, requester, { password } = {}) => {
  const user = await resolveUser(targetUserId);
  assertSelfOrAdmin(requester, user.id);

  if (requester.role !== 'admin' && password) {
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new ApiError('Invalid password', 401, 'AUTH_001');
    }
  }

  const now = new Date();
  const purgeDate = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        status: 'DELETED',
        isDeleted: true,
        deletedAt: now,
        deleteScheduledFor: purgeDate,
      },
    }),
    prisma.session.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: now },
    }),
  ]);

  return {
    userId: user.id,
    status: 'deleted',
    deletedAt: now.toISOString(),
    deleteScheduledFor: purgeDate.toISOString(),
  };
};

module.exports = {
  getUserProfile,
  updateUserProfile,
  updateAvatar,
  getUserSettings,
  updateUserSettings,
  getUserStatistics,
  followUser,
  unfollowUser,
  getFollowers,
  getFollowing,
  searchUsers,
  getUserStreams,
  deleteAccount,
};
