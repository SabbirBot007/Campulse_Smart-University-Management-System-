const express = require('express');
const { z } = require('zod');
const courseController = require('../controllers/course.controller');
const resultController = require('../controllers/result.controller');
const { authenticate, authorizeRoles } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');

const router = express.Router();

const createCourseSchema = z.object({
  courseCode: z.string().trim().min(3, 'Course code is required').max(30),
  courseTitle: z.string().trim().min(3, 'Course title is required').max(200),
  semester: z.string().trim().min(3, 'Semester is required (e.g., Fall 2026)').max(50),
  section: z.string().trim().min(1, 'Section is required (e.g., 7E)').max(20),
  department: z.string().trim().min(2).max(100).optional().default('CSE'),
  instructorId: z.string().uuid().optional(),
});

const enrollSchema = z
  .object({
    studentId: z.string().uuid().optional(),
  })
  .optional()
  .default({});

const postResultSchema = z.object({
  studentId: z.string().uuid('Valid studentId UUID is required'),
  gradeLetter: z.enum(['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'D', 'F']),
  credits: z.number().min(0.5).max(6).optional().default(3.0),
  semester: z.string().trim().min(3).max(50).optional(),
  remarks: z.string().trim().max(300).optional().default(''),
});

router.use(authenticate);

router.get('/', courseController.listCourses);
router.get('/:courseId', courseController.getCourseById);
router.post('/', authorizeRoles('instructor', 'admin'), validate(createCourseSchema), courseController.createCourse);
router.post(
  '/:courseId/enroll',
  authorizeRoles('student', 'admin'),
  validate(enrollSchema),
  courseController.enrollInCourse
);
router.get('/:courseId/students', authorizeRoles('instructor', 'admin'), courseController.getCourseStudents);
router.get('/:courseId/results', authorizeRoles('instructor', 'admin'), resultController.getCourseResults);
router.post(
  '/:courseId/results',
  authorizeRoles('instructor', 'admin'),
  validate(postResultSchema),
  resultController.postCourseResult
);

module.exports = router;
