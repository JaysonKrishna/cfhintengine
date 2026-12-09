/**
 * cfHintController.js
 * Hint generation for Codeforces problems (identified by contestId + index).
 * Hints are editorial-first: the official editorial is resolved (and cached) before
 * generation; if none is available the LLM generates hints on its own.
 *
 * Routes:
 *   GET  /api/cf/problems/:contestId/:index/hints      — fetch unlocked hints
 *   POST /api/cf/problems/:contestId/:index/hints      — request next hint (rate-limited)
 *   POST /api/cf/problems/:contestId/:index/editorial  — attach an editorial blog link
 */

const CFProblem = require('../models/CFProblem');
const HintRequest = require('../models/HintRequest');
const { unlockNextHint, publicHint } = require('../services/hintService');
const { resolveEditorial, attachEditorialFromUrl, editorialStatusView } = require('../services/editorialService');
const { releaseHintRateLimit } = require('../middleware/rateLimiter');

const EDITORIAL_RESOLVE_TIMEOUT_MS = 15000;

const parseIds = (req) => ({
  cid: Number(req.params.contestId),
  idx: String(req.params.index).toUpperCase()
});

const withTimeout = (promise, ms) =>
  Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve(null), ms))]);

// GET /api/cf/problems/:contestId/:index/hints
exports.getCFUnlockedHints = async (req, res, next) => {
  try {
    const { cid, idx } = parseIds(req);
    const hints = await HintRequest.find({ userId: req.user._id, cfKey: `cf:${cid}:${idx}` }).sort({ hintLevel: 1 });
    res.json({ hints: hints.map(publicHint) });
  } catch (err) {
    next(err);
  }
};

// POST /api/cf/problems/:contestId/:index/hints
exports.requestCFHint = async (req, res, next) => {
  const { cid, idx } = parseIds(req);
  const { code, language } = req.body || {};

  try {
    const problem = await CFProblem.findOne({ contestId: cid, index: idx }).select('+editorial +editorialHints');
    if (!problem) {
      await releaseHintRateLimit(req);
      return res.status(404).json({
        error: 'CF problem not found. Open the problem detail page first to initialize its metadata.'
      });
    }

    const cfKey = `cf:${cid}:${idx}`;
    const { hints } = await unlockNextHint({
      userId: req.user._id,
      problem,
      scope: { cfKey },
      cfKey,
      code,
      language,
      loadEditorial: () => withTimeout(resolveEditorial(problem, req.redisClient), EDITORIAL_RESOLVE_TIMEOUT_MS)
    });

    res.status(201).json({ hints: hints.map(publicHint), editorial: editorialStatusView(problem) });
  } catch (err) {
    await releaseHintRateLimit(req);
    next(err);
  }
};

// POST /api/cf/problems/:contestId/:index/editorial   body: { url }
exports.attachCFEditorial = async (req, res, next) => {
  try {
    const { cid, idx } = parseIds(req);
    const problem = await CFProblem.findOne({ contestId: cid, index: idx }).select('+editorial +editorialHints');
    if (!problem) return res.status(404).json({ error: 'CF problem not found.' });

    await attachEditorialFromUrl(problem, (req.body || {}).url, req.redisClient);
    res.json({ editorial: editorialStatusView(problem) });
  } catch (err) {
    next(err);
  }
};
