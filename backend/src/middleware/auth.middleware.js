const db = require('../config/db');
const { verifyToken } = require('../utils/jwt');
const { AppError, asyncHandler } = require('./error.middleware');

/**
 * Verifies Bearer JWT token and ensures the user still exists and has not logged out
 * (validated via token_version stored in PostgreSQL).
 */
const authenticate = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError(
      'Authorization header with Bearer token is required',
      401,
      'MISSING_AUTH_TOKEN'
    );
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError('Authentication token cannot be empty', 401, 'EMPTY_AUTH_TOKEN');
  }

  const decoded = verifyToken(token);

  const result = await db.query(
    `SELECT id, google_id, university_id, full_name, email, avatar_url, role,
            department, section, semester, profile_metadata, token_version, created_at
     FROM users
     WHERE id = $1`,
    [decoded.sub]
  );

  if (result.rowCount === 0) {
    throw new AppError('Authenticated user account no longer exists', 401, 'USER_NOT_FOUND');
  }

  const user = result.rows[0];
  if (decoded.tokenVersion !== user.token_version) {
    throw new AppError(
      'Session has been invalidated. Please log in again.',
      401,
      'SESSION_REVOKED'
    );
  }

  req.user = user;
  next();
});

/**
 * Role-Based Access Control (RBAC) middleware.
 * Example: authorizeRoles('instructor', 'admin')
 */
function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          `Access denied. Role '${req.user.role}' is not permitted for this endpoint. Required: ${allowedRoles.join(', ')}`,
          403,
          'FORBIDDEN_ROLE'
        )
      );
    }

    return next();
  };
}

module.exports = {
  authenticate,
  authorizeRoles,
};
