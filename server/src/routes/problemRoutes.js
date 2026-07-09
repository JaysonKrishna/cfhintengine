const express = require('express');
const { getProblems, getProblemById } = require('../controllers/problemController');
const { protect } = require('../middleware/authMiddleware');
const router = express.Router();

router.get('/', protect, getProblems);
router.get('/:id', protect, getProblemById);

module.exports = router;
