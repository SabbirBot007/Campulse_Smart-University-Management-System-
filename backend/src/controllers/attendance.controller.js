const crypto = require('crypto');
const db = require('../config/db');
const presenceStore = require('../utils/presenceStore');
const { AppError, asyncHandler } = require('../middleware/error.middleware');

/**
 * POST /api/attendance/sessions (Instructor / Admin)
 * Initiates a time-bound live attendance session and emits a Socket.io event.
 */
const startSession = asyncHandler(async (req, res) => {
  const { courseId, durationMinutes = 10, requiredSeconds = 30 } = req.body;

  const courseRes = await db.query(
    'SELECT id, course_code, course_title, instructor_id FROM courses WHERE id = $1',
    [courseId]
  );
  if (courseRes.rowCount === 0) {
    throw new AppError('Course not found', 404, 'COURSE_NOT_FOUND');
  }

  const course = courseRes.rows[0];
  if (req.user.role === 'instructor' && course.instructor_id !== req.user.id) {
    throw new AppError('Only the assigned course instructor can start an attendance session', 403, 'FORBIDDEN_COURSE');
  }

  // Close any previously expired active sessions for this course
  await db.query(
    `UPDATE attendance_sessions
     SET status = 'closed', closed_at = NOW()
     WHERE course_id = $1 AND status = 'active' AND expires_at <= NOW()`,
    [courseId]
  );

  // Prevent overlapping active session for the same course
  const activeCheck = await db.query(
    `SELECT id FROM attendance_sessions WHERE course_id = $1 AND status = 'active'`,
    [courseId]
  );
  if (activeCheck.rowCount > 0) {
    throw new AppError(
      'An active attendance session already exists for this course. Please close it first.',
      409,
      'ACTIVE_SESSION_EXISTS'
    );
  }

  const sessionToken = `CMP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const expiresAt = new Date(Date.now() + durationMinutes * 60 * 1000);

  const created = await db.query(
    `INSERT INTO attendance_sessions (course_id, instructor_id, session_token, status, expires_at)
     VALUES ($1, $2, $3, 'active', $4)
     RETURNING id, course_id, instructor_id, session_token, status, started_at, expires_at`,
    [courseId, req.user.id, sessionToken, expiresAt]
  );

  const session = created.rows[0];
  presenceStore.ensureSession(session.id, {
    requiredSeconds,
    hostUserId: req.user.id,
  });

  const io = req.app.get('io');
  if (io) {
    io.emit('attendance:session_started', {
      sessionId: session.id,
      courseId: session.course_id,
      courseCode: course.course_code,
      courseTitle: course.course_title,
      status: session.status,
      requiredSeconds,
      expiresAt: session.expires_at,
    });
  }

  res.status(201).json({
    success: true,
    sessionId: session.id,
    courseId: session.course_id,
    sessionToken: session.session_token,
    status: session.status,
    requiredSeconds,
    startedAt: session.started_at,
    expiresAt: session.expires_at,
  });
});

/**
 * GET /api/attendance/sessions/active
 * Lists active attendance sessions relevant to the authenticated user.
 */
const getActiveSessions = asyncHandler(async (req, res) => {
  let result;
  if (req.user.role === 'student') {
    result = await db.query(
      `SELECT s.id AS "sessionId", s.course_id AS "courseId", c.course_code AS "courseCode",
              c.course_title AS "courseTitle", u.full_name AS "instructorName",
              s.status, s.started_at AS "startedAt", s.expires_at AS "expiresAt",
              EXISTS (
                SELECT 1 FROM attendance_logs l WHERE l.session_id = s.id AND l.student_id = $1
              ) AS "alreadyCheckedIn"
       FROM attendance_sessions s
       JOIN enrollments e ON e.course_id = s.course_id AND e.student_id = $1
       JOIN courses c ON c.id = s.course_id
       JOIN users u ON u.id = s.instructor_id
       WHERE s.status = 'active' AND s.expires_at > NOW()
       ORDER BY s.started_at DESC`,
      [req.user.id]
    );
  } else {
    result = await db.query(
      `SELECT s.id AS "sessionId", s.course_id AS "courseId", c.course_code AS "courseCode",
              c.course_title AS "courseTitle", s.session_token AS "sessionToken",
              s.status, s.started_at AS "startedAt", s.expires_at AS "expiresAt",
              (SELECT COUNT(*)::int FROM attendance_logs l WHERE l.session_id = s.id) AS "checkedInCount"
       FROM attendance_sessions s
       JOIN courses c ON c.id = s.course_id
       WHERE s.status = 'active' AND s.expires_at > NOW()
         AND ($1 = 'admin' OR s.instructor_id = $2)
       ORDER BY s.started_at DESC`,
      [req.user.role, req.user.id]
    );
  }

  const enrichedSessions = result.rows.map((row) => {
    const presence = presenceStore.serializePresence(row.sessionId);
    return {
      ...row,
      requiredSeconds: presence.requiredSeconds,
      hostOnline: presence.hostOnline,
      connectedDevicesCount: presence.peers.filter((p) => p.connected && !p.verified).length,
    };
  });

  res.status(200).json({
    success: true,
    sessions: enrichedSessions,
  });
});

/**
 * GET /api/attendance/sessions/:sessionId
 */
const getSessionDetails = asyncHandler(async (req, res) => {
  const { sessionId } = req.params;

  const sessionRes = await db.query(
    `SELECT s.id AS "sessionId", s.course_id AS "courseId", c.course_code AS "courseCode",
            c.course_title AS "courseTitle", s.instructor_id AS "instructorId",
            s.status, s.started_at AS "startedAt", s.expires_at AS "expiresAt", s.closed_at AS "closedAt"
     FROM attendance_sessions s
     JOIN courses c ON c.id = s.course_id
     WHERE s.id = $1`,
    [sessionId]
  );

  if (sessionRes.rowCount === 0) {
    throw new AppError('Attendance session not found', 404, 'SESSION_NOT_FOUND');
  }

  const logsRes = await db.query(
    `SELECT l.id, l.student_id AS "studentId", u.university_id AS "universityId",
            u.full_name AS "fullName", l.status, l.checked_in_at AS "checkedInAt"
     FROM attendance_logs l
     JOIN users u ON u.id = l.student_id
     WHERE l.session_id = $1
     ORDER BY l.checked_in_at ASC`,
    [sessionId]
  );

  res.status(200).json({
    success: true,
    session: sessionRes.rows[0],
    presence: presenceStore.serializePresence(sessionId),
    totalPresent: logsRes.rowCount,
    roster: logsRes.rows,
  });
});

/**
 * PATCH /api/attendance/sessions/:sessionId/close (Instructor / Admin)
 * Closes an active attendance session and stops incoming check-ins.
 */
const closeSession = asyncHandler(async (req, res) => {
  const { sessionId } = req.params;

  const sessionRes = await db.query(
    'SELECT id, instructor_id, status FROM attendance_sessions WHERE id = $1',
    [sessionId]
  );
  if (sessionRes.rowCount === 0) {
    throw new AppError('Attendance session not found', 404, 'SESSION_NOT_FOUND');
  }

  const session = sessionRes.rows[0];
  if (req.user.role === 'instructor' && session.instructor_id !== req.user.id) {
    throw new AppError('Only the session host instructor can close this session', 403, 'FORBIDDEN_SESSION');
  }

  if (session.status === 'closed') {
    throw new AppError('Attendance session is already closed', 400, 'SESSION_ALREADY_CLOSED');
  }

  await db.query(
    `UPDATE attendance_sessions
     SET status = 'closed', closed_at = NOW()
     WHERE id = $1`,
    [sessionId]
  );

  const countRes = await db.query(
    'SELECT COUNT(*)::int AS total_present FROM attendance_logs WHERE session_id = $1',
    [sessionId]
  );
  const totalPresent = countRes.rows[0].total_present;

  const io = req.app.get('io');
  presenceStore.closeSessionPresence(sessionId);
  if (io) {
    io.to(`session:${sessionId}`).emit('attendance:session_closed', {
      sessionId,
      status: 'closed',
      totalPresent,
      closedAt: new Date().toISOString(),
    });
  }

  res.status(200).json({
    success: true,
    sessionId,
    status: 'closed',
    totalPresent,
  });
});

/**
 * POST /api/attendance/checkin (Student Role)
 * Verifies session status, expiry, token, enrollment, and duplicate check-in before logging.
 */
const checkIn = asyncHandler(async (req, res) => {
  const { sessionId, sessionToken } = req.body;

  const sessionRes = await db.query(
    `SELECT id, course_id, session_token, status, started_at, expires_at
     FROM attendance_sessions
     WHERE id = $1`,
    [sessionId]
  );

  if (sessionRes.rowCount === 0) {
    throw new AppError('Attendance session not found', 404, 'SESSION_NOT_FOUND');
  }

  const session = sessionRes.rows[0];
  if (session.status !== 'active' || new Date(session.expires_at) < new Date()) {
    throw new AppError('Attendance session is closed or has expired', 400, 'SESSION_CLOSED');
  }

  if (session.session_token !== sessionToken) {
    throw new AppError('Invalid session verification token', 403, 'INVALID_SESSION_TOKEN');
  }

  // Verify student enrollment
  const enrollmentRes = await db.query(
    'SELECT id FROM enrollments WHERE student_id = $1 AND course_id = $2',
    [req.user.id, session.course_id]
  );
  if (enrollmentRes.rowCount === 0) {
    throw new AppError('You are not enrolled in this course', 403, 'NOT_ENROLLED');
  }

  // Determine present vs late (late if checked in within final 20% of duration after 5+ min)
  const totalDurationMs = new Date(session.expires_at) - new Date(session.started_at);
  const elapsedMs = Date.now() - new Date(session.started_at);
  const attendanceStatus = totalDurationMs > 300000 && elapsedMs > totalDurationMs * 0.8 ? 'late' : 'present';

  // Insert attendance log (unique constraint blocks duplicates)
  let inserted;
  try {
    inserted = await db.query(
      `INSERT INTO attendance_logs (session_id, student_id, status)
       VALUES ($1, $2, $3)
       RETURNING id, status, checked_in_at`,
      [sessionId, req.user.id, attendanceStatus]
    );
  } catch (err) {
    if (err.code === '23505') {
      throw new AppError('You have already checked in to this attendance session', 409, 'DUPLICATE_CHECKIN');
    }
    throw err;
  }

  const log = inserted.rows[0];

  const io = req.app.get('io');
  if (io) {
    io.to(`session:${sessionId}`).emit('attendance:checked_in', {
      sessionId,
      studentId: req.user.id,
      universityId: req.user.university_id,
      fullName: req.user.full_name,
      status: log.status,
      checkedInAt: log.checked_in_at,
    });
  }

  res.status(200).json({
    success: true,
    status: log.status,
    checkedInAt: log.checked_in_at,
    message: 'Attendance recorded',
  });
});

/**
 * GET /api/attendance/heatmap/:courseId
 * Returns contribution-style heatmap data and participation rate for a student or cohort.
 */
const getHeatmap = asyncHandler(async (req, res) => {
  const { courseId } = req.params;
  const queryStudentId = req.query.studentId;

  const courseRes = await db.query(
    'SELECT id, course_code, course_title FROM courses WHERE id = $1',
    [courseId]
  );
  if (courseRes.rowCount === 0) {
    throw new AppError('Course not found', 404, 'COURSE_NOT_FOUND');
  }

  const totalSessionsRes = await db.query(
    'SELECT COUNT(*)::int AS total FROM attendance_sessions WHERE course_id = $1',
    [courseId]
  );
  const totalSessions = totalSessionsRes.rows[0].total;

  // Students can only view their own heatmap (NFR-05 strict data isolation)
  const targetStudentId =
    req.user.role === 'student' ? req.user.id : queryStudentId || null;

  if (targetStudentId) {
    const logsRes = await db.query(
      `SELECT TO_CHAR(s.started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date,
              COALESCE(l.status::text, 'absent') AS status,
              CASE WHEN l.id IS NOT NULL THEN 1 ELSE 0 END AS count
       FROM attendance_sessions s
       LEFT JOIN attendance_logs l ON l.session_id = s.id AND l.student_id = $2
       WHERE s.course_id = $1
       ORDER BY s.started_at ASC`,
      [courseId, targetStudentId]
    );

    const attended = logsRes.rows.filter((r) => r.count === 1).length;
    const attendanceRate = totalSessions > 0 ? Number(((attended / totalSessions) * 100).toFixed(1)) : 0;

    return res.status(200).json({
      success: true,
      courseId,
      courseCode: courseRes.rows[0].course_code,
      studentId: targetStudentId,
      totalSessions,
      attendedSessions: attended,
      attendanceRate,
      heatmapData: logsRes.rows,
    });
  }

  // Cohort-level heatmap for Instructors & Admins
  const cohortRes = await db.query(
    `SELECT TO_CHAR(s.started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date,
            COUNT(l.id)::int AS count,
            'present' AS status
     FROM attendance_sessions s
     LEFT JOIN attendance_logs l ON l.session_id = s.id
     WHERE s.course_id = $1
     GROUP BY s.id, date
     ORDER BY s.started_at ASC`,
    [courseId]
  );

  const enrolledRes = await db.query(
    'SELECT COUNT(*)::int AS total_students FROM enrollments WHERE course_id = $1',
    [courseId]
  );
  const totalStudents = enrolledRes.rows[0].total_students;
  const totalCheckins = cohortRes.rows.reduce((sum, row) => sum + row.count, 0);
  const possibleCheckins = totalSessions * totalStudents;
  const attendanceRate =
    possibleCheckins > 0 ? Number(((totalCheckins / possibleCheckins) * 100).toFixed(1)) : 0;

  return res.status(200).json({
    success: true,
    courseId,
    courseCode: courseRes.rows[0].course_code,
    scope: 'cohort',
    totalSessions,
    totalStudents,
    attendanceRate,
    heatmapData: cohortRes.rows,
  });
});

module.exports = {
  startSession,
  getActiveSessions,
  getSessionDetails,
  closeSession,
  checkIn,
  getHeatmap,
};
