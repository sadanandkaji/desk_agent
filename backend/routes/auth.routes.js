const express = require('express');
const { body } = require('express-validator');
const router = express.Router();

const authService = require('../services/auth.service');
const { verifyToken } = require('../middleware/auth.middleware');
const { asyncHandler } = require('../middleware/errorHandler.middleware');
const { authRateLimiter } = require('../middleware/rateLimiter.middleware');
const { handleValidationErrors } = require('../utils/validators');
const { sendSuccess } = require('../utils/response');

const getRequestMeta = (req) => ({
  userAgent: req.get('user-agent'),
  ipAddress: req.ip,
});

// POST /api/auth/register
router.post(
  '/register',
  authRateLimiter,
  [
    body('email').isEmail().withMessage('Valid email is required'),
    body('username')
      .trim()
      .isLength({ min: 3, max: 20 })
      .withMessage('Username must be 3-20 characters')
      .matches(/^[a-zA-Z0-9_]+$/)
      .withMessage('Username can only contain letters, numbers, and underscores'),
    body('password').isString().isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  ],
  handleValidationErrors,
  asyncHandler(async (req, res) => {
    const data = await authService.register(req.body, getRequestMeta(req));
    return sendSuccess(
      res,
      data,
      'User registered successfully. Please verify your email.',
      201
    );
  })
);

// POST /api/auth/login
router.post(
  '/login',
  authRateLimiter,
  [
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  handleValidationErrors,
  asyncHandler(async (req, res) => {
    const data = await authService.login(req.body, getRequestMeta(req));
    if (data.requires2FA) {
      return sendSuccess(res, data, 'Two-factor authentication required', 200);
    }
    return sendSuccess(res, data, 'Login successful', 200);
  })
);

// GET /api/auth/me
router.get(
  '/me',
  verifyToken,
  asyncHandler(async (req, res) => {
    const user = await authService.getCurrentUser(req.user.id);
    return sendSuccess(res, user, 'Current user retrieved');
  })
);

// POST /api/auth/verify-email
router.post(
  '/verify-email',
  asyncHandler(async (req, res) => {
    const data = await authService.verifyEmail(req.body.token);
    return sendSuccess(res, data, 'Email verified successfully');
  })
);

// POST /api/auth/resend-verification-email
router.post(
  '/resend-verification-email',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const data = await authService.resendVerificationEmail(req.body.email);
    return sendSuccess(res, data, 'Verification email sent if account exists');
  })
);

// POST /api/auth/refresh-token
router.post(
  '/refresh-token',
  asyncHandler(async (req, res) => {
    const data = await authService.refreshAccessToken(req.body.refreshToken, getRequestMeta(req));
    return sendSuccess(res, data, 'Token refreshed');
  })
);

// POST /api/auth/logout
router.post(
  '/logout',
  verifyToken,
  asyncHandler(async (req, res) => {
    await authService.logout(req.user.id, req.body?.refreshToken);
    return sendSuccess(res, null, 'Logged out successfully');
  })
);

// POST /api/auth/forgot-password (+ alias /password-reset-request)
const forgotHandler = asyncHandler(async (req, res) => {
  const data = await authService.forgotPassword(req.body.email);
  return sendSuccess(res, data, 'Password reset email sent. Check your inbox.');
});
router.post('/forgot-password', authRateLimiter, forgotHandler);
router.post('/password-reset-request', authRateLimiter, forgotHandler);

// POST /api/auth/reset-password (+ alias /password-reset)
const resetHandler = asyncHandler(async (req, res) => {
  await authService.resetPassword(req.body);
  return sendSuccess(res, null, 'Password reset successfully. Please login.');
});
router.post('/reset-password', authRateLimiter, resetHandler);
router.post('/password-reset', authRateLimiter, resetHandler);

// POST /api/auth/change-password
router.post(
  '/change-password',
  verifyToken,
  asyncHandler(async (req, res) => {
    await authService.changePassword(req.user.id, req.body);
    return sendSuccess(res, null, 'Password changed successfully');
  })
);

// POST /api/auth/2fa/enable
router.post(
  '/2fa/enable',
  verifyToken,
  asyncHandler(async (req, res) => {
    const data = await authService.enable2FA(req.user.id, req.body.method);
    return sendSuccess(res, data, '2FA enabled. Save your backup codes.');
  })
);

// POST /api/auth/2fa/verify
router.post(
  '/2fa/verify',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const data = await authService.verify2FA(
      {
        code: req.body.code,
        tempToken: req.body.tempToken,
        userId: req.user?.id,
      },
      getRequestMeta(req)
    );
    return sendSuccess(res, data, '2FA verified');
  })
);

// POST /api/auth/2fa/disable
router.post(
  '/2fa/disable',
  verifyToken,
  asyncHandler(async (req, res) => {
    const data = await authService.disable2FA(req.user.id, req.body?.password);
    return sendSuccess(res, data, '2FA disabled');
  })
);

// GET /api/auth/sessions
router.get(
  '/sessions',
  verifyToken,
  asyncHandler(async (req, res) => {
    const sessions = await authService.getSessions(req.user.id);
    return sendSuccess(res, sessions, 'Active sessions retrieved');
  })
);

// DELETE /api/auth/sessions/:sessionId
router.delete(
  '/sessions/:sessionId',
  verifyToken,
  asyncHandler(async (req, res) => {
    await authService.revokeSession(req.user.id, req.params.sessionId);
    return sendSuccess(res, null, 'Session revoked');
  })
);

module.exports = router;
