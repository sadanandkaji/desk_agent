const jwt = require('jsonwebtoken');

/**
 * Verify JWT Token Middleware
 */
const verifyToken = (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'No token provided',
        code: 'AUTH_001'
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expired',
        code: 'AUTH_005'
      });
    }

    return res.status(401).json({
      success: false,
      message: 'Invalid token',
      code: 'AUTH_006'
    });
  }
};

/**
 * Optional Token Verification
 */
const optionalAuth = (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    
    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      req.user = decoded;
    }

    next();
  } catch (error) {
    next();
  }
};

/**
 * Check User Role
 */
const checkRole = (allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized',
        code: 'AUTH_002'
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Insufficient permissions',
        code: 'AUTH_003'
      });
    }

    next();
  };
};

/**
 * Check Subscription Tier
 */
const checkTier = (requiredTier) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized',
        code: 'AUTH_002'
      });
    }

    const tierHierarchy = {
      free: 0,
      premium: 1,
      streamer: 2,
      enterprise: 3
    };

    if ((tierHierarchy[req.user.tier] || 0) < tierHierarchy[requiredTier]) {
      return res.status(403).json({
        success: false,
        message: 'Subscription tier not supported for this feature',
        code: 'AUTH_009'
      });
    }

    next();
  };
};

module.exports = {
  verifyToken,
  optionalAuth,
  checkRole,
  checkTier
};
