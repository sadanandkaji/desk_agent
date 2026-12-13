const jwt = require('jsonwebtoken');

/**
 * Generate Access Token
 */
const generateAccessToken = (userId, email, tier, role = 'user') => {
  return jwt.sign(
    {
      userId,
      email,
      tier,
      role
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRY || '1h',
      algorithm: 'HS256'
    }
  );
};

/**
 * Generate Refresh Token
 */
const generateRefreshToken = (userId) => {
  return jwt.sign(
    {
      userId,
      type: 'refresh'
    },
    process.env.JWT_REFRESH_SECRET,
    {
      expiresIn: process.env.JWT_REFRESH_EXPIRY || '30d',
      algorithm: 'HS256'
    }
  );
};

/**
 * Generate Token Pair
 */
const generateTokenPair = (userId, email, tier, role = 'user') => {
  return {
    accessToken: generateAccessToken(userId, email, tier, role),
    refreshToken: generateRefreshToken(userId)
  };
};

/**
 * Verify Access Token
 */
const verifyAccessToken = (token) => {
  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    throw new Error(`Invalid access token: ${error.message}`);
  }
};

/**
 * Verify Refresh Token
 */
const verifyRefreshToken = (token) => {
  try {
    return jwt.verify(token, process.env.JWT_REFRESH_SECRET);
  } catch (error) {
    throw new Error(`Invalid refresh token: ${error.message}`);
  }
};

/**
 * Decode Token (Without Verification)
 */
const decodeToken = (token) => {
  return jwt.decode(token);
};

/**
 * Generate Email Verification Token
 */
const generateEmailVerificationToken = (email) => {
  return jwt.sign(
    {
      email,
      type: 'email-verification'
    },
    process.env.JWT_SECRET,
    {
      expiresIn: '24h'
    }
  );
};

/**
 * Generate Password Reset Token
 */
const generatePasswordResetToken = (userId, email) => {
  return jwt.sign(
    {
      userId,
      email,
      type: 'password-reset'
    },
    process.env.JWT_SECRET,
    {
      expiresIn: '1h'
    }
  );
};

/**
 * Generate 2FA Token
 */
const generate2FAToken = (userId) => {
  return jwt.sign(
    {
      userId,
      type: '2fa'
    },
    process.env.JWT_SECRET,
    {
      expiresIn: '10m'
    }
  );
};

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  generateTokenPair,
  verifyAccessToken,
  verifyRefreshToken,
  decodeToken,
  generateEmailVerificationToken,
  generatePasswordResetToken,
  generate2FAToken
};
