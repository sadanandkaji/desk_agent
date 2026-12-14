const logger = require('../utils/logger');

class ApiError extends Error {
  constructor(message, status = 500, code = 'INTERNAL_ERROR', errors = undefined) {
    super(message);
    this.status = status;
    this.statusCode = status;
    this.code = code;
    this.errors = errors;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || err.status || 500;
  let message = err.message || 'Internal Server Error';
  let code = err.code || 'SYS_001';
  let errors = err.errors;

  // Prisma known request errors
  if (err.code === 'P2002') {
    statusCode = 409;
    const fields = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : 'field';
    message = `A record with this ${fields} already exists`;
    code = 'DB_003';
  } else if (err.code === 'P2025') {
    statusCode = 404;
    message = 'Requested resource not found';
    code = 'NOT_FOUND';
  } else if (err.code === 'P2003') {
    statusCode = 400;
    message = 'Invalid reference to related resource';
    code = 'VALIDATION_ERROR';
  } else if (err.name === 'PrismaClientInitializationError') {
    statusCode = 503;
    message = 'Database connection unavailable';
    code = 'DB_001';
  } else if (err.name === 'PrismaClientValidationError') {
    statusCode = 400;
    message = 'Invalid query parameters';
    code = 'DB_004';
  }

  // JWT errors
  if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Token expired';
    code = 'AUTH_005';
  } else if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid token';
    code = 'AUTH_006';
  }

  // Multer upload errors
  if (err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      statusCode = 413;
      message = 'Uploaded file is too large';
      code = 'MSG_005';
    } else {
      statusCode = 400;
      message = err.message || 'File upload failed';
      code = 'VALIDATION_ERROR';
    }
  }

  // JSON syntax errors
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    message = 'Invalid JSON payload';
    code = 'VALIDATION_002';
  }

  if (statusCode >= 500) {
    logger.error(`${req.method} ${req.originalUrl} -> ${statusCode}`, err, {
      requestId: req.requestId,
      code,
    });
  } else {
    logger.warn(`${req.method} ${req.originalUrl} -> ${statusCode}: ${message}`, {
      requestId: req.requestId,
      code,
    });
  }

  const payload = {
    success: false,
    message,
    code,
    statusCode,
    timestamp: new Date().toISOString(),
    requestId: req.requestId,
  };

  if (errors && errors.length > 0) {
    payload.errors = errors;
  }

  if (process.env.NODE_ENV === 'development' && statusCode >= 500) {
    payload.stack = err.stack;
  }

  return res.status(statusCode).json(payload);
};

module.exports = {
  ApiError,
  asyncHandler,
  errorHandler,
};
