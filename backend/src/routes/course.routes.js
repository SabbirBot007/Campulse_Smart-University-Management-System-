const express = require('express');
const { z } = require('zod');
const courseController = require('../controllers/course.controller');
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

module.exports = router;
