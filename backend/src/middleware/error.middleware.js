const { ZodError } = require('zod');
const multer = require('multer');
const env = require('../config/env');

class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function notFoundHandler(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'ROUTE_NOT_FOUND'));
}

function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || 500;
  let code = err.code || 'INTERNAL_SERVER_ERROR';
  let message = err.message || 'An unexpected server error occurred';
  let details = err.details || null;

  // Zod validation errors
  if (err instanceof ZodError) {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = 'Request validation failed';
    details = err.errors.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));
  }

  // Malformed JSON syntax errors
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Malformed JSON payload in request body';
  }

  // Multer file upload errors
  if (err instanceof multer.MulterError) {
    statusCode = 400;
    code = `UPLOAD_${err.code}`;
    message = err.code === 'LIMIT_FILE_SIZE'
      ? 'Uploaded file exceeds maximum allowed size (15 MB)'
      : err.message;
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    code = 'INVALID_TOKEN';
    message = 'Invalid authentication token';
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    code = 'TOKEN_EXPIRED';
    message = 'Authentication token has expired. Please log in again.';
  }

  // PostgreSQL error codes
  if (err.code && typeof err.code === 'string' && /^\d{2}[0-9A-Z]{3}$/.test(err.code)) {
    switch (err.code) {
      case '23505': // unique_violation
        statusCode = 409;
        code = 'DUPLICATE_RESOURCE';
        message = 'A record with the provided unique value already exists';
        details = err.detail ? { constraint: err.constraint, detail: err.detail } : null;
        break;
      case '23503': // foreign_key_violation
        statusCode = 400;
        code = 'INVALID_REFERENCE';
        message = 'Referenced resource does not exist or cannot be removed while in use';
        details = err.detail ? { constraint: err.constraint, detail: err.detail } : null;
        break;
      case '22P02': // invalid_text_representation (e.g. invalid UUID)
        statusCode = 400;
        code = 'INVALID_IDENTIFIER';
        message = 'Invalid identifier format (expected valid UUID or data type)';
        break;
      case '23514': // check_violation
        statusCode = 400;
        code = 'CONSTRAINT_VIOLATION';
        message = 'Input violates database integrity constraints';
        details = err.constraint ? { constraint: err.constraint } : null;
        break;
      case '23502': // not_null_violation
        statusCode = 400;
        code = 'MISSING_REQUIRED_FIELD';
        message = `Required database field '${err.column}' cannot be null`;
        break;
      case '08001':
      case '08006':
      case '57P01':
        statusCode = 503;
        code = 'DATABASE_UNAVAILABLE';
        message = 'Database connection is temporarily unavailable';
        break;
      default:
        statusCode = 500;
        code = 'DATABASE_ERROR';
        message = 'A database error occurred while processing the request';
    }
  }

  if (statusCode >= 500) {
    console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err);
  }

  const payload = {
    success: false,
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
    timestamp: new Date().toISOString(),
  };

  if (env.nodeEnv === 'development' && statusCode >= 500 && err.stack) {
    payload.error.stack = err.stack;
  }

  res.status(statusCode).json(payload);
}

module.exports = {
  AppError,
  asyncHandler,
  notFoundHandler,
  errorHandler,
};
