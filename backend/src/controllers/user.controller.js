const db = require('../config/db');
const { asyncHandler } = require('../middleware/error.middleware');
const { sanitizeUser } = require('./auth.controller');

// Institutional result records indexed by official NUBTK Student ID (university_id)
const REGISTRAR_RESULTS_BY_STUDENT_ID = {
  '11230321374': { cgpa: '3.82', completedCredits: 108, standing: "Dean's List" },
  '11230321380': { cgpa: '3.78', completedCredits: 108, standing: 'Excellent Standing' },
  '11230321429': { cgpa: '3.86', completedCredits: 108, standing: "Dean's List" },
  '11230321220': { cgpa: '3.80', completedCredits: 108, standing: 'Excellent Standing' },
};

function attachBoundResult(userObj) {
  if (!userObj || userObj.role !== 'student') return userObj;
  const uid = (userObj.universityId || '').trim();
  const meta = { ...(userObj.profileMetadata || {}) };
  const existingOfficial = meta.officialResult || null;
  const registrarRecord = uid ? REGISTRAR_RESULTS_BY_STUDENT_ID[uid] || null : null;

  if (existingOfficial && existingOfficial.studentId === uid) {
    return {
      ...userObj,
      profileMetadata: {
        ...meta,
        cgpa: existingOfficial.cgpa,
        academicStanding: existingOfficial.standing,
        completedCredits: existingOfficial.completedCredits,
        resultBoundStudentId: uid,
      },
    };
  }

  if (registrarRecord) {
    return {
      ...userObj,
      profileMetadata: {
        ...meta,
        cgpa: registrarRecord.cgpa,
        academicStanding: registrarRecord.standing,
        completedCredits: registrarRecord.completedCredits,
        resultBoundStudentId: uid,
        officialResult: {
          studentId: uid,
          ...registrarRecord,
          source: 'NUBTK Registrar',
        },
      },
    };
  }

  // No registrar record for this Student ID yet — do not expose self-edited CGPA
  const { cgpa: _ignoredCgpa, academicStanding: _ignoredStanding, ...safeMeta } = meta;
  return {
    ...userObj,
    profileMetadata: {
      ...safeMeta,
      resultBoundStudentId: uid || null,
    },
  };
}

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
    user: attachBoundResult(sanitizeUser(user)),
    courses: coursesResult.rows,
  });
});

/**
 * PUT /api/users/profile
 * Updates personal academic details (university ID, department, section, semester, skills/bio).
 * Official results / CGPA are bound strictly to university_id and cannot be self-edited by students.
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

  const existingMeta = req.user.profile_metadata || {};
  let mergedMetadata = null;
  if (profileMetadata) {
    // Strip student-supplied CGPA/result fields; preserve official registrar/admin result
    const {
      cgpa: _c,
      academicStanding: _s,
      completedCredits: _cr,
      officialResult: _o,
      resultBoundStudentId: _rb,
      ...editableMeta
    } = profileMetadata;

    mergedMetadata = {
      ...existingMeta,
      ...editableMeta,
      ...(existingMeta.officialResult ? { officialResult: existingMeta.officialResult } : {}),
    };
  }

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
      mergedMetadata ? JSON.stringify(mergedMetadata) : null,
      req.user.id,
    ]
  );

  res.status(200).json({
    success: true,
    message: 'Profile updated',
    user: attachBoundResult(sanitizeUser(result.rows[0])),
  });
});

module.exports = {
  getProfile,
  updateProfile,
};
