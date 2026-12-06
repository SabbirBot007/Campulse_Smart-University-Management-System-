const express = require('express');
const { z } = require('zod');
const cvController = require('../controllers/cv.controller');
const { authenticate, authorizeRoles } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');

const router = express.Router();

const generateCvSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  fullName: z.string().trim().min(2).max(150).optional(),
  education: z.array(z.any()).optional().default([]),
  skills: z.array(z.any()).optional().default([]),
  projects: z.array(z.any()).optional().default([]),
  rawPrompt: z.string().max(4000).optional().default(''),
});

const compileCvSchema = z.object({
  resumeId: z.string().uuid('Valid resumeId UUID is required'),
  latexSource: z.string().min(20, 'latexSource must contain valid LaTeX content'),
});

const updateCvSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    structuredData: z.record(z.any()).optional(),
    latexSource: z.string().min(20).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field (title, structuredData, latexSource) is required',
  });

router.use(authenticate, authorizeRoles('student'));

router.post('/generate', validate(generateCvSchema), cvController.generateCv);
router.post('/compile', validate(compileCvSchema), cvController.compileCv);
router.get('/', cvController.listCvs);
router.get('/:resumeId', cvController.getCvById);
router.put('/:resumeId', validate(updateCvSchema), cvController.updateCv);
router.delete('/:resumeId', cvController.deleteCv);

module.exports = router;
