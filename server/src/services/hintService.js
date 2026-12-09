/**
 * hintService.js
 * Shared "unlock the next hint" workflow used by both local and Codeforces problems:
 * progression rules → editorial-first generation → guardrail with retries → persistence.
 */

const HintRequest = require('../models/HintRequest');
const GuardrailViolation = require('../models/GuardrailViolation');
const { generateHint } = require('./hintEngine');
const { validateHint } = require('./guardrail');

const MAX_ATTEMPTS = 3;

class HintFlowError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

/**
 * @param {object} p
 * @param {import('mongoose').Types.ObjectId} p.userId
 * @param {object} p.problem                 Problem / CFProblem document
 * @param {object} p.scope                   Mongo filter identifying this problem's hints, e.g. { problemId } or { cfKey }
 * @param {string} [p.cfKey]
 * @param {string} [p.code]
 * @param {string} [p.language]
 * @param {() => Promise<{text:string,hints:string[]}|null>} [p.loadEditorial]  lazily resolved editorial context
 * @returns {Promise<{hints: object[], created: object}>}
 */
const unlockNextHint = async ({ userId, problem, scope, cfKey = null, code = '', language = '', loadEditorial }) => {
  const existing = await HintRequest.find({ userId, ...scope }).sort({ hintLevel: 1 });
  const highestLevel = existing.reduce((max, h) => Math.max(max, h.hintLevel), 0);

  if (highestLevel >= 4) throw new HintFlowError('All hint levels are already unlocked', 400);

  if (highestLevel > 0) {
    const prev = existing.find((h) => h.hintLevel === highestLevel);
    if (prev && (code || '').trim() === (prev.userCodeSnapshot || '').trim()) {
      throw new HintFlowError('Use the previous hint before moving to the next one: update your code first.', 400);
    }
  }

  const level = highestLevel + 1;
  if (level >= 3 && (!code || !code.trim() || !language)) {
    throw new HintFlowError(`Code snapshot and language are required to request Level ${level} hints`, 400);
  }

  const editorial = loadEditorial ? await loadEditorial() : null;

  let result = null;
  let lastRejection = null;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const candidate = await generateHint({
      problem,
      level,
      code,
      language,
      editorial,
      previousHints: existing,
      attempt,
      lastRejection
    });
    const verdict = await validateHint(candidate.text, level);
    if (verdict.isValid) {
      result = candidate;
      break;
    }

    lastRejection = verdict.reason;
    GuardrailViolation.create({
      userId,
      problemId: problem._id,
      hintLevel: level,
      blockedText: candidate.text,
      reason: verdict.reason
    }).catch((e) => console.error('❌ Failed to log guardrail violation:', e.message));
    console.warn(`⚠️ Guardrail rejected L${level} hint (${verdict.reason}) from ${candidate.source}, attempt ${attempt + 1}/${MAX_ATTEMPTS}`);
  }

  if (!result) {
    throw new HintFlowError('Could not generate a safe hint: the output was rejected by the leakage guardrails. Please try again.', 502);
  }

  const created = await HintRequest.create({
    userId,
    problemId: problem._id,
    cfKey,
    hintLevel: level,
    hintText: result.text,
    hintSource: result.source,
    userCodeSnapshot: code || '',
    solvedAfterHint: false
  });

  const hints = await HintRequest.find({ userId, ...scope }).sort({ hintLevel: 1 });
  return { hints, created };
};

/** Client-facing projection of a hint (no code snapshot echo). */
const publicHint = (h) => ({
  _id: h._id,
  hintLevel: h.hintLevel,
  hintText: h.hintText,
  hintSource: h.hintSource || 'llm',
  timestamp: h.timestamp
});

module.exports = { unlockNextHint, publicHint, HintFlowError };
