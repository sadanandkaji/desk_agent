const { verifyAccessToken } = require('../utils/jwt');
const { prisma } = require('../config/prisma');

const TIER_HIERARCHY = {
  free: 0,
  premium: 1,
  streamer: 2,
  enterprise: 3,
};

const extractBearerToken = (req) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
};

const verifyToken = async (req, res, next) => {
  try {
    const token = extractBearerToken(req);

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'No authentication token provided',
        code: 'AUTH_006',
        statusCode: 401,
        timestamp: new Date().toISOString(),
      });
    }

    const decoded = verifyAccessToken(token);
    if (decoded.type === '2fa_pending' || decoded.type === 'refresh') {
      return res.status(401).json({
        success: false,
        message: 'Invalid access token type',
        code: 'AUTH_006',
        statusCode: 401,
        timestamp: new Date().toISOString(),
      });
    }

    // Verify user still exists and is active
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        username: true,
        displayName: true,
        tier: true,
        role: true,
        status: true,
        isDeleted: true,
        emailVerified: true,
      },
    });

    if (!user || user.isDeleted || user.status === 'DELETED') {
      return res.status(401).json({
        success: false,
        message: 'User account no longer exists',
        code: 'USER_004',
        statusCode: 401,
        timestamp: new Date().toISOString(),
      });
    }

    if (user.status === 'SUSPENDED') {
      return res.status(403).json({
        success: false,
        message: 'Account has been suspended',
        code: 'AUTH_004',
        statusCode: 403,
        timestamp: new Date().toISOString(),
      });
    }

    req.user = {
      id: user.id,
      userId: user.id,
      email: user.email,
      username: user.username,
      displayName: user.displayName,
      tier: user.tier.toLowerCase(),
      role: user.role.toLowerCase(),
      emailVerified: user.emailVerified,
    };

    // Update lastActive asynchronously (non-blocking)
    prisma.user
      .update({
        where: { id: user.id },
        data: { lastActive: new Date() },
      })
      .catch(() => {});

    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expired',
        code: 'AUTH_005',
        statusCode: 401,
        timestamp: new Date().toISOString(),
      });
    }

    if (error.name === 'PrismaClientInitializationError') {
      return next(error);
    }

    return res.status(401).json({
      success: false,
      message: 'Invalid token',
      code: 'AUTH_006',
      statusCode: 401,
      timestamp: new Date().toISOString(),
    });
  }
};

const optionalAuth = async (req, res, next) => {
  try {
    const token = extractBearerToken(req);
    if (token) {
      const decoded = verifyAccessToken(token);
      if (decoded.userId && !decoded.type) {
        req.user = {
          id: decoded.userId,
          userId: decoded.userId,
          email: decoded.email,
          username: decoded.username,
          tier: (decoded.tier || 'free').toLowerCase(),
          role: (decoded.role || 'user').toLowerCase(),
        };
      }
    }
  } catch {
    // ignore invalid optional token
  }
  return next();
};

const checkRole = (allowedRoles = []) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized',
      code: 'AUTH_001',
      statusCode: 401,
      timestamp: new Date().toISOString(),
    });
  }

  const normalized = allowedRoles.map((r) => r.toLowerCase());
  if (!normalized.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: 'Insufficient permissions',
      code: 'AUTH_009',
      statusCode: 403,
      timestamp: new Date().toISOString(),
    });
  }

  return next();
};

const checkTier = (requiredTier) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized',
      code: 'AUTH_001',
      statusCode: 401,
      timestamp: new Date().toISOString(),
    });
  }

  const userLevel = TIER_HIERARCHY[req.user.tier] ?? 0;
  const requiredLevel = TIER_HIERARCHY[requiredTier.toLowerCase()] ?? 0;

  if (userLevel < requiredLevel && req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: `Subscription tier "${requiredTier}" or higher is required for this feature`,
      code: 'AUTH_009',
      statusCode: 403,
      timestamp: new Date().toISOString(),
    });
  }

  return next();
};

module.exports = {
  verifyToken,
  optionalAuth,
  checkRole,
  checkTier,
  extractBearerToken,
};
