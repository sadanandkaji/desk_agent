const express = require('express');
const router = express.Router();

const userService = require('../services/user.service');
const { verifyToken, optionalAuth } = require('../middleware/auth.middleware');
const { asyncHandler } = require('../middleware/errorHandler.middleware');
const { avatarUpload } = require('../middleware/upload.middleware');
const { sendSuccess, sendPaginated } = require('../utils/response');

// GET /api/users/search  (MUST be before /:userId)
router.get(
  '/search',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const { q, limit, offset, page } = req.query;
    const { users, pagination } = await userService.searchUsers({ q, limit, offset, page });
    return sendPaginated(res, users, pagination, 'Search results');
  })
);

// GET /api/users/:userId
router.get(
  '/:userId',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const user = await userService.getUserProfile(req.params.userId, req.user?.id || null);
    return sendSuccess(res, user, 'User profile retrieved');
  })
);

// PUT /api/users/:userId
router.put(
  '/:userId',
  verifyToken,
  asyncHandler(async (req, res) => {
    const updated = await userService.updateUserProfile(req.params.userId, req.user, req.body);
    return sendSuccess(res, updated, 'Profile updated successfully');
  })
);

// PUT & POST /api/users/:userId/avatar (accepts field name "file" or "avatar")
const avatarUploadMiddleware = (req, res, next) => {
  avatarUpload.fields([
    { name: 'file', maxCount: 1 },
    { name: 'avatar', maxCount: 1 },
  ])(req, res, (err) => {
    if (err) return next(err);
    req.file = req.files?.file?.[0] || req.files?.avatar?.[0] || null;
    return next();
  });
};

const handleAvatarUpload = asyncHandler(async (req, res) => {
  const data = await userService.updateAvatar(req.params.userId, req.user, req.file);
  return sendSuccess(res, data, 'Avatar updated successfully');
});

router.put('/:userId/avatar', verifyToken, avatarUploadMiddleware, handleAvatarUpload);
router.post('/:userId/avatar', verifyToken, avatarUploadMiddleware, handleAvatarUpload);

// GET /api/users/:userId/settings
router.get(
  '/:userId/settings',
  verifyToken,
  asyncHandler(async (req, res) => {
    const data = await userService.getUserSettings(req.params.userId, req.user);
    return sendSuccess(res, data, 'Settings retrieved');
  })
);

// PUT /api/users/:userId/settings
router.put(
  '/:userId/settings',
  verifyToken,
  asyncHandler(async (req, res) => {
    const data = await userService.updateUserSettings(req.params.userId, req.user, req.body);
    return sendSuccess(res, data, 'Settings updated successfully');
  })
);

// GET /api/users/:userId/statistics (+ aliases /stats, /call-stats)
const statsHandler = asyncHandler(async (req, res) => {
  const data = await userService.getUserStatistics(req.params.userId, req.query.timeRange);
  return sendSuccess(res, data, 'Statistics retrieved');
});
router.get('/:userId/statistics', verifyToken, statsHandler);
router.get('/:userId/stats', verifyToken, statsHandler);
router.get('/:userId/call-stats', verifyToken, statsHandler);

// GET /api/users/:userId/streams
router.get(
  '/:userId/streams',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const { streams, pagination } = await userService.getUserStreams(req.params.userId, req.query);
    return sendPaginated(res, streams, pagination, 'User streams retrieved');
  })
);

// GET /api/users/:userId/followers
router.get(
  '/:userId/followers',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const { followers, pagination } = await userService.getFollowers(req.params.userId, req.query);
    return sendPaginated(res, followers, pagination, 'Followers retrieved');
  })
);

// GET /api/users/:userId/following
router.get(
  '/:userId/following',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const { following, pagination } = await userService.getFollowing(req.params.userId, req.query);
    return sendPaginated(res, following, pagination, 'Following list retrieved');
  })
);

// POST /api/users/:userId/follow
router.post(
  '/:userId/follow',
  verifyToken,
  asyncHandler(async (req, res) => {
    const data = await userService.followUser(req.user.id, req.params.userId);
    return sendSuccess(res, data, 'User followed successfully', 201);
  })
);

// DELETE /api/users/:userId/follow (+ alias POST /unfollow)
const unfollowHandler = asyncHandler(async (req, res) => {
  await userService.unfollowUser(req.user.id, req.params.userId);
  return sendSuccess(res, null, 'User unfollowed successfully');
});
router.delete('/:userId/follow', verifyToken, unfollowHandler);
router.post('/:userId/unfollow', verifyToken, unfollowHandler);

// DELETE /api/users/:userId
router.delete(
  '/:userId',
  verifyToken,
  asyncHandler(async (req, res) => {
    const data = await userService.deleteAccount(req.params.userId, req.user, req.body);
    return sendSuccess(res, data, 'Account deleted. Data will be purged in 30 days.');
  })
);

module.exports = router;
