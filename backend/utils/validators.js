const { validationResult } = require('express-validator');

const validateEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());

const validatePassword = (password) => {
  const pwd = String(password || '');
  const errors = [];
  if (pwd.length < 8) errors.push('Password must be at least 8 characters long');
  if (!/[A-Z]/.test(pwd)) errors.push('Password must contain at least one uppercase letter');
  if (!/[a-z]/.test(pwd)) errors.push('Password must contain at least one lowercase letter');
  if (!/[0-9]/.test(pwd)) errors.push('Password must contain at least one number');
  if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(pwd)) {
    errors.push('Password must contain at least one special character');
  }
  return { isValid: errors.length === 0, errors };
};

const validateUsername = (username) => /^[a-zA-Z0-9_]{3,20}$/.test(String(username || '').trim());

const sanitizeString = (value, maxLength = 500) => {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .trim()
    .slice(0, maxLength);
};

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (errors.isEmpty()) {
    return next();
  }

  return res.status(400).json({
    success: false,
    message: 'Validation failed',
    code: 'VALIDATION_ERROR',
    statusCode: 400,
    timestamp: new Date().toISOString(),
    requestId: req.requestId,
    errors: errors.array().map((e) => ({
      field: e.path || e.param,
      message: e.msg,
    })),
  });
};

module.exports = {
  validateEmail,
  validatePassword,
  validateUsername,
  sanitizeString,
  handleValidationErrors,
};
