/**
 * cfService.js
 * Fetches Codeforces problem metadata from the public API.
 * Results are cached in Redis for CF_CACHE_TTL_SECONDS to stay within CF rate limits.
 *
 * CF API rate limit: 5 req/s. The full problemset is a single call so this is safe.
 */

const CF_API_BASE = 'https://codeforces.com/api';
const CF_CACHE_KEY = 'cf:problemset:all';
const CF_CACHE_TTL_SECONDS = 300; // 5 minutes

/**
 * Maps CF rating → difficulty label used throughout the platform.
 */
const ratingToDifficulty = (rating) => {
  if (!rating) return 'Unrated';
  if (rating <= 1200) return 'Easy';
  if (rating <= 1900) return 'Medium';
  return 'Hard';
};

/**
 * Fetch the full CF problemset from the API or Redis cache.
 * Returns normalized problem objects with difficulty added.
 *
 * @param {import('ioredis').Redis} redis
 * @returns {Promise<Array>}
 */
const fetchAllProblems = async (redis) => {
  // 1. Try cache first
  if (redis) {
    try {
      const cached = await redis.get(CF_CACHE_KEY);
      if (cached) {
        return JSON.parse(cached);
      }
    } catch (cacheErr) {
      console.warn('⚠️ CF cache read failed, falling through to API:', cacheErr.message);
    }
  }

  // 2. Fetch from CF API
  const url = `${CF_API_BASE}/problemset.problems`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'cf-hint-engine/1.0' },
    signal: AbortSignal.timeout(15000)
  });

  if (!res.ok) {
    throw new Error(`CF API responded with HTTP ${res.status}`);
  }

  const data = await res.json();

  if (data.status !== 'OK') {
    throw new Error(`CF API returned status: ${data.status} — ${data.comment || 'unknown error'}`);
  }

  const { problems, problemStatistics } = data.result;

  // Build a solvedCount lookup from problemStatistics
  const statsMap = new Map();
  for (const stat of problemStatistics) {
    statsMap.set(`${stat.contestId}::${stat.index}`, stat.solvedCount || 0);
  }

  // Normalize
  const normalized = problems.map((p) => ({
    contestId: p.contestId,
    index: p.index,
    name: p.name,
    rating: p.rating || null,
    tags: p.tags || [],
    solvedCount: statsMap.get(`${p.contestId}::${p.index}`) || 0,
    difficulty: ratingToDifficulty(p.rating),
    cfUrl: `https://codeforces.com/contest/${p.contestId}/problem/${p.index}`
  }));

  // 3. Store in Redis
  if (redis) {
    try {
      await redis.set(CF_CACHE_KEY, JSON.stringify(normalized), 'EX', CF_CACHE_TTL_SECONDS);
    } catch (cacheErr) {
      console.warn('⚠️ CF cache write failed:', cacheErr.message);
    }
  }

  return normalized;
};

/**
 * Filter and paginate a problem list.
 *
 * @param {Array}  problems     - Full normalized problem array
 * @param {object} opts
 * @param {string} opts.search  - Search term against name
 * @param {string} opts.tags    - Comma-separated tag filter
 * @param {string} opts.difficulty - 'Easy'|'Medium'|'Hard'|'Unrated'
 * @param {number} opts.minRating
 * @param {number} opts.maxRating
 * @param {number} opts.page    - 1-indexed
 * @param {number} opts.limit
 */
const filterAndPaginate = (problems, opts = {}) => {
  const search = opts.search && opts.search !== 'undefined' && opts.search !== 'null' ? opts.search : '';
  const tags = opts.tags && opts.tags !== 'undefined' && opts.tags !== 'null' ? opts.tags : '';
  const difficulty = opts.difficulty && opts.difficulty !== 'undefined' && opts.difficulty !== 'null' ? opts.difficulty : '';
  const minRating = opts.minRating && opts.minRating !== 'undefined' && opts.minRating !== 'null' ? opts.minRating : null;
  const maxRating = opts.maxRating && opts.maxRating !== 'undefined' && opts.maxRating !== 'null' ? opts.maxRating : null;
  const page = opts.page || 1;
  const limit = opts.limit || 50;

  let filtered = problems;

  if (search) {
    const lc = search.toLowerCase().trim();
    const cleanSearch = lc.replace(/^#/, '').replace(/\s+/g, '');
    filtered = filtered.filter((p) => {
      const problemIdStr = `${p.contestId}${p.index}`.toLowerCase();
      return (
        p.name.toLowerCase().includes(lc) ||
        problemIdStr.includes(lc) ||
        (cleanSearch && problemIdStr.includes(cleanSearch))
      );
    });
  }

  if (tags) {
    const tagList = tags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean);
    if (tagList.length > 0) {
      filtered = filtered.filter((p) =>
        tagList.every((t) => p.tags.some((pt) => pt.toLowerCase().includes(t)))
      );
    }
  }

  if (difficulty) {
    filtered = filtered.filter((p) => p.difficulty === difficulty);
  }

  if (minRating) {
    filtered = filtered.filter((p) => p.rating && p.rating >= Number(minRating));
  }

  if (maxRating) {
    filtered = filtered.filter((p) => p.rating && p.rating <= Number(maxRating));
  }

  const total = filtered.length;
  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.min(100, Math.max(1, Number(limit)));
  const start = (pageNum - 1) * limitNum;
  const slice = filtered.slice(start, start + limitNum);

  return {
    problems: slice,
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(total / limitNum)
  };
};

module.exports = { fetchAllProblems, filterAndPaginate, ratingToDifficulty };
