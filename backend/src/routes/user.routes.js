const express = require('express');
const { z } = require('zod');
const userController = require('../controllers/user.controller');
const resultController = require('../controllers/result.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');

const router = express.Router();

const updateProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(150).optional(),
    universityId: z.string().trim().min(3).max(50).optional(),
    department: z.string().trim().min(2).max(100).optional(),
    section: z.string().trim().min(1).max(20).optional(),
    semester: z.string().trim().min(2).max(30).optional(),
    avatarUrl: z.string().url('avatarUrl must be a valid URL').optional(),
    profileMetadata: z.record(z.any()).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one profile field must be provided for update',
  });

router.use(authenticate);

router.get('/profile', userController.getProfile);
router.put('/profile', validate(updateProfileSchema), userController.updateProfile);
router.get('/results', resultController.getMyResults);

module.exports = router;
