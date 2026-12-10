const express = require('express');
const { z } = require('zod');
const attendanceController = require('../controllers/attendance.controller');
const { authenticate, authorizeRoles } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');

const router = express.Router();

const startSessionSchema = z.object({
  courseId: z.string().uuid('Valid courseId UUID is required'),
  durationMinutes: z.number().int().min(1).max(180).optional().default(10),
  requiredSeconds: z.number().int().min(5).max(600).optional().default(30),
});

const checkInSchema = z.object({
  sessionId: z.string().uuid('Valid sessionId UUID is required'),
  sessionToken: z.string().trim().min(4, 'sessionToken is required').max(128),
});

router.use(authenticate);

router.post(
  '/sessions',
  authorizeRoles('instructor', 'admin'),
  validate(startSessionSchema),
  attendanceController.startSession
);
router.get('/sessions/active', attendanceController.getActiveSessions);
router.get('/sessions/:sessionId', attendanceController.getSessionDetails);
router.patch(
  '/sessions/:sessionId/close',
  authorizeRoles('instructor', 'admin'),
  attendanceController.closeSession
);
router.post(
  '/checkin',
  authorizeRoles('student'),
  validate(checkInSchema),
  attendanceController.checkIn
);
router.get('/heatmap/:courseId', attendanceController.getHeatmap);

module.exports = router;
