require('./_env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { validateHint } = require('../src/services/guardrail');

const leaks = [
  '#include <bits/stdc++.h>\nint main() { return 0; }',
  'Just do: for (int i = 0; i < n; i++) ans += a[i];',
  'def solve(n):\n    return n * 2',
  'import sys\ninput = sys.stdin.readline',
  'cout << ans << endl;',
  'vector<int> dp(n + 1);',
  'public static void main(String[] args)',
  'function solve(a) { return a; }'
];

for (const [i, text] of leaks.entries()) {
  test(`blocks real code at every level (#${i})`, async () => {
    for (const level of [1, 2, 3, 4]) {
      const r = await validateHint(text, level);
      assert.equal(r.isValid, false, `level ${level} should block: ${text}`);
    }
  });
}

test('blocks fenced blocks in Levels 1-3 but allows fenced-free L4 pseudocode', async () => {
  assert.equal((await validateHint('Try this:\n```\nloop over items\n```', 2)).reason, 'CODE_FENCE');
  const pseudo = '1. Sort the pairs by start.\n2. For each pair, if it overlaps the current block, extend it.\n3. Otherwise start a new block and count it.';
  assert.equal((await validateHint(pseudo, 4)).isValid, true);
});

test('Level 1 must not name the technique; Level 2 may', async () => {
  const t = 'This is a classic binary search on the answer.';
  const l1 = await validateHint(t, 1);
  assert.equal(l1.isValid, false);
  assert.equal(l1.reason, 'LEVEL_SCOPE');
  assert.equal((await validateHint(t, 2)).isValid, true);
});

test('plain conceptual prose passes', async () => {
  const r = await validateHint('Think about what changes when you fix one endpoint and vary the other. Does the answer only ever grow?', 1);
  assert.equal(r.isValid, true);
});

test('math and complexity notation is not flagged', async () => {
  const r = await validateHint('The parity of $k$ never changes, so the total work is O(n log n) when you process values in sorted order.', 3);
  assert.equal(r.isValid, true);
});
