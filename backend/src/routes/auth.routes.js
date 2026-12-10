const express = require('express');
const { z } = require('zod');
const authController = require('../controllers/auth.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');

const router = express.Router();

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(150),
  email: z.string().trim().email('Valid email address is required'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long')
    .max(128)
    .regex(/[A-Za-z]/, 'Password must contain at least one letter')
    .regex(/[0-9]/, 'Password must contain at least one digit'),
  role: z.enum(['student', 'instructor']).optional().default('student'),
  universityId: z.string().trim().min(3).max(50).optional().nullable(),
  department: z.string().trim().min(2).max(100).optional().nullable(),
  section: z.string().trim().min(1).max(20).optional().nullable(),
  semester: z.string().trim().min(2).max(30).optional().nullable(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required'),
  password: z.string().min(1, 'Password is required'),
});

const googleSchema = z.object({
  idToken: z.string().min(6, 'Google idToken is required'),
  role: z.enum(['student', 'instructor']).optional().default('student'),
  email: z.string().email().optional(),
  fullName: z.string().min(2).max(150).optional(),
});

router.get('/config', authController.getAuthConfig);
router.post('/register', validate(registerSchema), authController.register);
router.post('/login', validate(loginSchema), authController.login);
router.post('/google', validate(googleSchema), authController.googleAuth);
router.post('/logout', authenticate, authController.logout);
router.get('/me', authenticate, authController.me);

module.exports = router;
