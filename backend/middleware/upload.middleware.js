const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { randomToken } = require('../utils/ids');
const { ApiError } = require('./errorHandler.middleware');

const baseUploadDir = path.resolve(process.env.UPLOAD_DIR || './uploads');

const ensureDir = (dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
};

const createStorage = (subdir) =>
  multer.diskStorage({
    destination: (req, file, cb) => {
      const target = path.join(baseUploadDir, subdir);
      ensureDir(target);
      cb(null, target);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      cb(null, `${Date.now()}-${randomToken(8)}${ext}`);
    },
  });

const avatarUpload = multer({
  storage: createStorage('avatars'),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB per spec
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (allowed.includes(file.mimetype)) {
      return cb(null, true);
    }
    return cb(new ApiError('Invalid file type. Allowed: JPG, PNG, WebP', 400, 'MSG_006'));
  },
});

const allowedExts = (process.env.ALLOWED_FILE_TYPES || 'jpg,jpeg,png,webp,gif,pdf,doc,docx,xls,xlsx,zip,txt,mp4,mp3,webm')
  .split(',')
  .map((e) => e.trim().toLowerCase());

const messageFileUpload = multer({
  storage: createStorage('messages'),
  limits: { fileSize: Number(process.env.MAX_FILE_SIZE) || 50 * 1024 * 1024 }, // 50MB
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').replace('.', '').toLowerCase();
    if (allowedExts.includes(ext)) {
      return cb(null, true);
    }
    return cb(new ApiError(`Unsupported file type ".${ext}"`, 415, 'MSG_006'));
  },
});

module.exports = {
  avatarUpload,
  messageFileUpload,
  baseUploadDir,
};
