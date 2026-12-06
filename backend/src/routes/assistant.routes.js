const express = require('express');
const { z } = require('zod');
const assistantController = require('../controllers/assistant.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');

const router = express.Router();

const chatSchema = z.object({
  message: z.string().trim().min(2, 'Message cannot be empty').max(2000),
});

router.use(authenticate);

router.post('/chat', validate(chatSchema), assistantController.chat);
router.get('/history', assistantController.getChatHistory);

module.exports = router;
