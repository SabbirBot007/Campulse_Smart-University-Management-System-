const express = require('express');
const { z } = require('zod');
const adminController = require('../controllers/admin.controller');
const { authenticate, authorizeRoles } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');

const router = express.Router();

const knowledgeSchema = z.object({
  id: z.string().uuid().optional(),
  category: z.string().trim().min(2, 'Category is required').max(80),
  title: z.string().trim().min(3, 'Title is required').max(200),
  content: z.string().trim().min(5, 'Content must be at least 5 characters').max(10000),
});

const roleSchema = z.object({
  role: z.enum(['student', 'instructor', 'admin']),
});

const studentResultSchema = z.object({
  cgpa: z
    .union([z.number(), z.string()])
    .transform((v) => String(v).trim())
    .refine((v) => {
      const n = Number(v);
      return !Number.isNaN(n) && n >= 0 && n <= 4.0;
    }, 'CGPA must be a valid number between 0.00 and 4.00'),
  standing: z.string().trim().min(2).max(80).optional().default('Good Standing'),
  completedCredits: z.number().int().min(0).max(200).optional().nullable(),
});

router.use(authenticate);

// Knowledge base read is open to authenticated users; mutations are Admin-only
router.get('/knowledge', adminController.listKnowledge);
router.post('/knowledge', authorizeRoles('admin'), validate(knowledgeSchema), adminController.upsertKnowledge);
router.delete('/knowledge/:id', authorizeRoles('admin'), adminController.deleteKnowledge);

router.get('/users', authorizeRoles('admin'), adminController.listUsers);
router.patch('/users/:userId/role', authorizeRoles('admin'), validate(roleSchema), adminController.updateUserRole);
router.patch(
  '/users/:userId/result',
  authorizeRoles('admin'),
  validate(studentResultSchema),
  adminController.updateStudentResult
);
router.get('/stats', authorizeRoles('admin'), adminController.getDashboardStats);

module.exports = router;
