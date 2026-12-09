const test = require('node:test');
const assert = require('node:assert/strict');
const p = require('../src/services/editorialParser');
const { editorialHtml } = require('./fixtures');

test('extracts author hints in order and code-free tutorial prose for one problem', () => {
  const r = p.parseEditorialForProblem(editorialHtml, { contestId: 9001, index: 'A' });
  assert.ok(r);
  assert.equal(r.hints.length, 2);
  assert.match(r.hints[0], /parity/);
  assert.match(r.hints[1], /prefix sum/);
  assert.match(r.text, /parity of \$k\$ never changes/);
  // nothing from other problems, polls, or code
  assert.doesNotMatch(r.text, /Tree Paths|lowest common ancestor/);
  assert.doesNotMatch(r.text, /#include|cin|int main|Good \/ Bad|800/);
});

test('works with <h3> headers and strips inline code blocks', () => {
  const r = p.parseEditorialForProblem(editorialHtml, { contestId: 9001, index: 'B' });
  assert.ok(r);
  assert.equal(r.hints.length, 0);
  assert.match(r.text, /lowest common ancestor/);
  assert.doesNotMatch(r.text, /def solve/);
});

test('code-only / "Tutorial is loading" sections count as unavailable (→ LLM fallback)', () => {
  assert.equal(p.parseEditorialForProblem(editorialHtml, { contestId: 9001, index: 'C' }), null);
});

test('unknown problem returns null', () => {
  assert.equal(p.parseEditorialForProblem(editorialHtml, { contestId: 9001, index: 'Z' }), null);
  assert.equal(p.parseEditorialForProblem('', { contestId: 1, index: 'A' }), null);
});

test('falls back to matching by problem name (combined Div1/Div2 editorials)', () => {
  const r = p.parseEditorialForProblem(editorialHtml, { contestId: 9002, index: 'D', name: 'Tree Paths' });
  assert.ok(r);
  assert.match(r.text, /lowest common ancestor/);
});

test('parseBlogEntryId accepts URLs and raw ids only', () => {
  assert.equal(p.parseBlogEntryId('https://codeforces.com/blog/entry/82142'), 82142);
  assert.equal(p.parseBlogEntryId('codeforces.com/blog/entry/155197?locale=en'), 155197);
  assert.equal(p.parseBlogEntryId('82142'), 82142);
  assert.equal(p.parseBlogEntryId('https://evil.example/blog/entry/1'), null);
  assert.equal(p.parseBlogEntryId(''), null);
});

test('blogCoversContest', () => {
  assert.equal(p.blogCoversContest(editorialHtml, 9001), true);
  assert.equal(p.blogCoversContest(editorialHtml, 1234), false);
});
