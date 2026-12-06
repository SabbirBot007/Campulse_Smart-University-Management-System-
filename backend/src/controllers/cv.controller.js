const db = require('../config/db');
const env = require('../config/env');
const { generateResumeLatex } = require('../utils/ai');
const { compileLatexToPdf } = require('../utils/latex');
const { AppError, asyncHandler } = require('../middleware/error.middleware');

/**
 * POST /api/cv/generate (Student Role)
 * Generates formatted LaTeX resume code via OpenRouter/fallback and saves draft to PostgreSQL.
 */
const generateCv = asyncHandler(async (req, res) => {
  const {
    title = `${req.body.fullName || req.user.full_name} - Resume`,
    fullName = req.user.full_name,
    education = [],
    skills = [],
    projects = [],
    rawPrompt = '',
  } = req.body;

  const structuredData = { fullName, education, skills, projects, rawPrompt };
  const { latexSource, provider } = await generateResumeLatex({
    ...structuredData,
    email: req.user.email,
    department: req.user.department,
  });

  const inserted = await db.query(
    `INSERT INTO resumes (student_id, title, structured_data, latex_source)
     VALUES ($1, $2, $3, $4)
     RETURNING id, title, latex_source, created_at, updated_at`,
    [req.user.id, title.trim(), JSON.stringify(structuredData), latexSource]
  );

  const resume = inserted.rows[0];

  res.status(200).json({
    success: true,
    resumeId: resume.id,
    title: resume.title,
    provider,
    latexSource: resume.latex_source,
    updatedAt: resume.updated_at,
  });
});

/**
 * POST /api/cv/compile (Student Role)
 * Validates and compiles LaTeX source into a downloadable PDF and updates pdf_url in PostgreSQL.
 */
const compileCv = asyncHandler(async (req, res) => {
  const { resumeId, latexSource } = req.body;

  const existing = await db.query(
    'SELECT id, student_id, title FROM resumes WHERE id = $1',
    [resumeId]
  );
  if (existing.rowCount === 0) {
    throw new AppError('Resume draft not found', 404, 'RESUME_NOT_FOUND');
  }
  if (existing.rows[0].student_id !== req.user.id) {
    throw new AppError('You do not have permission to compile this resume', 403, 'FORBIDDEN_RESOURCE');
  }

  const compilation = await compileLatexToPdf(resumeId, existing.rows[0].title, latexSource);
  if (!compilation.success) {
    throw new AppError(
      'LaTeX compilation failed due to syntax errors',
      422,
      'LATEX_SYNTAX_ERROR',
      compilation.errors
    );
  }

  const pdfUrl = `${env.apiBaseUrl}/compiled/${compilation.fileName}`;

  await db.query(
    `UPDATE resumes
     SET latex_source = $1, pdf_url = $2
     WHERE id = $3`,
    [latexSource, pdfUrl, resumeId]
  );

  res.status(200).json({
    success: true,
    resumeId,
    pdfUrl,
    compiledAt: compilation.compiledAt,
  });
});

/**
 * GET /api/cv (Student Role)
 * Retrieves all saved resumes belonging to the authenticated student.
 */
const listCvs = asyncHandler(async (req, res) => {
  const result = await db.query(
    `SELECT id, title, pdf_url AS "pdfUrl", created_at AS "createdAt", updated_at AS "updatedAt"
     FROM resumes
     WHERE student_id = $1
     ORDER BY updated_at DESC`,
    [req.user.id]
  );

  res.status(200).json({
    success: true,
    count: result.rowCount,
    resumes: result.rows,
  });
});

/**
 * GET /api/cv/:resumeId (Student Role)
 */
const getCvById = asyncHandler(async (req, res) => {
  const { resumeId } = req.params;
  const result = await db.query(
    `SELECT id, student_id, title, structured_data AS "structuredData",
            latex_source AS "latexSource", pdf_url AS "pdfUrl",
            created_at AS "createdAt", updated_at AS "updatedAt"
     FROM resumes
     WHERE id = $1`,
    [resumeId]
  );

  if (result.rowCount === 0) {
    throw new AppError('Resume not found', 404, 'RESUME_NOT_FOUND');
  }
  if (result.rows[0].student_id !== req.user.id) {
    throw new AppError('Access denied to this resume', 403, 'FORBIDDEN_RESOURCE');
  }

  const { student_id, ...resume } = result.rows[0];
  res.status(200).json({ success: true, resume });
});

/**
 * PUT /api/cv/:resumeId (Student Role)
 */
const updateCv = asyncHandler(async (req, res) => {
  const { resumeId } = req.params;
  const { title, structuredData, latexSource } = req.body;

  const existing = await db.query('SELECT student_id FROM resumes WHERE id = $1', [resumeId]);
  if (existing.rowCount === 0) {
    throw new AppError('Resume not found', 404, 'RESUME_NOT_FOUND');
  }
  if (existing.rows[0].student_id !== req.user.id) {
    throw new AppError('Access denied to this resume', 403, 'FORBIDDEN_RESOURCE');
  }

  const updated = await db.query(
    `UPDATE resumes
     SET title = COALESCE($1, title),
         structured_data = COALESCE($2, structured_data),
         latex_source = COALESCE($3, latex_source)
     WHERE id = $4
     RETURNING id, title, structured_data AS "structuredData",
               latex_source AS "latexSource", pdf_url AS "pdfUrl", updated_at AS "updatedAt"`,
    [title ?? null, structuredData ? JSON.stringify(structuredData) : null, latexSource ?? null, resumeId]
  );

  res.status(200).json({
    success: true,
    message: 'Resume updated successfully',
    resume: updated.rows[0],
  });
});

/**
 * DELETE /api/cv/:resumeId (Student Role)
 */
const deleteCv = asyncHandler(async (req, res) => {
  const { resumeId } = req.params;
  const deleted = await db.query(
    'DELETE FROM resumes WHERE id = $1 AND student_id = $2 RETURNING id',
    [resumeId, req.user.id]
  );

  if (deleted.rowCount === 0) {
    throw new AppError('Resume not found or access denied', 404, 'RESUME_NOT_FOUND');
  }

  res.status(200).json({
    success: true,
    message: 'Resume deleted successfully',
    deletedId: resumeId,
  });
});

module.exports = {
  generateCv,
  compileCv,
  listCvs,
  getCvById,
  updateCv,
  deleteCv,
};
