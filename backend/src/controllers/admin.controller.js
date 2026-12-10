const db = require('../config/db');
const { AppError, asyncHandler } = require('../middleware/error.middleware');

/**
 * GET /api/admin/knowledge
 * Lists campus knowledge base entries (optional ?category=).
 */
const listKnowledge = asyncHandler(async (req, res) => {
  const { category } = req.query;
  const params = [];
  let where = '';

  if (category) {
    params.push(category);
    where = 'WHERE LOWER(k.category) = LOWER($1)';
  }

  const result = await db.query(
    `SELECT k.id, k.category, k.title, k.content,
            k.updated_by AS "updatedBy", u.full_name AS "updatedByName",
            k.updated_at AS "updatedAt"
     FROM campus_knowledge_base k
     LEFT JOIN users u ON u.id = k.updated_by
     ${where}
     ORDER BY k.updated_at DESC`,
    params
  );

  res.status(200).json({
    success: true,
    count: result.rowCount,
    entries: result.rows,
  });
});

/**
 * POST /api/admin/knowledge (Admin Role)
 * Adds or updates an institutional knowledge base entry used by the Campus AI Assistant.
 */
const upsertKnowledge = asyncHandler(async (req, res) => {
  const { id, category, title, content } = req.body;

  if (id) {
    const updated = await db.query(
      `UPDATE campus_knowledge_base
       SET category = $1, title = $2, content = $3, updated_by = $4
       WHERE id = $5
       RETURNING id, category, title, content, updated_at AS "updatedAt"`,
      [category.trim(), title.trim(), content.trim(), req.user.id, id]
    );

    if (updated.rowCount === 0) {
      throw new AppError('Knowledge base entry not found', 404, 'KNOWLEDGE_NOT_FOUND');
    }

    return res.status(200).json({
      success: true,
      id: updated.rows[0].id,
      message: 'Knowledge base entry updated',
      entry: updated.rows[0],
    });
  }

  const inserted = await db.query(
    `INSERT INTO campus_knowledge_base (category, title, content, updated_by)
     VALUES ($1, $2, $3, $4)
     RETURNING id, category, title, content, updated_at AS "updatedAt"`,
    [category.trim(), title.trim(), content.trim(), req.user.id]
  );

  return res.status(201).json({
    success: true,
    id: inserted.rows[0].id,
    message: 'Knowledge base entry saved',
    entry: inserted.rows[0],
  });
});

/**
 * DELETE /api/admin/knowledge/:id (Admin Role)
 */
const deleteKnowledge = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const deleted = await db.query(
    'DELETE FROM campus_knowledge_base WHERE id = $1 RETURNING id',
    [id]
  );

  if (deleted.rowCount === 0) {
    throw new AppError('Knowledge base entry not found', 404, 'KNOWLEDGE_NOT_FOUND');
  }

  res.status(200).json({
    success: true,
    message: 'Knowledge base entry deleted',
    deletedId: id,
  });
});

/**
 * GET /api/admin/users (Admin Role)
 */
const listUsers = asyncHandler(async (req, res) => {
  const { role } = req.query;
  const params = [];
  let where = '';

  if (role) {
    params.push(role);
    where = 'WHERE role = $1';
  }

  const result = await db.query(
    `SELECT id, university_id AS "universityId", full_name AS "fullName",
            email, role, department, section, created_at AS "createdAt"
     FROM users
     ${where}
     ORDER BY created_at DESC`,
    params
  );

  res.status(200).json({
    success: true,
    count: result.rowCount,
    users: result.rows,
  });
});

/**
 * PATCH /api/admin/users/:userId/role (Admin Role)
 * Assigns or updates user roles (student, instructor, admin).
 */
const updateUserRole = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const { role } = req.body;

  const updated = await db.query(
    `UPDATE users
     SET role = $1
     WHERE id = $2
     RETURNING id, full_name, email, role`,
    [role, userId]
  );

  if (updated.rowCount === 0) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  res.status(200).json({
    success: true,
    userId: updated.rows[0].id,
    updatedRole: updated.rows[0].role,
    user: {
      id: updated.rows[0].id,
      fullName: updated.rows[0].full_name,
      email: updated.rows[0].email,
      role: updated.rows[0].role,
    },
  });
});

/**
 * GET /api/admin/stats (Admin Role)
 * System overview analytics for the Admin Dashboard.
 */
const getDashboardStats = asyncHandler(async (_req, res) => {
  const [usersRes, coursesRes, sessionsRes, aiRes] = await Promise.all([
    db.query(`SELECT COUNT(*)::int AS total,
                     COUNT(*) FILTER (WHERE role = 'student')::int AS students,
                     COUNT(*) FILTER (WHERE role = 'instructor')::int AS instructors,
                     COUNT(*) FILTER (WHERE role = 'admin')::int AS admins
              FROM users`),
    db.query('SELECT COUNT(*)::int AS total FROM courses'),
    db.query(`SELECT COUNT(*)::int AS total_sessions,
                     COUNT(*) FILTER (WHERE status = 'active')::int AS active_sessions
              FROM attendance_sessions`),
    db.query(`SELECT
                (SELECT COUNT(*)::int FROM resumes) AS total_resumes,
                (SELECT COUNT(*)::int FROM lecture_summaries) AS total_summaries,
                (SELECT COUNT(*)::int FROM chat_history WHERE sender = 'user') AS total_chat_queries`),
  ]);

  res.status(200).json({
    success: true,
    stats: {
      users: usersRes.rows[0],
      courses: coursesRes.rows[0].total,
      attendance: sessionsRes.rows[0],
      aiUsage: aiRes.rows[0],
    },
  });
});

/**
 * PATCH /api/admin/users/:userId/result (Admin Role)
 * Publishes or updates official academic results (CGPA, standing, credits) bound to a student's University ID.
 */
const updateStudentResult = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const { cgpa, standing = 'Good Standing', completedCredits = null } = req.body;

  const existing = await db.query(
    'SELECT id, full_name, university_id, role, profile_metadata FROM users WHERE id = $1',
    [userId]
  );
  if (existing.rowCount === 0) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  const target = existing.rows[0];
  if (!target.university_id) {
    throw new AppError(
      'Student must have a University ID assigned before binding official results',
      400,
      'MISSING_UNIVERSITY_ID'
    );
  }

  const nextMeta = {
    ...(target.profile_metadata || {}),
    cgpa: String(cgpa).trim(),
    academicStanding: standing.trim(),
    ...(completedCredits != null ? { completedCredits: Number(completedCredits) } : {}),
    resultBoundStudentId: target.university_id,
    officialResult: {
      studentId: target.university_id,
      cgpa: String(cgpa).trim(),
      standing: standing.trim(),
      ...(completedCredits != null ? { completedCredits: Number(completedCredits) } : {}),
      updatedBy: req.user.id,
      updatedAt: new Date().toISOString(),
    },
  };

  await db.query('UPDATE users SET profile_metadata = $1 WHERE id = $2', [
    JSON.stringify(nextMeta),
    userId,
  ]);

  res.status(200).json({
    success: true,
    message: `Result bound to Student ID ${target.university_id}`,
    studentId: target.university_id,
    result: nextMeta.officialResult,
  });
});

module.exports = {
  listKnowledge,
  upsertKnowledge,
  deleteKnowledge,
  listUsers,
  updateUserRole,
  updateStudentResult,
  getDashboardStats,
};
