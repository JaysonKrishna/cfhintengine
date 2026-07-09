const express = require('express');
const { getDashboardData } = require('../controllers/analyticsController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

// GET /api/analytics/dashboard
router.get('/dashboard', protect, getDashboardData);

module.exports = router;
