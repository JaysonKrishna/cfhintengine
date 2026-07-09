const express = require('express');
const { listCFProblems, getCFProblem, syncCFProblems } = require('../controllers/cfController');
const { getCFUnlockedHints, requestCFHint } = require('../controllers/cfHintController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

// GET /api/cf/problems?page=1&limit=50&search=&tags=dp,greedy&difficulty=Easy&minRating=800&maxRating=1400
router.get('/problems', protect, listCFProblems);

// GET /api/cf/problems/:contestId/:index/hints  (must come before the generic detail route)
router.get('/problems/:contestId/:index/hints', protect, getCFUnlockedHints);

// POST /api/cf/problems/:contestId/:index/hints
router.post('/problems/:contestId/:index/hints', protect, requestCFHint);

// GET /api/cf/problems/:contestId/:index
router.get('/problems/:contestId/:index', protect, getCFProblem);

// POST /api/cf/sync  (force-refresh metadata cache — protected)
router.post('/sync', protect, syncCFProblems);

module.exports = router;
