const express = require('express');
const { submitCode, getSubmissionStatus } = require('../controllers/submissionController');
const { protect } = require('../middleware/authMiddleware');
const router = express.Router();

router.post('/problems/:id/submit', protect, submitCode);
router.get('/submissions/:id/status', protect, getSubmissionStatus);

module.exports = router;
