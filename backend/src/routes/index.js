const express = require('express');
const db = require('../config/db');
const authRoutes = require('./auth.routes');
const userRoutes = require('./user.routes');
const courseRoutes = require('./course.routes');
const attendanceRoutes = require('./attendance.routes');
const cvRoutes = require('./cv.routes');
const summarizerRoutes = require('./summarizer.routes');
const assistantRoutes = require('./assistant.routes');
const adminRoutes = require('./admin.routes');

const router = express.Router();

router.get('/health', async (_req, res) => {
  try {
    const dbHealth = await db.checkDatabaseHealth();
    res.status(200).json({
      success: true,
      service: 'Campulse Smart University Management API',
      team: 'CSE4104-7E-T01',
      status: 'operational',
      database: dbHealth,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(503).json({
      success: false,
      service: 'Campulse Smart University Management API',
      status: 'degraded',
      database: {
        connected: false,
        error: err.message,
      },
      timestamp: new Date().toISOString(),
    });
  }
});

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/courses', courseRoutes);
router.use('/attendance', attendanceRoutes);
router.use('/cv', cvRoutes);
router.use('/summarizer', summarizerRoutes);
router.use('/assistant', assistantRoutes);
router.use('/admin', adminRoutes);

module.exports = router;
