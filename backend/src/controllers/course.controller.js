const db = require('../config/db');
const { AppError, asyncHandler } = require('../middleware/error.middleware');

/**
 * GET /api/courses
 * Lists available or enrolled courses with optional ?semester=...&department=...&enrolled=true
 */
const listCourses = asyncHandler(async (req, res) => {
  const { semester, department, enrolled } = req.query;
  const conditions = [];
  const params = [];

  if (semester) {
    params.push(semester);
    conditions.push(`LOWER(c.semester) = LOWER($${params.length})`);
  }
  if (department) {
    params.push(department);
    conditions.push(`LOWER(c.department) = LOWER($${params.length})`);
  }

  let joinClause = '';
  if (enrolled === 'true' && req.user.role === 'student') {
    params.push(req.user.id);
    joinClause = `JOIN enrollments e_filter ON e_filter.course_id = c.id AND e_filter.student_id = $${params.length}`;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await db.query(
    `SELECT c.id,
            c.course_code AS "courseCode",
            c.course_title AS "courseTitle",
            c.semester,
            c.section,
            c.department,
            c.instructor_id AS "instructorId",
            u.full_name AS "instructorName",
            (SELECT COUNT(*)::int FROM enrollments e WHERE e.course_id = c.id) AS "enrolledCount"
     FROM courses c
     JOIN users u ON u.id = c.instructor_id
     ${joinClause}
     ${whereClause}
     ORDER BY c.course_code ASC`,
    params
  );

  res.status(200).json({
    success: true,
    count: result.rowCount,
    courses: result.rows,
  });
});

/**
 * GET /api/courses/:courseId
 */
const getCourseById = asyncHandler(async (req, res) => {
  const { courseId } = req.params;

  const result = await db.query(
    `SELECT c.id,
            c.course_code AS "courseCode",
            c.course_title AS "courseTitle",
            c.semester,
            c.section,
            c.department,
            c.instructor_id AS "instructorId",
            u.full_name AS "instructorName",
            u.email AS "instructorEmail",
            (SELECT COUNT(*)::int FROM enrollments e WHERE e.course_id = c.id) AS "enrolledCount"
     FROM courses c
     JOIN users u ON u.id = c.instructor_id
     WHERE c.id = $1`,
    [courseId]
  );

  if (result.rowCount === 0) {
    throw new AppError('Course not found', 404, 'COURSE_NOT_FOUND');
  }

  res.status(200).json({
    success: true,
    course: result.rows[0],
  });
});

/**
 * POST /api/courses (Instructor / Admin)
 */
const createCourse = asyncHandler(async (req, res) => {
  const { courseCode, courseTitle, semester, section, department = 'CSE', instructorId } = req.body;

  const assignedInstructorId =
    req.user.role === 'admin' && instructorId ? instructorId : req.user.id;

  const result = await db.query(
    `INSERT INTO courses (course_code, course_title, instructor_id, semester, section, department)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, course_code AS "courseCode", course_title AS "courseTitle",
               instructor_id AS "instructorId", semester, section, department, created_at AS "createdAt"`,
    [courseCode.trim(), courseTitle.trim(), assignedInstructorId, semester.trim(), section.trim(), department.trim()]
  );

  res.status(201).json({
    success: true,
    message: 'Course created successfully',
    course: result.rows[0],
  });
});

/**
 * POST /api/courses/:courseId/enroll (Student / Admin)
 */
const enrollInCourse = asyncHandler(async (req, res) => {
  const { courseId } = req.params;
  const targetStudentId =
    req.user.role === 'admin' && req.body?.studentId ? req.body.studentId : req.user.id;

  const courseCheck = await db.query('SELECT id, course_code, course_title FROM courses WHERE id = $1', [
    courseId,
  ]);
  if (courseCheck.rowCount === 0) {
    throw new AppError('Course not found', 404, 'COURSE_NOT_FOUND');
  }

  const enrollment = await db.query(
    `INSERT INTO enrollments (student_id, course_id)
     VALUES ($1, $2)
     RETURNING id, student_id AS "studentId", course_id AS "courseId", enrolled_at AS "enrolledAt"`,
    [targetStudentId, courseId]
  );

  res.status(201).json({
    success: true,
    message: `Successfully enrolled in ${courseCheck.rows[0].course_code}`,
    enrollment: enrollment.rows[0],
  });
});

/**
 * GET /api/courses/:courseId/students (Instructor / Admin)
 */
const getCourseStudents = asyncHandler(async (req, res) => {
  const { courseId } = req.params;

  const courseRes = await db.query('SELECT id, instructor_id FROM courses WHERE id = $1', [courseId]);
  if (courseRes.rowCount === 0) {
    throw new AppError('Course not found', 404, 'COURSE_NOT_FOUND');
  }

  if (req.user.role === 'instructor' && courseRes.rows[0].instructor_id !== req.user.id) {
    throw new AppError('You are not assigned as the instructor for this course', 403, 'FORBIDDEN_COURSE');
  }

  const students = await db.query(
    `SELECT u.id, u.university_id AS "universityId", u.full_name AS "fullName",
            u.email, u.department, u.section, e.enrolled_at AS "enrolledAt"
     FROM enrollments e
     JOIN users u ON u.id = e.student_id
     WHERE e.course_id = $1
     ORDER BY u.university_id ASC NULLS LAST, u.full_name ASC`,
    [courseId]
  );

  res.status(200).json({
    success: true,
    courseId,
    totalStudents: students.rowCount,
    students: students.rows,
  });
});

module.exports = {
  listCourses,
  getCourseById,
  createCourse,
  enrollInCourse,
  getCourseStudents,
};
