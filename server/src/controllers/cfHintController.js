/**
 * cfHintController.js
 * Handles hint generation for Codeforces problems.
 * CF problems are identified by contestId + index, not MongoDB _id.
 *
 * Routes:
 *   GET  /api/cf/problems/:contestId/:index/hints  — fetch unlocked hints
 *   POST /api/cf/problems/:contestId/:index/hints  — request next hint
 */

const CFProblem = require('../models/CFProblem');
const HintRequest = require('../models/HintRequest');
const GuardrailViolation = require('../models/GuardrailViolation');
const { generateHint } = require('../services/hintEngine');
const { validateHint } = require('../services/guardrail');

const CF_HINT_RATE_LIMIT_TTL = 180; // 3 minutes in seconds
const CF_HINT_RATE_LIMIT_PREFIX = 'rate-limit:cf-hints';

// ---------------------------------------------------------------------------
// GET /api/cf/problems/:contestId/:index/hints
// ---------------------------------------------------------------------------
exports.getCFUnlockedHints = async (req, res, next) => {
  try {
    const { contestId, index } = req.params;
    const userId = req.user._id;

    // Use cfContestId+cfIndex as a consistent problem reference key in HintRequest
    const cfKey = `cf:${contestId}:${index.toUpperCase()}`;
    const hints = await HintRequest.find({ userId, cfKey }).sort({ hintLevel: 1 });

    res.json({ hints });
  } catch (err) {
    next(err);
  }
};

// ---------------------------------------------------------------------------
// POST /api/cf/problems/:contestId/:index/hints
// ---------------------------------------------------------------------------
exports.requestCFHint = async (req, res, next) => {
  const { contestId, index } = req.params;
  const cid = Number(contestId);
  const idx = index.toUpperCase();
  const userId = req.user._id;
  const { code, language } = req.body;

  // --- Rate limiter (Redis-based) ---
  const redis = req.redisClient || null;
  const rateLimitKey = `${CF_HINT_RATE_LIMIT_PREFIX}:${userId}:${cid}:${idx}`;

  if (redis) {
    try {
      const ttl = await redis.ttl(rateLimitKey);
      if (ttl > 0) {
        return res.status(429).json({
          error: `Rate limit exceeded. You can request another hint in ${ttl} seconds.`
        });
      }
      await redis.set(rateLimitKey, '1', 'EX', CF_HINT_RATE_LIMIT_TTL);
    } catch (redisErr) {
      console.warn('⚠️ CF hint rate limiter Redis error, skipping:', redisErr.message);
    }
  }

  const clearRateLimit = async () => {
    if (redis) {
      try { await redis.del(rateLimitKey); } catch (_) {}
    }
  };

  try {
    // 1. Load the CF problem from MongoDB
    const problem = await CFProblem.findOne({ contestId: cid, index: idx });

    if (!problem) {
      await clearRateLimit();
      return res.status(404).json({
        error: 'CF problem not found. Open the problem detail page first to initialize its metadata.'
      });
    }

    // 2. Existing hints for this user/problem
    const cfKey = `cf:${cid}:${idx}`;
    const existingHints = await HintRequest.find({ userId, cfKey }).sort({ hintLevel: 1 });
    const highestLevel = existingHints.reduce((max, h) => Math.max(max, h.hintLevel), 0);

    if (highestLevel >= 4) {
      await clearRateLimit();
      return res.status(400).json({ error: 'All hint levels are already unlocked' });
    }

    if (highestLevel > 0) {
      const prevHint = existingHints.find(h => h.hintLevel === highestLevel);
      if (prevHint && (code || '').trim() === (prevHint.userCodeSnapshot || '').trim()) {
        await clearRateLimit();
        return res.status(400).json({ error: 'use the previous hint before moving towards the next hint' });
      }
    }

    const targetLevel = highestLevel + 1;

    if (targetLevel >= 3 && (!code || !language)) {
      await clearRateLimit();
      return res.status(400).json({
        error: `Code snapshot and language are required to request Level ${targetLevel} hints`
      });
    }

    // 3. Generate hint (with editorial context if available)
    let hintText = '';
    let isValid = false;
    let retryCount = 0;

    while (retryCount < 3 && !isValid) {
      hintText = await generateHint(
        problem,
        targetLevel,
        code || '',
        language || '',
        problem.editorial || null,
        retryCount
      );
      const validation = await validateHint(hintText);
      isValid = validation.isValid;

      if (!isValid) {
        try {
          await new GuardrailViolation({
            userId,
            problemId: problem._id,
            hintLevel: targetLevel,
            blockedText: hintText,
            reason: validation.reason
          }).save();
        } catch (_) {}
        retryCount++;
        console.warn(`⚠️ CF hint guardrail failed. Attempt ${retryCount}/3.`);
      }
    }

    if (!isValid) {
      await clearRateLimit();
      return res.status(500).json({
        error: 'Failed to generate a secure hint. AI output rejected by guardrails.'
      });
    }

    // 4. Save and return
    const hintRequest = new HintRequest({
      userId,
      problemId: problem._id,  // CF problem _id
      cfKey,                    // extra field so we can query by CF identity
      hintLevel: targetLevel,
      hintText,
      userCodeSnapshot: code || '',
      solvedAfterHint: false
    });
    await hintRequest.save();

    const updatedHints = await HintRequest.find({ userId, cfKey }).sort({ hintLevel: 1 });
    res.status(201).json({ hints: updatedHints });
  } catch (err) {
    await clearRateLimit();
    next(err);
  }
};
