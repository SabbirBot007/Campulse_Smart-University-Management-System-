const express = require('express');
const summarizerController = require('../controllers/summarizer.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { uploadLectureFile } = require('../middleware/upload.middleware');

const router = express.Router();

router.use(authenticate);

router.post('/upload', uploadLectureFile.single('file'), summarizerController.uploadAndSummarize);
router.get('/history', summarizerController.getHistory);
router.get('/:summaryId', summarizerController.getSummaryById);
router.delete('/:summaryId', summarizerController.deleteSummary);

module.exports = router;
