const bcrypt = require('bcryptjs');
const { prisma } = require('../config/prisma');
const { ApiError } = require('../middleware/errorHandler.middleware');
const {
  generateAccessToken,
  generateRefreshToken,
  generateTemp2FAToken,
  verifyRefreshToken,
  verifyAccessToken,
  getAccessExpirySeconds,
} = require('../utils/jwt');
const {
  randomToken,
  hashToken,
  generateBackupCodes,
  generateNumericCode,
} = require('../utils/ids');
const { serializeUserSelf } = require('../utils/serializers');
const { validateEmail, validatePassword, validateUsername } = require('../utils/validators');
const notificationService = require('./notification.service');
const analyticsService = require('./analytics.service');

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const BCRYPT_ROUNDS = parseInt(process.env.BCRYPT_ROUNDS, 10) || 12;

const createSessionAndTokens = async (user, { rememberMe = false, userAgent = null, ipAddress = null } = {}) => {
  const expiresAt = new Date(Date.now() + (rememberMe ? 30 : 7) * 24 * 60 * 60 * 1000);
  const placeholderHash = hashToken(randomToken(32));

  const session = await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash: placeholderHash,
      userAgent: userAgent ? String(userAgent).slice(0, 500) : null,
      ipAddress: ipAddress ? String(ipAddress).slice(0, 64) : null,
      rememberMe: Boolean(rememberMe),
      expiresAt,
    },
  });

  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user.id, session.id, rememberMe);

  await prisma.session.update({
    where: { id: session.id },
    data: { tokenHash: hashToken(refreshToken) },
  });

  return {
    accessToken,
    refreshToken,
    expiresIn: getAccessExpirySeconds(),
    sessionId: session.id,
  };
};

const register = async ({ email, username, displayName, password }, meta = {}) => {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanUsername = String(username || '').trim();
  const cleanDisplayName = String(displayName || cleanUsername).trim();

  if (!validateEmail(cleanEmail)) {
    throw new ApiError('Invalid email format', 400, 'VALIDATION_005');
  }
  if (!validateUsername(cleanUsername)) {
    throw new ApiError(
      'Username must be 3-20 characters and contain only letters, numbers, and underscores',
      400,
      'USER_003'
    );
  }
  const pwdCheck = validatePassword(password);
  if (!pwdCheck.isValid) {
    throw new ApiError(
      pwdCheck.errors[0],
      400,
      'VALIDATION_006',
      pwdCheck.errors.map((m) => ({ field: 'password', message: m }))
    );
  }

  const [existingEmail, existingUsername] = await Promise.all([
    prisma.user.findUnique({ where: { email: cleanEmail } }),
    prisma.user.findUnique({ where: { username: cleanUsername } }),
  ]);

  if (existingEmail) {
    throw new ApiError('Email already registered', 409, 'AUTH_002');
  }
  if (existingUsername) {
    throw new ApiError('Username already taken', 409, 'USER_002');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const verificationToken = randomToken(32);
  const verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const requireEmailVerification = process.env.REQUIRE_EMAIL_VERIFICATION === 'true';

  const user = await prisma.user.create({
    data: {
      email: cleanEmail,
      username: cleanUsername,
      displayName: cleanDisplayName.slice(0, 50),
      passwordHash,
      emailVerified: !requireEmailVerification,
      emailVerificationToken: hashToken(verificationToken),
      emailVerificationExpires: verificationExpires,
      lastLogin: new Date(),
      lastActive: new Date(),
    },
  });

  const tokens = await createSessionAndTokens(user, meta);

  notificationService
    .createNotification({
      recipientId: user.id,
      type: 'WELCOME',
      title: 'Welcome to Desk by KapardinLabs!',
      message: 'Your account has been created. Open your interactive board, start a call, or go live anytime.',
      priority: 'NORMAL',
    })
    .catch(() => {});

  analyticsService.trackEvent({
    eventType: 'USER_REGISTERED',
    userId: user.id,
    metadata: { tier: user.tier },
  });

  const serialized = serializeUserSelf(user);
  return {
    user: serialized,
    userId: serialized.id,
    email: serialized.email,
    username: serialized.username,
    displayName: serialized.displayName,
    tier: serialized.tier,
    createdAt: serialized.createdAt,
    ...tokens,
    ...(process.env.NODE_ENV !== 'production' ? { verificationToken } : {}),
  };
};

const login = async ({ email, password, rememberMe = false }, meta = {}) => {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !password) {
    throw new ApiError('Email and password are required', 400, 'VALIDATION_001');
  }

  const user = await prisma.user.findUnique({ where: { email: cleanEmail } });
  if (!user || user.isDeleted || user.status === 'DELETED') {
    throw new ApiError('Invalid email or password', 401, 'AUTH_001');
  }

  if (user.status === 'SUSPENDED') {
    throw new ApiError('Your account has been suspended', 403, 'AUTH_004');
  }

  if (user.lockUntil && user.lockUntil > new Date()) {
    const minutesLeft = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
    throw new ApiError(
      `Account temporarily locked due to too many failed attempts. Try again in ${minutesLeft} minute(s).`,
      423,
      'AUTH_004'
    );
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    const attempts = (user.failedLoginAttempts || 0) + 1;
    const lockUntil = attempts >= MAX_FAILED_ATTEMPTS ? new Date(Date.now() + LOCK_DURATION_MS) : null;

    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: lockUntil ? 0 : attempts,
        lockUntil,
      },
    });

    throw new ApiError('Invalid email or password', 401, 'AUTH_001');
  }

  if (process.env.REQUIRE_EMAIL_VERIFICATION === 'true' && !user.emailVerified) {
    throw new ApiError('Email not verified. Please verify your email before logging in.', 403, 'AUTH_003');
  }

  // If 2FA is enabled, generate challenge code and return temporary 2FA token
  if (user.twoFactorEnabled) {
    const code = generateNumericCode(6);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockUntil: null,
        twoFactorCode: hashToken(code),
        twoFactorCodeExpires: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    const tempToken = generateTemp2FAToken(user.id);
    return {
      requires2FA: true,
      method: (user.twoFactorMethod || 'EMAIL').toLowerCase(),
      tempToken,
      ...(process.env.NODE_ENV !== 'production' ? { dev2FACode: code } : {}),
    };
  }

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: {
      failedLoginAttempts: 0,
      lockUntil: null,
      lastLogin: new Date(),
      lastActive: new Date(),
    },
  });

  const tokens = await createSessionAndTokens(updatedUser, { ...meta, rememberMe });
  analyticsService.trackEvent({
    eventType: 'USER_LOGIN',
    userId: updatedUser.id,
  });

  const serialized = serializeUserSelf(updatedUser);
  return {
    user: serialized,
    userId: serialized.id,
    email: serialized.email,
    username: serialized.username,
    displayName: serialized.displayName,
    tier: serialized.tier,
    ...tokens,
  };
};

const getCurrentUser = async (userId) => {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.isDeleted) {
    throw new ApiError('User not found', 404, 'USER_001');
  }
  return serializeUserSelf(user);
};

const verifyEmail = async (token) => {
  if (!token) {
    throw new ApiError('Verification token is required', 400, 'VALIDATION_001');
  }

  const hashed = hashToken(token);
  const user = await prisma.user.findFirst({
    where: { emailVerificationToken: hashed },
  });

  if (!user) {
    throw new ApiError('Invalid verification token', 401, 'AUTH_006');
  }

  if (user.emailVerificationExpires && user.emailVerificationExpires < new Date()) {
    throw new ApiError('Verification token has expired', 401, 'AUTH_005');
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerified: true,
      emailVerificationToken: null,
      emailVerificationExpires: null,
    },
  });

  return {
    userId: updated.id,
    emailVerified: true,
  };
};

const resendVerificationEmail = async (email) => {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: cleanEmail } });

  if (!user || user.emailVerified) {
    return { sent: true };
  }

  const verificationToken = randomToken(32);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerificationToken: hashToken(verificationToken),
      emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  });

  return {
    sent: true,
    ...(process.env.NODE_ENV !== 'production' ? { verificationToken } : {}),
  };
};

const refreshAccessToken = async (refreshToken, meta = {}) => {
  if (!refreshToken) {
    throw new ApiError('Refresh token is required', 400, 'AUTH_006');
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new ApiError('Refresh token expired', 401, 'AUTH_005');
    }
    throw new ApiError('Invalid refresh token', 401, 'AUTH_006');
  }

  const hashed = hashToken(refreshToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashed },
    include: { user: true },
  });

  if (!session || session.revokedAt || session.expiresAt < new Date()) {
    throw new ApiError('Session expired or revoked', 401, 'AUTH_010');
  }

  if (!session.user || session.user.isDeleted || session.user.status !== 'ACTIVE') {
    throw new ApiError('User account unavailable', 401, 'AUTH_001');
  }

  // Rotate refresh token
  const newAccessToken = generateAccessToken(session.user);
  const newRefreshToken = generateRefreshToken(session.user.id, session.id, session.rememberMe);

  await prisma.session.update({
    where: { id: session.id },
    data: {
      tokenHash: hashToken(newRefreshToken),
      lastUsedAt: new Date(),
      ...(meta.ipAddress ? { ipAddress: String(meta.ipAddress).slice(0, 64) } : {}),
    },
  });

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
    expiresIn: getAccessExpirySeconds(),
  };
};

const logout = async (userId, refreshToken = null) => {
  if (refreshToken) {
    const hashed = hashToken(refreshToken);
    await prisma.session.updateMany({
      where: { userId, tokenHash: hashed, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  } else {
    await prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  return { loggedOut: true };
};

const forgotPassword = async (email) => {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: cleanEmail } });

  // Per spec: never reveal whether email exists
  if (!user || user.isDeleted) {
    return { sent: true };
  }

  const resetToken = randomToken(32);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordResetToken: hashToken(resetToken),
      passwordResetExpires: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
    },
  });

  return {
    sent: true,
    ...(process.env.NODE_ENV !== 'production' ? { resetToken } : {}),
  };
};

const resetPassword = async ({ token, newPassword }) => {
  if (!token || !newPassword) {
    throw new ApiError('Token and new password are required', 400, 'VALIDATION_001');
  }

  const pwdCheck = validatePassword(newPassword);
  if (!pwdCheck.isValid) {
    throw new ApiError(pwdCheck.errors[0], 400, 'VALIDATION_006');
  }

  const user = await prisma.user.findFirst({
    where: { passwordResetToken: hashToken(token) },
  });

  if (!user) {
    throw new ApiError('Invalid reset token', 401, 'AUTH_006');
  }

  if (user.passwordResetExpires && user.passwordResetExpires < new Date()) {
    throw new ApiError('Reset token has expired', 401, 'AUTH_005');
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        passwordResetToken: null,
        passwordResetExpires: null,
        passwordChangedAt: new Date(),
        failedLoginAttempts: 0,
        lockUntil: null,
      },
    }),
    prisma.session.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);

  return { reset: true };
};

const changePassword = async (userId, { currentPassword, newPassword }) => {
  if (!currentPassword || !newPassword) {
    throw new ApiError('Current password and new password are required', 400, 'VALIDATION_001');
  }

  const pwdCheck = validatePassword(newPassword);
  if (!pwdCheck.isValid) {
    throw new ApiError(pwdCheck.errors[0], 400, 'VALIDATION_006');
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new ApiError('User not found', 404, 'USER_001');
  }

  const matches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!matches) {
    throw new ApiError('Current password is incorrect', 401, 'AUTH_001');
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash,
      passwordChangedAt: new Date(),
    },
  });

  return { changed: true };
};

const enable2FA = async (userId, method = 'email') => {
  const normalizedMethod = String(method || 'email').toUpperCase();
  if (!['EMAIL', 'SMS', 'TOTP'].includes(normalizedMethod)) {
    throw new ApiError('Invalid 2FA method. Choose email, sms, or totp', 400, 'VALIDATION_010');
  }

  const backupCodes = generateBackupCodes(5);
  const secret = randomToken(20);

  await prisma.user.update({
    where: { id: userId },
    data: {
      twoFactorEnabled: true,
      twoFactorMethod: normalizedMethod,
      twoFactorSecret: secret,
      twoFactorBackupCodes: backupCodes.map(hashToken),
    },
  });

  return {
    '2faEnabled': true,
    twoFactorEnabled: true,
    method: normalizedMethod.toLowerCase(),
    backupCodes,
    ...(normalizedMethod === 'TOTP' ? { secret } : {}),
  };
};

const verify2FA = async ({ code, tempToken, userId }, meta = {}) => {
  let targetUserId = userId;
  if (!targetUserId && tempToken) {
    try {
      const decoded = verifyAccessToken(tempToken);
      if (decoded.type !== '2fa_pending') {
        throw new ApiError('Invalid 2FA token', 401, 'AUTH_006');
      }
      targetUserId = decoded.userId;
    } catch {
      throw new ApiError('Invalid or expired 2FA token', 401, 'AUTH_005');
    }
  }

  if (!targetUserId || !code) {
    throw new ApiError('2FA code is required', 400, 'VALIDATION_001');
  }

  const user = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!user) {
    throw new ApiError('User not found', 404, 'USER_001');
  }

  const hashedCode = hashToken(String(code).trim());
  const codeValid =
    user.twoFactorCode &&
    user.twoFactorCode === hashedCode &&
    user.twoFactorCodeExpires &&
    user.twoFactorCodeExpires > new Date();

  const backupIndex = (user.twoFactorBackupCodes || []).indexOf(hashedCode);
  const backupValid = backupIndex !== -1;

  if (!codeValid && !backupValid) {
    throw new ApiError('Invalid or expired 2FA code', 401, 'AUTH_008');
  }

  const updatedBackupCodes = backupValid
    ? user.twoFactorBackupCodes.filter((_, idx) => idx !== backupIndex)
    : user.twoFactorBackupCodes;

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: {
      twoFactorCode: null,
      twoFactorCodeExpires: null,
      twoFactorBackupCodes: updatedBackupCodes,
      lastLogin: new Date(),
      lastActive: new Date(),
    },
  });

  const tokens = await createSessionAndTokens(updatedUser, meta);
  return {
    user: serializeUserSelf(updatedUser),
    ...tokens,
  };
};

const disable2FA = async (userId, password) => {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new ApiError('User not found', 404, 'USER_001');
  }

  if (password) {
    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      throw new ApiError('Invalid password', 401, 'AUTH_001');
    }
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      twoFactorEnabled: false,
      twoFactorMethod: null,
      twoFactorSecret: null,
      twoFactorBackupCodes: [],
      twoFactorCode: null,
      twoFactorCodeExpires: null,
    },
  });

  return { twoFactorEnabled: false };
};

const getSessions = async (userId) => {
  const sessions = await prisma.session.findMany({
    where: {
      userId,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { lastUsedAt: 'desc' },
    select: {
      id: true,
      userAgent: true,
      ipAddress: true,
      rememberMe: true,
      createdAt: true,
      lastUsedAt: true,
      expiresAt: true,
    },
  });
  return sessions;
};

const revokeSession = async (userId, sessionId) => {
  const result = await prisma.session.updateMany({
    where: { id: sessionId, userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (result.count === 0) {
    throw new ApiError('Session not found', 404, 'NOT_FOUND');
  }
  return { revoked: true };
};

module.exports = {
  register,
  login,
  getCurrentUser,
  verifyEmail,
  resendVerificationEmail,
  refreshAccessToken,
  logout,
  forgotPassword,
  resetPassword,
  changePassword,
  enable2FA,
  verify2FA,
  disable2FA,
  getSessions,
  revokeSession,
};
