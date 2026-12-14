const jwt = require('jsonwebtoken');

const getAccessSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret && process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set in production');
  }
  return secret || 'dev_videostream_jwt_secret_change_in_production_32chars';
};

const getRefreshSecret = () => {
  const secret = process.env.JWT_REFRESH_SECRET;
  if (!secret && process.env.NODE_ENV === 'production') {
    throw new Error('JWT_REFRESH_SECRET must be set in production');
  }
  return secret || 'dev_videostream_refresh_secret_change_in_production_32chars';
};

const ACCESS_EXPIRY = process.env.JWT_EXPIRY || '1h';
const REFRESH_EXPIRY = process.env.JWT_REFRESH_EXPIRY || '30d';

const parseExpirySeconds = (exp) => {
  if (typeof exp === 'number') return exp;
  const match = /^(\d+)([smhd])$/.exec(String(exp).trim());
  if (!match) return 3600;
  const val = parseInt(match[1], 10);
  const unit = match[2];
  const multipliers = { s: 1, m: 60, h: 3600, d: 86400 };
  return val * multipliers[unit];
};

const generateAccessToken = (user) => {
  const userId = user.id || user.userId;
  return jwt.sign(
    {
      userId,
      email: user.email,
      username: user.username,
      tier: (user.tier || 'FREE').toLowerCase(),
      role: (user.role || 'USER').toLowerCase(),
    },
    getAccessSecret(),
    {
      expiresIn: ACCESS_EXPIRY,
      algorithm: 'HS256',
    }
  );
};

const generateRefreshToken = (userId, sessionId, rememberMe = false) => {
  return jwt.sign(
    {
      userId,
      sessionId,
      type: 'refresh',
    },
    getRefreshSecret(),
    {
      expiresIn: rememberMe ? '30d' : REFRESH_EXPIRY,
      algorithm: 'HS256',
    }
  );
};

const generateTemp2FAToken = (userId) => {
  return jwt.sign(
    {
      userId,
      type: '2fa_pending',
    },
    getAccessSecret(),
    {
      expiresIn: '10m',
      algorithm: 'HS256',
    }
  );
};

const verifyAccessToken = (token) => jwt.verify(token, getAccessSecret());

const verifyRefreshToken = (token) => jwt.verify(token, getRefreshSecret());

const getAccessExpirySeconds = () => parseExpirySeconds(ACCESS_EXPIRY);

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  generateTemp2FAToken,
  verifyAccessToken,
  verifyRefreshToken,
  getAccessExpirySeconds,
  parseExpirySeconds,
};
