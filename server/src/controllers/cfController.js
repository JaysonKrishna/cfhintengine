/**
 * cfController.js
 * Handles all Codeforces-related API routes:
 *  GET  /api/cf/problems           — paginated, filtered problem list
 *  GET  /api/cf/problems/:cid/:idx — lazy-load CF problem metadata + store in MongoDB
 *  POST /api/cf/sync               — force-refresh the metadata cache
 *
 * NOTE: CF HTML pages return HTTP 403 to server-side requests (Cloudflare protection).
 * Problem statements are displayed client-side via embedded iframe pointing to codeforces.com.
 * The hint engine works from CF metadata (name, tags, rating) + user code snapshot.
 */

const CFProblem = require('../models/CFProblem');
const { fetchAllProblems, filterAndPaginate } = require('../services/cfService');

const getRedis = (req) => req.redisClient || null;

// ---------------------------------------------------------------------------
// GET /api/cf/problems
// ---------------------------------------------------------------------------
exports.listCFProblems = async (req, res, next) => {
  try {
    const redis = getRedis(req);
    const allProblems = await fetchAllProblems(redis);
    const { search, tags, difficulty, minRating, maxRating, page, limit } = req.query;
    const result = filterAndPaginate(allProblems, {
      search, tags, difficulty, minRating, maxRating,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 50
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
};

// ---------------------------------------------------------------------------
// GET /api/cf/problems/:contestId/:index
// Returns CF problem metadata. Persists in MongoDB on first access so subsequent
// requests are served from DB (no CF API call needed after first open).
// Statement is NOT stored — it is displayed client-side via iframe.
// ---------------------------------------------------------------------------
exports.getCFProblem = async (req, res, next) => {
  const { contestId, index } = req.params;
  const cid = Number(contestId);
  const idx = index.toUpperCase();

  if (!cid || isNaN(cid)) {
    return res.status(400).json({ error: 'contestId must be a number' });
  }

  try {
    // 1. Try MongoDB first (already persisted from a prior view)
    let doc = await CFProblem.findOne({ contestId: cid, index: idx });

    if (!doc) {
      // 2. Pull fresh metadata from CF API (via cache)
      const redis = getRedis(req);
      let name = `Problem ${cid}${idx}`;
      let rating = null;
      let tags = [];
      let solvedCount = 0;

      try {
        const allProblems = await fetchAllProblems(redis);
        const meta = allProblems.find((p) => p.contestId === cid && p.index === idx);
        if (meta) {
          name = meta.name;
          rating = meta.rating;
          tags = meta.tags;
          solvedCount = meta.solvedCount;
        }
      } catch (_) {}

      // 3. Persist to MongoDB so future requests are instant
      doc = await CFProblem.create({
        contestId: cid,
        index: idx,
        name,
        rating,
        tags,
        solvedCount,
        cfUrl: `https://codeforces.com/contest/${cid}/problem/${idx}`,
        statement: null,          // displayed via iframe on the client
        statementFetchedAt: new Date()
      });
    }

    res.json(doc);
  } catch (err) {
    next(err);
  }
};

// ---------------------------------------------------------------------------
// POST /api/cf/sync
// ---------------------------------------------------------------------------
exports.syncCFProblems = async (req, res, next) => {
  try {
    const redis = getRedis(req);
    if (redis) await redis.del('cf:problemset:all');
    const allProblems = await fetchAllProblems(redis);
    res.json({ message: 'CF problemset cache refreshed', total: allProblems.length });
  } catch (err) {
    next(err);
  }
};

