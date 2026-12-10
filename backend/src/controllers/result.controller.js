const db = require('../config/db');
const { AppError, asyncHandler } = require('../middleware/error.middleware');

// Standard NUBTK / UGC Bangladesh 4.00 grading scale
const GRADE_SCALE = {
  'A+': 4.0,
  A: 3.75,
  'A-': 3.5,
  'B+': 3.25,
  B: 3.0,
  'B-': 2.75,
  'C+': 2.5,
  C: 2.25,
  D: 2.0,
  F: 0.0,
};

let tableEnsured = false;

async function ensureResultsTable() {
  if (tableEnsured) return;
  await db.query(`
    CREATE TABLE IF NOT EXISTS semester_results (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      university_id VARCHAR(50) NOT NULL,
      course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      instructor_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      semester VARCHAR(50) NOT NULL,
      credits NUMERIC(3,1) NOT NULL DEFAULT 3.0 CHECK (credits > 0 AND credits <= 6.0),
      grade_letter VARCHAR(5) NOT NULL,
      grade_point NUMERIC(3,2) NOT NULL CHECK (grade_point >= 0.00 AND grade_point <= 4.00),
      remarks TEXT,
      published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_semester_results_student_course_sem UNIQUE (student_id, course_id, semester)
    );
    CREATE INDEX IF NOT EXISTS idx_semester_results_student_id ON semester_results(student_id);
    CREATE INDEX IF NOT EXISTS idx_semester_results_university_id ON semester_results(university_id);
    CREATE INDEX IF NOT EXISTS idx_semester_results_course_id ON semester_results(course_id);
  `);
  tableEnsured = true;
}

function deriveStanding(cgpaNum) {
  if (cgpaNum >= 3.8) return "Dean's List";
  if (cgpaNum >= 3.5) return 'Excellent Standing';
  if (cgpaNum >= 3.0) return 'Good Standing';
  if (cgpaNum >= 2.0) return 'Satisfactory';
  return 'Academic Probation';
}

async function recomputeStudentCgpa(studentId, universityId) {
  const rowsRes = await db.query(
    `SELECT grade_point::float AS "gradePoint", credits::float AS credits
     FROM semester_results
     WHERE student_id = $1`,
    [studentId]
  );

  if (rowsRes.rowCount === 0) return null;

  const totalCredits = rowsRes.rows.reduce((sum, r) => sum + r.credits, 0);
  const weightedSum = rowsRes.rows.reduce((sum, r) => sum + r.gradePoint * r.credits, 0);
  const cgpaNum = totalCredits > 0 ? weightedSum / totalCredits : 0;
  const cgpaStr = cgpaNum.toFixed(2);
  const standing = deriveStanding(cgpaNum);

  const userRes = await db.query('SELECT profile_metadata FROM users WHERE id = $1', [studentId]);
  const existingMeta = userRes.rows[0]?.profile_metadata || {};

  const nextMeta = {
    ...existingMeta,
    cgpa: cgpaStr,
    academicStanding: standing,
    completedCredits: Number(totalCredits.toFixed(1)),
    resultBoundStudentId: universityId,
    officialResult: {
      studentId: universityId,
      cgpa: cgpaStr,
      standing,
      completedCredits: Number(totalCredits.toFixed(1)),
      coursesGraded: rowsRes.rowCount,
      source: 'Instructor Semester Results',
      updatedAt: new Date().toISOString(),
    },
  };

  await db.query('UPDATE users SET profile_metadata = $1 WHERE id = $2', [
    JSON.stringify(nextMeta),
    studentId,
  ]);

  return nextMeta.officialResult;
}

/**
 * POST /api/courses/:courseId/results (Instructor / Admin)
 * Posts or updates a student's semester result for a course, bound to their Student ID.
 */
const postCourseResult = asyncHandler(async (req, res) => {
  await ensureResultsTable();
  const { courseId } = req.params;
  const { studentId, gradeLetter, credits = 3.0, semester, remarks = '' } = req.body;

  const courseRes = await db.query(
    'SELECT id, course_code, course_title, instructor_id, semester FROM courses WHERE id = $1',
    [courseId]
  );
  if (courseRes.rowCount === 0) {
    throw new AppError('Course not found', 404, 'COURSE_NOT_FOUND');
  }
  const course = courseRes.rows[0];
  if (req.user.role === 'instructor' && course.instructor_id !== req.user.id) {
    throw new AppError(
      'Only the assigned course instructor can post results for this course',
      403,
      'FORBIDDEN_COURSE'
    );
  }

  // Verify enrollment & student University ID
  const enrollRes = await db.query(
    `SELECT u.id, u.full_name, u.university_id, u.email
     FROM enrollments e
     JOIN users u ON u.id = e.student_id
     WHERE e.course_id = $1 AND e.student_id = $2`,
    [courseId, studentId]
  );
  if (enrollRes.rowCount === 0) {
    throw new AppError('Student is not enrolled in this course', 400, 'STUDENT_NOT_ENROLLED');
  }

  const student = enrollRes.rows[0];
  if (!student.university_id) {
    throw new AppError(
      'This student has not linked a Student / University ID yet. Results must be bound to a Student ID.',
      400,
      'MISSING_UNIVERSITY_ID'
    );
  }

  const normalizedLetter = gradeLetter.trim().toUpperCase();
  const gradePoint = GRADE_SCALE[normalizedLetter];
  if (gradePoint === undefined) {
    throw new AppError(
      `Invalid grade letter "${gradeLetter}". Allowed: ${Object.keys(GRADE_SCALE).join(', ')}`,
      400,
      'INVALID_GRADE'
    );
  }

  const targetSemester = (semester || course.semester || 'Fall 2026').trim();

  const saved = await db.query(
    `INSERT INTO semester_results
       (student_id, university_id, course_id, instructor_id, semester, credits, grade_letter, grade_point, remarks)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (student_id, course_id, semester)
     DO UPDATE SET
       university_id = EXCLUDED.university_id,
       instructor_id = EXCLUDED.instructor_id,
       credits = EXCLUDED.credits,
       grade_letter = EXCLUDED.grade_letter,
       grade_point = EXCLUDED.grade_point,
       remarks = EXCLUDED.remarks,
       updated_at = NOW()
     RETURNING id, student_id AS "studentId", university_id AS "universityId",
               course_id AS "courseId", semester, credits::float AS credits,
               grade_letter AS "gradeLetter", grade_point::float AS "gradePoint",
               remarks, published_at AS "publishedAt", updated_at AS "updatedAt"`,
    [
      student.id,
      student.university_id,
      courseId,
      req.user.id,
      targetSemester,
      Number(credits),
      normalizedLetter,
      gradePoint,
      remarks ? remarks.trim() : null,
    ]
  );

  const summary = await recomputeStudentCgpa(student.id, student.university_id);

  res.status(200).json({
    success: true,
    message: `Result (${normalizedLetter}) posted for ${student.full_name} (ID ${student.university_id})`,
    result: saved.rows[0],
    studentSummary: summary,
  });
});

/**
 * GET /api/courses/:courseId/results (Instructor / Admin)
 * Retrieves all posted semester results for a course.
 */
const getCourseResults = asyncHandler(async (req, res) => {
  await ensureResultsTable();
  const { courseId } = req.params;

  const courseRes = await db.query('SELECT id, instructor_id FROM courses WHERE id = $1', [courseId]);
  if (courseRes.rowCount === 0) {
    throw new AppError('Course not found', 404, 'COURSE_NOT_FOUND');
  }
  if (req.user.role === 'instructor' && courseRes.rows[0].instructor_id !== req.user.id) {
    throw new AppError('Access denied to this course results', 403, 'FORBIDDEN_COURSE');
  }

  const rowsRes = await db.query(
    `SELECT r.id, r.student_id AS "studentId", r.university_id AS "universityId",
            u.full_name AS "fullName", r.semester, r.credits::float AS credits,
            r.grade_letter AS "gradeLetter", r.grade_point::float AS "gradePoint",
            r.remarks, r.updated_at AS "updatedAt"
     FROM semester_results r
     JOIN users u ON u.id = r.student_id
     WHERE r.course_id = $1
     ORDER BY r.university_id ASC`,
    [courseId]
  );

  res.status(200).json({
    success: true,
    courseId,
    count: rowsRes.rowCount,
    results: rowsRes.rows,
  });
});

/**
 * GET /api/users/results (Authenticated Student)
 * Returns the authenticated student's official semester results grouped by semester,
 * bound strictly to their Student ID (university_id).
 */
const getMyResults = asyncHandler(async (req, res) => {
  await ensureResultsTable();

  const rowsRes = await db.query(
    `SELECT r.id, r.university_id AS "universityId", r.semester,
            r.credits::float AS credits, r.grade_letter AS "gradeLetter",
            r.grade_point::float AS "gradePoint", r.remarks,
            r.published_at AS "publishedAt", r.updated_at AS "updatedAt",
            c.course_code AS "courseCode", c.course_title AS "courseTitle",
            c.department, inst.full_name AS "instructorName"
     FROM semester_results r
     JOIN courses c ON c.id = r.course_id
     JOIN users inst ON inst.id = r.instructor_id
     WHERE r.student_id = $1
     ORDER BY r.semester DESC, c.course_code ASC`,
    [req.user.id]
  );

  const bySemester = new Map();
  let totalCredits = 0;
  let totalWeighted = 0;

  for (const row of rowsRes.rows) {
    totalCredits += row.credits;
    totalWeighted += row.gradePoint * row.credits;
    if (!bySemester.has(row.semester)) {
      bySemester.set(row.semester, { semester: row.semester, credits: 0, weighted: 0, courses: [] });
    }
    const bucket = bySemester.get(row.semester);
    bucket.credits += row.credits;
    bucket.weighted += row.gradePoint * row.credits;
    bucket.courses.push(row);
  }

  const semesters = Array.from(bySemester.values()).map((b) => ({
    semester: b.semester,
    credits: Number(b.credits.toFixed(1)),
    gpa: b.credits > 0 ? Number((b.weighted / b.credits).toFixed(2)) : 0,
    courses: b.courses,
  }));

  const cgpa = totalCredits > 0 ? Number((totalWeighted / totalCredits).toFixed(2)) : null;

  res.status(200).json({
    success: true,
    studentId: req.user.university_id || null,
    cgpa: cgpa !== null ? cgpa.toFixed(2) : null,
    standing: cgpa !== null ? deriveStanding(cgpa) : null,
    totalCredits: Number(totalCredits.toFixed(1)),
    coursesGraded: rowsRes.rowCount,
    semesters,
  });
});

module.exports = {
  GRADE_SCALE,
  ensureResultsTable,
  postCourseResult,
  getCourseResults,
  getMyResults,
};
