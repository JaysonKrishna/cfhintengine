const Problem = require('../models/Problem');
const HintRequest = require('../models/HintRequest');
const GuardrailViolation = require('../models/GuardrailViolation');
const { generateHint } = require('../services/hintEngine');
const { validateHint } = require('../services/guardrail');

exports.getUnlockedHints = async (req, res, next) => {
  try {
    const { id: problemId } = req.params;
    const userId = req.user._id;

    const hints = await HintRequest.find({ userId, problemId }).sort({ hintLevel: 1 });
    
    res.json({ hints });
  } catch (error) {
    next(error);
  }
};

exports.requestNewHint = async (req, res, next) => {
  const { id: problemId } = req.params;
  const userId = req.user._id;
  const { code, language } = req.body;

  try {
    const problem = await Problem.findById(problemId);
    if (!problem) {
      if (req.redisClient && req.rateLimitKey) {
        await req.redisClient.del(req.rateLimitKey);
      }
      return res.status(404).json({ error: 'Problem not found' });
    }

    // Find all existing unlocked hints
    const existingHints = await HintRequest.find({ userId, problemId }).sort({ hintLevel: 1 });
    const highestLevel = existingHints.reduce((max, h) => Math.max(max, h.hintLevel), 0);

    if (highestLevel >= 4) {
      if (req.redisClient && req.rateLimitKey) {
        await req.redisClient.del(req.rateLimitKey);
      }
      return res.status(400).json({ error: 'All hint levels are already unlocked' });
    }

    if (highestLevel > 0) {
      const prevHint = existingHints.find(h => h.hintLevel === highestLevel);
      if (prevHint && (code || '').trim() === (prevHint.userCodeSnapshot || '').trim()) {
        if (req.redisClient && req.rateLimitKey) {
          await req.redisClient.del(req.rateLimitKey);
        }
        return res.status(400).json({ error: 'use the previous hint before moving towards the next hint' });
      }
    }

    const targetLevel = highestLevel + 1;

    // Level 3 & 4 require code snapshots for diagnosis
    if (targetLevel >= 3 && (!code || !language)) {
      if (req.redisClient && req.rateLimitKey) {
        await req.redisClient.del(req.rateLimitKey);
      }
      return res.status(400).json({ 
        error: `Code snapshot and language are required to request Level ${targetLevel} hints` 
      });
    }

    let hintText = '';
    let isValid = false;
    let retryCount = 0;

    // Retry loop for guardrail validation
    while (retryCount < 3 && !isValid) {
      hintText = await generateHint(problem, targetLevel, code || '', language || '', retryCount);
      const validation = await validateHint(hintText);
      isValid = validation.isValid;
      
      if (!isValid) {
        // Log the violation
        try {
          const violation = new GuardrailViolation({
            userId,
            problemId,
            hintLevel: targetLevel,
            blockedText: hintText,
            reason: validation.reason
          });
          await violation.save();
        } catch (dbErr) {
          console.error('❌ Failed to save guardrail violation:', dbErr);
        }

        retryCount++;
        console.warn(`⚠️ Hint generation failed guardrail checks. Attempt ${retryCount}/3 failed. Retrying...`);
      }
    }

    if (!isValid) {
      // Guardrail failed all retries
      if (req.redisClient && req.rateLimitKey) {
        await req.redisClient.del(req.rateLimitKey);
      }
      return res.status(500).json({ 
        error: 'Failed to generate a secure hint. The AI model output was rejected by guardrails to prevent solution leakage. Please try adjusting your code snippet.' 
      });
    }

    // Create Hint Request
    const hintRequest = new HintRequest({
      userId,
      problemId,
      hintLevel: targetLevel,
      hintText,
      userCodeSnapshot: code || '',
      solvedAfterHint: false
    });

    await hintRequest.save();

    // Fetch and return the updated set of unlocked hints
    const updatedHints = await HintRequest.find({ userId, problemId }).sort({ hintLevel: 1 });
    res.status(201).json({ hints: updatedHints });

  } catch (error) {
    // If generation fails, make sure we clean up the rate-limiter in Redis
    if (req.redisClient && req.rateLimitKey) {
      try {
        await req.redisClient.del(req.rateLimitKey);
      } catch (redisErr) {
        console.error('❌ Failed to delete rate limit key on error cleanup:', redisErr);
      }
    }
    next(error);
  }
};
