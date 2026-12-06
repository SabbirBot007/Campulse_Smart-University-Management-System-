const db = require('../config/db');
const { asyncHandler } = require('../middleware/error.middleware');
const { sanitizeUser } = require('./auth.controller');

/**
 * GET /api/users/profile
 * Retrieves logged-in user's academic profile and enrolled (or taught) courses.
 */
const getProfile = asyncHandler(async (req, res) => {
  const user = req.user;
  let coursesResult;

  if (user.role === 'instructor') {
    coursesResult = await db.query(
      `SELECT c.id, c.course_code AS "courseCode", c.course_title AS "courseTitle",
              c.semester, c.section, c.department,
              COUNT(e.id)::int AS "enrolledCount"
       FROM courses c
       LEFT JOIN enrollments e ON e.course_id = c.id
       WHERE c.instructor_id = $1
       GROUP BY c.id
       ORDER BY c.course_code ASC`,
      [user.id]
    );
  } else if (user.role === 'student') {
    coursesResult = await db.query(
      `SELECT c.id, c.course_code AS "courseCode", c.course_title AS "courseTitle",
              c.semester, c.section, c.department,
              u.full_name AS "instructorName", e.enrolled_at AS "enrolledAt"
       FROM enrollments e
       JOIN courses c ON c.id = e.course_id
       JOIN users u ON u.id = c.instructor_id
       WHERE e.student_id = $1
       ORDER BY c.course_code ASC`,
      [user.id]
    );
  } else {
    coursesResult = await db.query(
      `SELECT c.id, c.course_code AS "courseCode", c.course_title AS "courseTitle",
              c.semester, c.section, c.department, u.full_name AS "instructorName"
       FROM courses c
       JOIN users u ON u.id = c.instructor_id
       ORDER BY c.course_code ASC
       LIMIT 25`
    );
  }

  res.status(200).json({
    success: true,
    user: sanitizeUser(user),
    courses: coursesResult.rows,
  });
});

/**
 * PUT /api/users/profile
 * Updates personal academic details (university ID, department, section, semester, resume baseline).
 */
const updateProfile = asyncHandler(async (req, res) => {
  const {
    fullName,
    universityId,
    department,
    section,
    semester,
    avatarUrl,
    profileMetadata,
  } = req.body;

  const result = await db.query(
    `UPDATE users
     SET full_name = COALESCE($1, full_name),
         university_id = COALESCE($2, university_id),
         department = COALESCE($3, department),
         section = COALESCE($4, section),
         semester = COALESCE($5, semester),
         avatar_url = COALESCE($6, avatar_url),
         profile_metadata = COALESCE($7, profile_metadata)
     WHERE id = $8
     RETURNING id, google_id, university_id, full_name, email, avatar_url, role,
               department, section, semester, profile_metadata, created_at`,
    [
      fullName ?? null,
      universityId ?? null,
      department ?? null,
      section ?? null,
      semester ?? null,
      avatarUrl ?? null,
      profileMetadata ? JSON.stringify(profileMetadata) : null,
      req.user.id,
    ]
  );

  res.status(200).json({
    success: true,
    message: 'Profile updated',
    user: sanitizeUser(result.rows[0]),
  });
});

module.exports = {
  getProfile,
  updateProfile,
};
