/**
 * guardrail.js
 * Multi-pass leakage guardrail for generated hints.
 *
 *   Pass 1  REGEX        — real-language code signatures (all levels, including Level 4)
 *   Pass 2  CODE_FENCE   — any fenced code block in Levels 1–3
 *   Pass 3  LEVEL_SCOPE  — Level 1 must not name an algorithm / data structure
 *   Pass 4  LLM_JUDGE    — Gemini classifier for Levels 1–3 (skipped for L4 pseudocode)
 *
 * Level 4 is allowed to contain pseudocode, so it only goes through Pass 1: anything that
 * looks like compilable C++/Python/Java/JS is still blocked there.
 */

const { callGemini, isMockMode } = require('./llmClient');

const CODE_PATTERNS = [
  /#include\s*</i,
  /#define\s+\w+/,
  /using\s+namespace\s+std/i,
  /\bint(?:32_t|64_t)?\s+main\s*\(/i,
  /std::\w+/,
  /\b(?:cin|std::cin)\s*>>/,
  /\b(?:cout|std::cout)\s*<</,
  /\b(?:printf|scanf)\s*\(\s*"/,
  /\bvector\s*<\s*\w+/,
  /\bfor\s*\(\s*(?:int|long|auto|size_t|ll|let|var|const)\s+\w+\s*=/,
  /\b(?:void|int|long|bool|auto)\s+[a-zA-Z_]\w*\s*\([^)]*\)\s*\{/,
  /\bdef\s+[a-zA-Z_]\w*\s*\([^)]*\)\s*:/,
  /^\s*(?:from\s+\w+\s+)?import\s+(?:sys|os|math|collections|heapq|bisect|itertools|functools)\b/im,
  /\bsys\.stdin\b/,
  /\bfunction\s+[a-zA-Z_]\w*\s*\([^)]*\)\s*\{/,
  /\bconst\s+[a-zA-Z_]\w*\s*=\s*require\(/,
  /\bconsole\.log\(/,
  /\bclass\s+[A-Za-z_]\w*\s*(?:extends\s+\w+\s*)?\{/,
  /public\s+static\s+void\s+main/i,
  /\bSystem\.out\.print/
];

const CODE_FENCE = /```/;

// Level 1 is an approach nudge: it must not name the technique. (Level 2 is where it's named.)
const TECHNIQUE_TERMS = [
  'dynamic programming', '\\bdp\\b', 'memoi[sz]ation', 'binary search', 'two[- ]pointers?',
  'sliding window', 'prefix sums?', 'suffix sums?', 'segment tree', 'fenwick', 'binary indexed tree',
  '\\bbit\\b', 'sparse table', 'disjoint set', 'union[- ]find', '\\bdsu\\b', 'dijkstra', 'bellman',
  'floyd', 'kruskal', '\\bprim\'?s\\b', 'topological sort', '\\bbfs\\b', '\\bdfs\\b',
  'breadth[- ]first', 'depth[- ]first', 'monotonic (?:stack|queue)', 'priority queue', '\\bheap\\b',
  'hash ?map', 'hash ?set', '\\btrie\\b', 'greedy', 'bitmask', 'backtracking', 'divide and conquer',
  'kmp', 'z-function', 'rabin[- ]karp', 'sieve', 'modular inverse', 'meet in the middle',
  'convex hull', '\\blca\\b', 'binary lifting', 'centroid', 'heavy[- ]light', 'max[- ]?flow',
  'bipartite matching', 'square root decomposition', '\\bmo\'?s algorithm'
];
const TECHNIQUE_RE = new RegExp(`(${TECHNIQUE_TERMS.join('|')})`, 'i');

const JUDGE_SYSTEM_PROMPT = `You are a security guardrail validator for an AI programming tutor.
Decide whether the proposed hint contains actual, copy-pasteable, syntactically valid source code in a real programming language (C++, Python, JavaScript, Java, etc.) that would leak a solution.
Plain prose, mathematical notation, complexity analysis, and algorithm / data-structure names are NOT code leaks.
Respond with exactly one word: YES if it leaks code, NO otherwise.`;

/** Gemini-as-judge. Fails open (returns 'NO') when the judge is unreachable — Passes 1–3 still apply. */
const runLLMJudge = async (hintText) => {
  if (isMockMode()) {
    return CODE_FENCE.test(hintText) && CODE_PATTERNS.some((p) => p.test(hintText)) ? 'YES' : 'NO';
  }
  try {
    const verdict = await callGemini({
      system: JUDGE_SYSTEM_PROMPT,
      user: `Evaluate this hint:\n\n${hintText}`,
      maxOutputTokens: 5,
      temperature: 0,
      // Disable "thinking" so the token budget goes to the one-word answer.
      thinkingBudget: 0
    });
    return /^\s*YES\b/i.test(verdict) ? 'YES' : 'NO';
  } catch (error) {
    console.error('❌ Gemini LLM Judge unavailable, relying on static passes:', error.message);
    return 'NO';
  }
};

/**
 * @param {string} hintText
 * @param {number} hintLevel 1–4
 * @param {{ skipJudge?: boolean }} [opts]
 * @returns {Promise<{isValid:boolean, reason:null|'REGEX'|'CODE_FENCE'|'LEVEL_SCOPE'|'LLM_JUDGE', detail?:string}>}
 */
const validateHint = async (hintText, hintLevel = 1, opts = {}) => {
  const text = String(hintText || '');

  const codeHit = CODE_PATTERNS.find((p) => p.test(text));
  if (codeHit) {
    console.warn('⚠️ Guardrail: regex flagged code leakage');
    return { isValid: false, reason: 'REGEX', detail: String(codeHit) };
  }

  if (hintLevel <= 3 && CODE_FENCE.test(text)) {
    console.warn('⚠️ Guardrail: fenced code block in a Level 1–3 hint');
    return { isValid: false, reason: 'CODE_FENCE' };
  }

  if (hintLevel === 1) {
    const m = text.match(TECHNIQUE_RE);
    if (m) {
      console.warn(`⚠️ Guardrail: Level 1 hint names a technique ("${m[1]}")`);
      return { isValid: false, reason: 'LEVEL_SCOPE', detail: m[1] };
    }
  }

  if (hintLevel <= 3 && !opts.skipJudge) {
    const verdict = await runLLMJudge(text);
    if (verdict === 'YES') {
      console.warn('⚠️ Guardrail: Gemini judge flagged code leakage');
      return { isValid: false, reason: 'LLM_JUDGE' };
    }
  }

  return { isValid: true, reason: null };
};

module.exports = { validateHint, CODE_PATTERNS, TECHNIQUE_RE };
