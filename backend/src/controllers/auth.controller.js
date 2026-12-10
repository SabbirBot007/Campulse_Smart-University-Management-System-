const bcrypt = require('bcrypt');
const { OAuth2Client } = require('google-auth-library');
const db = require('../config/db');
const env = require('../config/env');
const { signToken } = require('../utils/jwt');
const { AppError, asyncHandler } = require('../middleware/error.middleware');

const googleClient = env.googleClientId ? new OAuth2Client(env.googleClientId) : null;

function sanitizeUser(row) {
  return {
    id: row.id,
    googleId: row.google_id,
    universityId: row.university_id,
    fullName: row.full_name,
    email: row.email,
    avatarUrl: row.avatar_url,
    role: row.role,
    department: row.department,
    section: row.section,
    semester: row.semester,
    profileMetadata: row.profile_metadata || {},
    createdAt: row.created_at,
  };
}

/**
 * POST /api/auth/register
 * Registers a new Student or Instructor using bcrypt password hashing and issues a JWT.
 */
const register = asyncHandler(async (req, res) => {
  const {
    fullName,
    email,
    password,
    role = 'student',
    universityId = null,
    department = null,
    section = null,
    semester = null,
  } = req.body;

  const normalizedEmail = email.toLowerCase().trim();

  const existing = await db.query('SELECT id FROM users WHERE email = $1', [normalizedEmail]);
  if (existing.rowCount > 0) {
    throw new AppError('An account with this email already exists', 409, 'EMAIL_ALREADY_REGISTERED');
  }

  const passwordHash = await bcrypt.hash(password, env.bcryptSaltRounds);

  const inserted = await db.query(
    `INSERT INTO users (full_name, email, password_hash, role, university_id, department, section, semester)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, google_id, university_id, full_name, email, avatar_url, role,
               department, section, semester, profile_metadata, token_version, created_at`,
    [
      fullName.trim(),
      normalizedEmail,
      passwordHash,
      role,
      universityId ? universityId.trim() : null,
      department ? department.trim() : null,
      section ? section.trim() : null,
      semester ? semester.trim() : null,
    ]
  );

  const user = inserted.rows[0];
  const token = signToken(user);

  res.status(201).json({
    success: true,
    message: 'User registered successfully',
    token,
    sessionToken: token,
    user: sanitizeUser(user),
  });
});

/**
 * POST /api/auth/login
 * Authenticates via email + password (bcrypt) and issues a signed JWT.
 */
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = email.toLowerCase().trim();

  const result = await db.query(
    `SELECT id, google_id, university_id, full_name, email, password_hash, avatar_url, role,
            department, section, semester, profile_metadata, token_version, created_at
     FROM users
     WHERE email = $1`,
    [normalizedEmail]
  );

  if (result.rowCount === 0) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const user = result.rows[0];
  if (!user.password_hash) {
    throw new AppError(
      'This account uses Google OAuth sign-in. Please continue with Google.',
      401,
      'OAUTH_ACCOUNT_ONLY'
    );
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const token = signToken(user);

  res.status(200).json({
    success: true,
    message: 'Login successful',
    token,
    sessionToken: token,
    user: sanitizeUser(user),
  });
});

/**
 * POST /api/auth/google
 * Authenticates a user using a Google OAuth 2.0 ID token and creates/retrieves their profile.
 * When GOOGLE_CLIENT_ID is empty in development, accepts dev-mode payload for API testing.
 */
const googleAuth = asyncHandler(async (req, res) => {
  const { idToken, role = 'student', email: devEmail, fullName: devName } = req.body;

  let googleId;
  let email;
  let fullName;
  let avatarUrl = null;

  if (googleClient && env.googleClientId) {
    try {
      const ticket = await googleClient.verifyIdToken({
        idToken,
        audience: env.googleClientId,
      });
      const payload = ticket.getPayload();
      googleId = payload.sub;
      email = payload.email.toLowerCase();
      fullName = payload.name || email.split('@')[0];
      avatarUrl = payload.picture || null;
    } catch (_err) {
      throw new AppError('Invalid or expired Google OAuth ID token', 401, 'INVALID_GOOGLE_TOKEN');
    }
  } else if (env.nodeEnv !== 'production') {
    // Development fallback so Google OAuth endpoint can be verified without live GCP credentials
    if (!idToken || idToken.length < 6) {
      throw new AppError('A valid idToken string is required', 400, 'INVALID_GOOGLE_TOKEN');
    }
    googleId = `dev_google_${Buffer.from(idToken).toString('base64url').slice(0, 24)}`;
    email = (devEmail || `google.${googleId.slice(-8)}@nubtk.edu.bd`).toLowerCase().trim();
    fullName = (devName || 'Google OAuth Student').trim();
  } else {
    throw new AppError('Google OAuth is not configured on this server', 503, 'OAUTH_NOT_CONFIGURED');
  }

  // Look up by google_id or email
  const existing = await db.query(
    `SELECT id, google_id, university_id, full_name, email, avatar_url, role,
            department, section, semester, profile_metadata, token_version, created_at
     FROM users
     WHERE google_id = $1 OR email = $2`,
    [googleId, email]
  );

  let user;
  if (existing.rowCount > 0) {
    user = existing.rows[0];
    if (!user.google_id) {
      const updated = await db.query(
        `UPDATE users SET google_id = $1, avatar_url = COALESCE(avatar_url, $2)
         WHERE id = $3
         RETURNING id, google_id, university_id, full_name, email, avatar_url, role,
                   department, section, semester, profile_metadata, token_version, created_at`,
        [googleId, avatarUrl, user.id]
      );
      user = updated.rows[0];
    }
  } else {
    const inserted = await db.query(
      `INSERT INTO users (google_id, full_name, email, avatar_url, role)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, google_id, university_id, full_name, email, avatar_url, role,
                 department, section, semester, profile_metadata, token_version, created_at`,
      [googleId, fullName, email, avatarUrl, role]
    );
    user = inserted.rows[0];
  }

  const sessionToken = signToken(user);

  res.status(200).json({
    success: true,
    sessionToken,
    token: sessionToken,
    user: sanitizeUser(user),
  });
});

/**
 * POST /api/auth/logout
 * Invalidates active JWT sessions by incrementing token_version in PostgreSQL.
 */
const logout = asyncHandler(async (req, res) => {
  await db.query(
    'UPDATE users SET token_version = token_version + 1 WHERE id = $1',
    [req.user.id]
  );

  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
});

/**
 * GET /api/auth/me
 * Returns authenticated user identity and role permissions for frontend dashboard routing.
 */
const me = asyncHandler(async (req, res) => {
  const u = req.user;
  res.status(200).json({
    success: true,
    id: u.id,
    email: u.email,
    fullName: u.full_name,
    role: u.role,
    department: u.department,
    section: u.section,
    universityId: u.university_id,
    permissions: {
      canHostAttendance: ['instructor', 'admin'].includes(u.role),
      canCheckInAttendance: u.role === 'student',
      canUseCvBuilder: u.role === 'student',
      canManageSystem: u.role === 'admin',
    },
  });
});

/**
 * GET /api/auth/config
 * Returns public OAuth configuration (safe non-secret Client ID) for frontend Google Sign-In.
 */
const getAuthConfig = asyncHandler(async (_req, res) => {
  res.status(200).json({
    success: true,
    googleClientId: env.googleClientId || null,
    googleOAuthEnabled: Boolean(env.googleClientId),
  });
});

module.exports = {
  register,
  login,
  googleAuth,
  logout,
  me,
  getAuthConfig,
  sanitizeUser,
};
