const express = require('express');
const { getUnlockedHints, requestNewHint } = require('../controllers/hintController');
const { protect } = require('../middleware/authMiddleware');
const { hintRateLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

// Fetch already unlocked hints (not rate-limited)
router.get('/:id/hints', protect, getUnlockedHints);

// Request a new progressive hint (rate-limited)
router.post('/:id/hints', protect, hintRateLimiter, requestNewHint);

module.exports = router;
