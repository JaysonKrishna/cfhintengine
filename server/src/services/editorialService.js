/**
 * editorialService.js
 * Finds, fetches, parses and caches the official editorial for a Codeforces problem.
 *
 * Codeforces HTML pages are often behind a bot challenge for server-side requests, but the
 * official JSON API (`/api/blogEntry.view`, `/api/recentActions`) is not. So:
 *
 *   1. Editorial blog id comes from (in order):
 *        a. a link the user attached (POST /api/cf/problems/:cid/:idx/editorial)
 *        b. the contest page's "Tutorial"/"Editorial" link, when the page is reachable
 *        c. recent editorial blog posts from the `recentActions` API that link to this contest
 *   2. The blog content is fetched through `blogEntry.view` (official API).
 *   3. `editorialParser` slices out this problem's section and strips all code.
 *   4. The result is persisted on the CFProblem document so each editorial is fetched once.
 *
 * If nothing usable is found, callers fall back to LLM-only hints.
 */

const {
  parseEditorialForProblem,
  parseBlogEntryId,
  blogCoversContest
} = require('./editorialParser');

const CF_BASE = 'https://codeforces.com';
const CF_API = `${CF_BASE}/api`;
const USER_AGENT = 'cf-hint-engine/1.0 (educational)';
const FETCH_TIMEOUT_MS = 10000;
const CF_API_MIN_GAP_MS = 2000; // Codeforces API guideline: at most one call every 2 seconds

const BLOG_CACHE_TTL = 7 * 24 * 3600;      // editorial posts rarely change
const CONTEST_HIT_TTL = 7 * 24 * 3600;
const CONTEST_MISS_TTL = 12 * 3600;          // retry discovery twice a day
const NOT_FOUND_RETRY_MS = 24 * 3600 * 1000; // per-problem retry window

// ---------------------------------------------------------------------------
// Throttled access to the official CF API (one call every 2s, process-wide)
// ---------------------------------------------------------------------------
let apiChain = Promise.resolve();
let lastApiCallAt = 0;

const cfApi = (method, params = {}) => {
  const run = async () => {
    const wait = lastApiCallAt + CF_API_MIN_GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastApiCallAt = Date.now();

    const qs = new URLSearchParams(params).toString();
    const res = await fetch(`${CF_API}/${method}${qs ? `?${qs}` : ''}`, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
    });
    const data = await res.json().catch(() => null);
    if (!data || data.status !== 'OK') {
      throw new Error(`CF API ${method} failed: ${data?.comment || `HTTP ${res.status}`}`);
    }
    return data.result;
  };
  const p = apiChain.then(run, run);
  apiChain = p.catch(() => {});
  return p;
};

const cacheGet = async (redis, key) => {
  if (!redis) return null;
  try { return await redis.get(key); } catch (_) { return null; }
};
const cacheSet = async (redis, key, value, ttl) => {
  if (!redis) return;
  try { await redis.set(key, value, 'EX', ttl); } catch (_) {}
};

// ---------------------------------------------------------------------------
// Blog posts
// ---------------------------------------------------------------------------
const getBlogEntry = async (blogId, redis) => {
  const key = `cf:blog:${blogId}`;
  const cached = await cacheGet(redis, key);
  if (cached) return JSON.parse(cached);

  const result = await cfApi('blogEntry.view', { blogEntryId: blogId });
  const entry = { id: result.id, title: result.title || '', content: result.content || '' };
  await cacheSet(redis, key, JSON.stringify(entry), BLOG_CACHE_TTL);
  return entry;
};

// ---------------------------------------------------------------------------
// Editorial discovery
// ---------------------------------------------------------------------------
const EDITORIAL_TITLE = /(editorial|tutorial|analysis|разбор)/i;

/** Contest page "Contest materials" link. Plain request; skipped when the page is not served. */
const discoverFromContestPage = async (contestId) => {
  try {
    const res = await fetch(`${CF_BASE}/contest/${contestId}`, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
    });
    if (!res.ok) return null;
    const html = await res.text();
    const re = /<a\b[^>]*href="([^"]*\/blog\/entry\/(\d+)[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = re.exec(html)) !== null) {
      if (EDITORIAL_TITLE.test(m[3].replace(/<[^>]+>/g, ''))) return Number(m[2]);
    }
  } catch (_) {}
  return null;
};

/** Recent editorial posts from the official API that link to this contest's problems. */
const discoverFromRecentActions = async (contestId, redis) => {
  try {
    const actions = await cfApi('recentActions', { maxCount: 100 });
    const candidates = [];
    const seen = new Set();
    for (const a of actions) {
      const b = a.blogEntry;
      if (!b || seen.has(b.id)) continue;
      seen.add(b.id);
      if (EDITORIAL_TITLE.test((b.title || '').replace(/<[^>]+>/g, ''))) candidates.push(b.id);
    }
    for (const id of candidates.slice(0, 5)) {
      const entry = await getBlogEntry(id, redis);
      if (blogCoversContest(entry.content, contestId)) return id;
    }
  } catch (err) {
    console.warn(`⚠️ recentActions editorial discovery failed: ${err.message}`);
  }
  return null;
};

const discoverEditorialBlogId = async (contestId, redis) => {
  const key = `cf:editorial:contest:${contestId}`;
  const cached = await cacheGet(redis, key);
  if (cached === 'none') return null;
  if (cached) return Number(cached);

  const id = (await discoverFromContestPage(contestId)) || (await discoverFromRecentActions(contestId, redis));
  await cacheSet(redis, key, id ? String(id) : 'none', id ? CONTEST_HIT_TTL : CONTEST_MISS_TTL);
  return id;
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------
const toContext = (doc) =>
  doc.editorialStatus === 'found' && (doc.editorial || (doc.editorialHints || []).length)
    ? { text: doc.editorial || '', hints: doc.editorialHints || [], url: doc.editorialUrl || null }
    : null;

const applyBlog = async (doc, blogId, redis) => {
  const entry = await getBlogEntry(blogId, redis);
  const parsed = parseEditorialForProblem(entry.content, {
    contestId: doc.contestId,
    index: doc.index,
    name: doc.name
  });
  doc.editorialBlogId = blogId;
  doc.editorialUrl = `${CF_BASE}/blog/entry/${blogId}`;
  doc.editorial = parsed ? parsed.text : null;
  doc.editorialHints = parsed ? parsed.hints : [];
  doc.editorialStatus = parsed ? 'found' : 'no_prose';
  doc.editorialFetchedAt = new Date();
  return entry;
};

const inFlight = new Map();

/**
 * Resolve (and persist) the editorial context for a CFProblem document.
 * Never throws: on any failure it returns null so hints fall back to the LLM.
 *
 * @returns {Promise<{text:string,hints:string[],url:string|null}|null>}
 */
const resolveEditorial = async (doc, redis, { force = false } = {}) => {
  if (!doc) return null;
  if (!force) {
    if (doc.editorialStatus === 'found') return toContext(doc);
    const fresh = doc.editorialFetchedAt && Date.now() - new Date(doc.editorialFetchedAt).getTime() < NOT_FOUND_RETRY_MS;
    if (doc.editorialStatus && fresh) return null;
  }

  const key = `${doc.contestId}:${doc.index}`;
  if (inFlight.has(key)) return inFlight.get(key);

  const job = (async () => {
    try {
      const blogId = doc.editorialBlogId || (await discoverEditorialBlogId(doc.contestId, redis));
      if (!blogId) {
        doc.editorialStatus = 'not_found';
        doc.editorialFetchedAt = new Date();
      } else {
        await applyBlog(doc, blogId, redis);
      }
    } catch (err) {
      console.warn(`⚠️ Editorial resolution failed for ${key}: ${err.message}`);
      doc.editorialStatus = 'error';
      doc.editorialFetchedAt = new Date();
    }
    try { await doc.save(); } catch (err) { console.warn(`⚠️ Could not persist editorial for ${key}: ${err.message}`); }
    return toContext(doc);
  })();

  inFlight.set(key, job);
  try { return await job; } finally { inFlight.delete(key); }
};

/**
 * Attach an editorial from a user-provided Codeforces blog URL (or numeric id).
 * Verifies the post actually covers this problem before trusting it.
 */
const attachEditorialFromUrl = async (doc, url, redis) => {
  const blogId = parseBlogEntryId(url);
  if (!blogId) {
    const err = new Error('Provide a Codeforces blog link like https://codeforces.com/blog/entry/12345');
    err.status = 400;
    throw err;
  }

  const entry = await getBlogEntry(blogId, redis);
  const mentionsProblem =
    blogCoversContest(entry.content, doc.contestId) ||
    (doc.name && entry.content.toLowerCase().includes(doc.name.toLowerCase()));
  if (!mentionsProblem) {
    const err = new Error('That blog post does not appear to cover this problem.');
    err.status = 422;
    throw err;
  }

  await applyBlog(doc, blogId, redis);
  await doc.save();
  return toContext(doc);
};

/** Public, leak-free view of the editorial state for the client. */
const editorialStatusView = (doc) => ({
  status: doc.editorialStatus || 'pending',
  url: doc.editorialUrl || null,
  authorHints: (doc.editorialHints || []).length
});

module.exports = {
  resolveEditorial,
  attachEditorialFromUrl,
  editorialStatusView,
  discoverEditorialBlogId,
  getBlogEntry
};
