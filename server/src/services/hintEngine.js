/**
 * hintEngine.js
 * Generates one hint at a requested level, preferring the official editorial:
 *
 *   1. Level 1/2 and the editorial has author-written "Hint N" spoilers
 *        → use the setter's own hint            (source: 'editorial')
 *   2. Editorial prose available
 *        → Gemini writes the hint grounded in the editorial's intended approach
 *                                                (source: 'editorial-grounded')
 *        → if Gemini is down/unconfigured, derive the hint from the editorial text directly
 *                                                (source: 'editorial')
 *   3. No editorial
 *        → Gemini generates the hint on its own  (source: 'llm')
 *        → dev-mode canned fallback when Gemini is unavailable (source: 'fallback')
 *
 * Every result still goes through guardrail.validateHint() in hintService.
 */

const env = require('../config/env');
const { callGemini, isMockMode } = require('./llmClient');
const { TECHNIQUE_RE, CODE_PATTERNS } = require('./guardrail');

const LEVEL_NAMES = {
  1: 'Approach Nudge',
  2: 'Technique Nudge',
  3: 'Structural Nudge',
  4: 'Pseudocode Skeleton'
};

const SYSTEM_PROMPT = `You are an AI Hint Engine coaching a user through a competitive programming problem.
Your goal is to guide the user towards solving the problem on their own. Never provide complete, copy-pasteable solution code.
Adhere strictly to the requested hint level:

Level 1 (Approach Nudge): A conceptual observation about the problem. Do NOT name any algorithm (e.g. binary search, DFS, dynamic programming) or data structure (e.g. stack, segment tree).
Level 2 (Technique Nudge): Name the paradigm, algorithm, or data structure needed, and why it fits. Do NOT give implementation steps or code.
Level 3 (Structural/Diagnostic Nudge): Analyze the user's code snapshot against the problem. Explain conceptual gaps, logical bugs, boundary errors, or complexity bottlenecks in words. Do NOT provide corrected code.
Level 4 (Pseudocode Skeleton): Numbered, language-agnostic steps of the algorithm. Do NOT write syntactically valid C++, Python, JavaScript or Java, and never use code fences.

Build on the hints the user has already unlocked instead of repeating them.
Respond in a helpful coaching tone, in plain prose (no markdown code blocks). Keep it concise: at most ~120 words for Levels 1-3.`;

const EDITORIAL_GROUNDED_PROMPT = `
An OFFICIAL EDITORIAL for this problem is provided below. It is your source of truth:
- Your hint MUST follow the editorial's intended approach. Do not propose a different approach.
- Reveal only as much of the editorial as the requested level allows:
  Level 1 → the editorial's key observation, phrased as a nudge or guiding question (no technique names).
  Level 2 → the technique / data structure the editorial uses and why it applies.
  Level 3 → compare the user's code with the editorial's approach and describe the gap in words.
  Level 4 → the editorial's solution as numbered pseudocode steps.
- Do not copy long passages verbatim and never output real code.

[EDITORIAL]
{EDITORIAL}
[/EDITORIAL]`;

const RETRY_NOTE = {
  REGEX: 'Your previous answer was rejected because it contained real source code. Use plain prose only.',
  CODE_FENCE: 'Your previous answer was rejected because it contained a code block. Use plain prose only.',
  LEVEL_SCOPE: 'Your previous answer was rejected because a Level 1 hint named a specific algorithm or data structure. Describe the observation without naming any technique.',
  LLM_JUDGE: 'Your previous answer was rejected for leaking code. Use plain prose only.'
};

const withLabel = (level, text) => `Level ${level} (${LEVEL_NAMES[level]}): ${text.trim()}`;

// ---------------------------------------------------------------------------
// Offline fallbacks
// ---------------------------------------------------------------------------
const getMockHint = (problem, hintLevel) => {
  const title = (problem.title || problem.name || 'this problem').toLowerCase();

  if (title.includes('two sum')) {
    const hints = {
      1: 'Try to find a way to check if the complement (target - current_value) exists as you iterate. You do not need to search the entire array each time.',
      2: 'Use a Hash Map to store elements you have already visited. This lets you look up the complement in O(1), bringing the total time down to O(N).',
      3: 'Look at your loops. Nested loops take O(N^2), which is too slow. With a Hash Map you can do a single pass. Make sure you never use the same index twice.',
      4: '1. Initialize an empty map (value -> index).\n2. For each index i:\n   a. complement = target - nums[i].\n   b. If complement is in the map, output [map[complement], i].\n   c. Otherwise store nums[i] -> i.'
    };
    return withLabel(hintLevel, hints[hintLevel]);
  }

  if (title.includes('parentheses')) {
    const hints = {
      1: 'Keep track of the opening brackets that still need to be closed. Each closing bracket must match the most recently opened one.',
      2: 'A Stack processes elements in Last-In, First-Out order, which is exactly the matching order you need.',
      3: 'Push opening brackets and pop on matching closing brackets. Check the stack is non-empty before popping, and that it is empty at the end.',
      4: '1. Initialize an empty stack.\n2. For each character:\n   a. If it opens, push it.\n   b. If it closes, fail when the stack is empty or the top does not match; else pop.\n3. Valid iff the stack is empty at the end.'
    };
    return withLabel(hintLevel, hints[hintLevel]);
  }

  const genericHints = {
    1: 'Review the constraints and work through small cases by hand. Look for a property of the input that stays the same, or changes predictably, as you vary one choice.',
    2: `Consider the problem tags: ${(problem.tags || []).join(', ') || 'the core paradigm'}. Think about which standard technique matches the complexity the constraints allow.`,
    3: 'Check edge cases (minimum sizes, equal values, overflow) and make sure every loop bound is inclusive/exclusive as intended. Look for repeated work that pushes you past the time limit.',
    4: '1. Read the input and set up the state.\n2. Apply the core technique to the search space.\n3. Update the state per element while maintaining the invariant.\n4. Output the answer, handling edge cases.'
  };
  return withLabel(hintLevel, genericHints[hintLevel]);
};

const splitSentences = (text) =>
  text
    .replace(/\n+/g, ' ')
    .split(/(?<=[.!?])\s+(?=[A-Z$(])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15 && !CODE_PATTERNS.some((p) => p.test(s)));

/** Derive a hint straight from the editorial when no LLM is available. */
const editorialOnlyHint = (problem, level, editorial, attempt) => {
  const hints = editorial.hints || [];
  const sentences = splitSentences(editorial.text || '');

  if (level === 1) {
    if (hints[0] && attempt === 0) return hints[0];
    const s = sentences.find((x) => !TECHNIQUE_RE.test(x)) || hints.find((h) => !TECHNIQUE_RE.test(h));
    return s ? `Think about this observation: ${s}` : null;
  }
  if (level === 2) {
    if (hints[1] && attempt === 0) return hints[1];
    const s = sentences.find((x) => TECHNIQUE_RE.test(x));
    return s || sentences.slice(0, 2).join(' ') || null;
  }
  if (level === 3) {
    const key = sentences[0] || hints[0];
    return key
      ? `Compare your code against the intended idea: "${key}" Check whether your loops, bounds and edge cases actually implement this, and whether your complexity fits the constraints.`
      : null;
  }
  const steps = sentences.slice(0, 6);
  return steps.length ? steps.map((s, i) => `${i + 1}. ${s}`).join('\n') : null;
};

// ---------------------------------------------------------------------------
// Main entry
// ---------------------------------------------------------------------------
const buildUserPrompt = ({ problem, level, code, language, previousHints, lastRejection }) => `
Problem: ${problem.title || problem.name}
Difficulty: ${problem.difficulty || 'Unknown'}${problem.rating ? ` (rating ${problem.rating})` : ''}
${problem.statement
    ? `Statement: ${problem.statement}`
    : `Topic Tags: ${(problem.tags || []).join(', ')}\n(Full statement is on Codeforces. Work from the problem name, tags${problem.editorial ? ', editorial' : ''} and the user's code.)`}
Constraints: Time Limit: ${problem.constraints?.timeLimitMs ?? 2000}ms, Memory Limit: ${problem.constraints?.memoryLimitMb ?? 256}MB
${previousHints && previousHints.length ? `\nHints already unlocked:\n${previousHints.map((h) => `- L${h.hintLevel}: ${h.hintText}`).join('\n')}\n` : ''}
Requested Hint Level: Level ${level} (${LEVEL_NAMES[level]})
${level >= 3 && code ? `\nUser Code Snapshot (in ${language}):\n<<<CODE\n${code.substring(0, 8000)}\nCODE>>>` : ''}
${lastRejection && RETRY_NOTE[lastRejection] ? `\nIMPORTANT: ${RETRY_NOTE[lastRejection]}` : ''}`;

/**
 * @param {object} p
 * @param {object} p.problem         Problem or CFProblem document
 * @param {1|2|3|4} p.level
 * @param {string} [p.code]
 * @param {string} [p.language]
 * @param {{text:string,hints:string[]}|null} [p.editorial]
 * @param {Array<{hintLevel:number,hintText:string}>} [p.previousHints]
 * @param {number} [p.attempt]        0-based guardrail retry counter
 * @param {string|null} [p.lastRejection]  guardrail reason of the previous attempt
 * @returns {Promise<{text:string, source:'editorial'|'editorial-grounded'|'llm'|'fallback'}>}
 */
const generateHint = async ({ problem, level, code = '', language = '', editorial = null, previousHints = [], attempt = 0, lastRejection = null }) => {
  const hasEditorial = !!(editorial && (editorial.text || (editorial.hints || []).length));

  // 1. Setter-written hint, used verbatim on the first attempt.
  if (hasEditorial && level <= 2 && attempt === 0 && editorial.hints?.[level - 1]) {
    return { text: withLabel(level, editorial.hints[level - 1]), source: 'editorial' };
  }

  const offline = () => {
    if (hasEditorial) {
      const t = editorialOnlyHint(problem, level, editorial, attempt);
      if (t) return { text: withLabel(level, t), source: 'editorial' };
    }
    return { text: getMockHint(problem, level), source: 'fallback' };
  };

  if (isMockMode()) return offline();

  // 2/3. Gemini, grounded in the editorial when we have one.
  const system = hasEditorial
    ? SYSTEM_PROMPT + EDITORIAL_GROUNDED_PROMPT.replace(
      '{EDITORIAL}',
      [
        editorial.hints?.length ? `Author hints:\n${editorial.hints.map((h, i) => `${i + 1}. ${h}`).join('\n')}` : '',
        editorial.text ? `Tutorial:\n${editorial.text.substring(0, 5000)}` : ''
      ].filter(Boolean).join('\n\n')
    )
    : SYSTEM_PROMPT;

  try {
    const text = await callGemini({
      system,
      user: buildUserPrompt({ problem, level, code, language, previousHints, lastRejection }),
      maxOutputTokens: 4096,
      temperature: attempt > 0 ? 0.4 : 0.2
    });
    return { text, source: hasEditorial ? 'editorial-grounded' : 'llm' };
  } catch (err) {
    // With an editorial we can still give a faithful hint without the LLM.
    if (hasEditorial || env.NODE_ENV === 'development') {
      console.warn(`⚠️ Gemini unavailable (${err.message}); using ${hasEditorial ? 'editorial-derived' : 'canned'} hint.`);
      return offline();
    }
    throw err;
  }
};

module.exports = { generateHint, getMockHint, LEVEL_NAMES };
