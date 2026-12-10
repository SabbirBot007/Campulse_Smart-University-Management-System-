const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const env = require('./config/env');
const apiRoutes = require('./routes');
const { notFoundHandler, errorHandler } = require('./middleware/error.middleware');

const app = express();

// Trust reverse proxy headers (Render / Railway / Vercel) for rate limiting & IPs
app.set('trust proxy', 1);

// Security & CORS middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    contentSecurityPolicy: false,
  })
);
app.use(
  cors({
    origin: env.corsOrigin === '*' ? true : env.corsOrigin.split(',').map((s) => s.trim()),
    credentials: true,
  })
);

// Logging
if (env.nodeEnv !== 'test') {
  app.use(morgan('dev'));
}

// Body parsers
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Rate limiting on auth endpoints to protect against brute force
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many authentication requests. Please try again later.',
    },
  },
});
app.use('/api/auth', authLimiter);

// Static serving for uploaded lecture files and compiled resume PDFs
app.use('/uploads', express.static(path.resolve(__dirname, '../uploads')));
app.use('/compiled', express.static(path.resolve(__dirname, '../compiled')));

// Mount all REST APIs under /api
app.use('/api', apiRoutes);

// Serve built React frontend in unified single-server mode (when frontend/dist exists)
const frontendDistDir = path.resolve(__dirname, '../../frontend/dist');
const frontendIndexPath = path.join(frontendDistDir, 'index.html');
if (fs.existsSync(frontendIndexPath)) {
  app.use(express.static(frontendDistDir));
  app.get('*', (req, res, next) => {
    if (
      req.path.startsWith('/api') ||
      req.path.startsWith('/uploads') ||
      req.path.startsWith('/compiled') ||
      req.path.startsWith('/socket.io')
    ) {
      return next();
    }
    return res.sendFile(frontendIndexPath);
  });
} else {
  // Root API welcome banner when running backend standalone
  app.get('/', (_req, res) => {
    res.status(200).json({
      success: true,
      name: 'Campulse: Smart University Management System — Backend API',
      course: 'CSE 4104 - Software Development III',
      team: 'CSE4104-7E-T01',
      version: '1.0.0',
      docs: {
        health: '/api/health',
        auth: '/api/auth',
        users: '/api/users',
        courses: '/api/courses',
        attendance: '/api/attendance',
        cv: '/api/cv',
        summarizer: '/api/summarizer',
        assistant: '/api/assistant',
        admin: '/api/admin',
      },
    });
  });
}

// 404 & centralized error handlers
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
