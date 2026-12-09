require('./_env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { generateHint } = require('../src/services/hintEngine');
const { validateHint } = require('../src/services/guardrail');

const problem = { name: 'Balanced Lights', tags: ['math'], contestId: 9001, index: 'A' };
const editorial = {
  text: 'Every operation toggles exactly two lamps, so the parity of $k$ never changes. If $k$ is odd the answer is NO. We pair lamps greedily from left to right. This runs in $O(n)$ per test.',
  hints: ['What happens to the parity of the number of lit lamps after one operation?', 'Pair lamps greedily from left to right.']
};

test('editorial author hints have priority for Levels 1 and 2', async () => {
  const h1 = await generateHint({ problem, level: 1, editorial });
  assert.equal(h1.source, 'editorial');
  assert.match(h1.text, /^Level 1 \(Approach Nudge\): What happens to the parity/);
  const h2 = await generateHint({ problem, level: 2, editorial });
  assert.equal(h2.source, 'editorial');
  assert.match(h2.text, /greedily/);
});

test('Levels 3/4 are derived from the editorial when the LLM is unavailable', async () => {
  const h3 = await generateHint({ problem, level: 3, editorial, code: 'int x;', language: 'cpp' });
  assert.equal(h3.source, 'editorial');
  assert.match(h3.text, /parity/);
  const h4 = await generateHint({ problem, level: 4, editorial });
  assert.equal(h4.source, 'editorial');
  assert.match(h4.text, /1\. Every operation toggles/);
  assert.equal((await validateHint(h4.text, 4)).isValid, true);
});

test('on a guardrail retry, Level 1 skips an author hint that named the technique', async () => {
  const ed = { text: editorial.text, hints: ['Use binary search on the answer.'] };
  const first = await generateHint({ problem, level: 1, editorial: ed });
  assert.equal((await validateHint(first.text, 1)).reason, 'LEVEL_SCOPE');
  const retry = await generateHint({ problem, level: 1, editorial: ed, attempt: 1, lastRejection: 'LEVEL_SCOPE' });
  assert.equal((await validateHint(retry.text, 1)).isValid, true);
});

test('no editorial → LLM path (canned fallback offline)', async () => {
  const h = await generateHint({ problem, level: 1, editorial: null });
  assert.equal(h.source, 'fallback');
  assert.equal((await validateHint(h.text, 1)).isValid, true);
});
