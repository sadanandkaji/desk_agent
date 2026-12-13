/**
 * Email Validation
 */
const validateEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

/**
 * Password Validation
 * Requirements:
 * - Minimum 8 characters
 * - At least 1 uppercase letter
 * - At least 1 lowercase letter
 * - At least 1 number
 * - At least 1 special character
 */
const validatePassword = (password) => {
  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
  return passwordRegex.test(password);
};

/**
 * Username Validation
 * - 3-20 characters
 * - Alphanumeric and underscore only
 */
const validateUsername = (username) => {
  const usernameRegex = /^[a-zA-Z0-9_]{3,20}$/;
  return usernameRegex.test(username);
};

/**
 * URL Validation
 */
const validateURL = (url) => {
  try {
    new URL(url);
    return true;
  } catch (error) {
    return false;
  }
};

/**
 * Phone Number Validation (Basic)
 */
const validatePhoneNumber = (phoneNumber) => {
  const phoneRegex = /^[\+]?[(]?[0-9]{3}[)]?[-\s\.]?[0-9]{3}[-\s\.]?[0-9]{4,6}$/;
  return phoneRegex.test(phoneNumber);
};

/**
 * UUID Validation
 */
const validateUUID = (uuid) => {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return uuidRegex.test(uuid);
};

/**
 * Validate Object ID (MongoDB)
 */
const validateObjectId = (id) => {
  return /^[0-9a-fA-F]{24}$/.test(id);
};

/**
 * Sanitize Input String
 */
const sanitizeString = (str) => {
  if (typeof str !== 'string') return '';
  return str.trim().replace(/[<>\"']/g, '');
};

/**
 * Validate File Upload
 */
const validateFileUpload = (file, allowedTypes = [], maxSize = 52428800) => {
  if (!file) return { valid: false, message: 'No file provided' };

  if (file.size > maxSize) {
    return { valid: false, message: 'File size exceeds maximum limit' };
  }

  if (allowedTypes.length > 0) {
    const fileExtension = file.originalname.split('.').pop().toLowerCase();
    if (!allowedTypes.includes(fileExtension)) {
      return { valid: false, message: 'File type not allowed' };
    }
  }

  return { valid: true };
};

/**
 * Validate Date Range
 */
const validateDateRange = (startDate, endDate) => {
  const start = new Date(startDate);
  const end = new Date(endDate);

  if (isNaN(start) || isNaN(end)) {
    return { valid: false, message: 'Invalid date format' };
  }

  if (start > end) {
    return { valid: false, message: 'Start date must be before end date' };
  }

  return { valid: true };
};

/**
 * Validate Pagination
 */
const validatePagination = (page, limit) => {
  const pageNum = parseInt(page) || 1;
  const limitNum = parseInt(limit) || 20;

  if (pageNum < 1) return { valid: false, message: 'Page must be >= 1' };
  if (limitNum < 1 || limitNum > 100) return { valid: false, message: 'Limit must be 1-100' };

  return { valid: true, page: pageNum, limit: limitNum };
};

module.exports = {
  validateEmail,
  validatePassword,
  validateUsername,
  validateURL,
  validatePhoneNumber,
  validateUUID,
  validateObjectId,
  sanitizeString,
  validateFileUpload,
  validateDateRange,
  validatePagination
};
