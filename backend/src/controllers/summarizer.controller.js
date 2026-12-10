const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const db = require('../config/db');
const env = require('../config/env');
const { summarizeLectureText } = require('../utils/ai');
const { AppError, asyncHandler } = require('../middleware/error.middleware');

const execFileAsync = promisify(execFile);

async function extractTextFromFile(filePath, originalName) {
  const ext = path.extname(originalName).toLowerCase();

  if (ext === '.txt' || ext === '.md') {
    return fs.readFileSync(filePath, 'utf8');
  }

  if (ext === '.pdf') {
    try {
      const { stdout } = await execFileAsync('pdftotext', [filePath, '-'], { timeout: 10000 });
      if (stdout && stdout.trim().length > 0) {
        return stdout;
      }
    } catch (_err) {
      // Fallback: extract printable ASCII chunks if pdftotext unavailable
    }
  }

  // Generic UTF-8 printable text extraction fallback for .pptx / binary slides
  const raw = fs.readFileSync(filePath);
  return raw
    .toString('utf8')
    .replace(/[^\x20-\x7E\r\n]/g, ' ')
    .replace(/\s{3,}/g, '\n')
    .slice(0, 8000);
}

/**
 * POST /api/summarizer/upload
 * Accepts multipart/form-data (file: .pdf/.pptx/.txt/.md, optional courseId)
 * Extracts definitions, formulas, and a condensed study summary.
 */
const uploadAndSummarize = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError(
      'Lecture file is required in multipart field "file" (.pdf, .pptx, .txt, .md)',
      400,
      'MISSING_FILE'
    );
  }

  const courseId = req.body.courseId || null;
  if (courseId) {
    const courseCheck = await db.query('SELECT id FROM courses WHERE id = $1', [courseId]);
    if (courseCheck.rowCount === 0) {
      throw new AppError('Specified courseId does not exist', 404, 'COURSE_NOT_FOUND');
    }
  }

  const extractedText = await extractTextFromFile(req.file.path, req.file.originalname);
  const analysis = await summarizeLectureText(req.file.originalname, extractedText);

  const fileUrl = `${env.apiBaseUrl}/uploads/${req.file.filename}`;

  const inserted = await db.query(
    `INSERT INTO lecture_summaries
       (user_id, course_id, original_filename, file_url, summary_markdown,
        extracted_definitions, extracted_formulas, extracted_concepts)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, original_filename, file_url, summary_markdown,
               extracted_definitions, extracted_formulas, extracted_concepts, created_at`,
    [
      req.user.id,
      courseId,
      req.file.originalname,
      fileUrl,
      analysis.summaryMarkdown,
      JSON.stringify(analysis.definitions),
      JSON.stringify(analysis.formulas),
      JSON.stringify(analysis.concepts),
    ]
  );

  const row = inserted.rows[0];

  res.status(201).json({
    success: true,
    summaryId: row.id,
    originalFilename: row.original_filename,
    fileUrl: row.file_url,
    provider: analysis.provider,
    summaryMarkdown: row.summary_markdown,
    definitions: row.extracted_definitions,
    formulas: row.extracted_formulas,
    concepts: row.extracted_concepts,
    createdAt: row.created_at,
  });
});

/**
 * GET /api/summarizer/history
 * Lists saved lecture summaries for the authenticated user (optional ?courseId=uuid).
 */
const getHistory = asyncHandler(async (req, res) => {
  const { courseId } = req.query;
  const params = [req.user.id];
  let filter = '';

  if (courseId) {
    params.push(courseId);
    filter = `AND ls.course_id = $${params.length}`;
  }

  const result = await db.query(
    `SELECT ls.id,
            ls.course_id AS "courseId",
            c.course_code AS "courseCode",
            ls.original_filename AS "originalFilename",
            ls.file_url AS "fileUrl",
            ls.created_at AS "createdAt"
     FROM lecture_summaries ls
     LEFT JOIN courses c ON c.id = ls.course_id
     WHERE ls.user_id = $1 ${filter}
     ORDER BY ls.created_at DESC`,
    params
  );

  res.status(200).json({
    success: true,
    count: result.rowCount,
    summaries: result.rows,
  });
});

/**
 * GET /api/summarizer/:summaryId
 */
const getSummaryById = asyncHandler(async (req, res) => {
  const { summaryId } = req.params;

  const result = await db.query(
    `SELECT id, user_id, course_id AS "courseId", original_filename AS "originalFilename",
            file_url AS "fileUrl", summary_markdown AS "summaryMarkdown",
            extracted_definitions AS "definitions", extracted_formulas AS "formulas",
            extracted_concepts AS "concepts", created_at AS "createdAt"
     FROM lecture_summaries
     WHERE id = $1`,
    [summaryId]
  );

  if (result.rowCount === 0) {
    throw new AppError('Lecture summary not found', 404, 'SUMMARY_NOT_FOUND');
  }
  if (result.rows[0].user_id !== req.user.id && req.user.role !== 'admin') {
    throw new AppError('Access denied to this lecture summary', 403, 'FORBIDDEN_RESOURCE');
  }

  const { user_id, ...summary } = result.rows[0];
  res.status(200).json({ success: true, summary });
});

/**
 * DELETE /api/summarizer/:summaryId
 */
const deleteSummary = asyncHandler(async (req, res) => {
  const { summaryId } = req.params;
  const deleted = await db.query(
    'DELETE FROM lecture_summaries WHERE id = $1 AND user_id = $2 RETURNING id',
    [summaryId, req.user.id]
  );

  if (deleted.rowCount === 0) {
    throw new AppError('Lecture summary not found or access denied', 404, 'SUMMARY_NOT_FOUND');
  }

  res.status(200).json({
    success: true,
    message: 'Lecture summary deleted successfully',
    deletedId: summaryId,
  });
});

module.exports = {
  uploadAndSummarize,
  getHistory,
  getSummaryById,
  deleteSummary,
};
