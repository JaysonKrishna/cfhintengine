const Problem = require('../models/Problem');
const HintRequest = require('../models/HintRequest');
const { unlockNextHint, publicHint } = require('../services/hintService');
const { releaseHintRateLimit } = require('../middleware/rateLimiter');

// GET /api/problems/:id/hints
exports.getUnlockedHints = async (req, res, next) => {
  try {
    const hints = await HintRequest.find({ userId: req.user._id, problemId: req.params.id }).sort({ hintLevel: 1 });
    res.json({ hints: hints.map(publicHint) });
  } catch (error) {
    next(error);
  }
};

// POST /api/problems/:id/hints
exports.requestNewHint = async (req, res, next) => {
  const { id: problemId } = req.params;
  const { code, language } = req.body || {};

  try {
    const problem = await Problem.findById(problemId).select('+editorial +editorialHints');
    if (!problem) {
      await releaseHintRateLimit(req);
      return res.status(404).json({ error: 'Problem not found' });
    }

    const { hints } = await unlockNextHint({
      userId: req.user._id,
      problem,
      scope: { problemId: problem._id },
      code,
      language,
      // Editorial first; null → the LLM generates hints on its own.
      loadEditorial: async () =>
        problem.editorial || (problem.editorialHints || []).length
          ? { text: problem.editorial || '', hints: problem.editorialHints || [] }
          : null
    });

    res.status(201).json({ hints: hints.map(publicHint) });
  } catch (error) {
    await releaseHintRateLimit(req);
    next(error);
  }
};
