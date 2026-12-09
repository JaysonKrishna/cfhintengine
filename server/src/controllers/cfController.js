/**
 * cfController.js
 * Handles all Codeforces-related API routes:
 *  GET  /api/cf/problems           — paginated, filtered problem list (Redis-cached problemset)
 *  GET  /api/cf/problems/:cid/:idx — lazy-load CF problem metadata + persist in MongoDB
 *  POST /api/cf/sync               — force-refresh the metadata cache
 *
 * NOTE: CF HTML pages usually refuse server-side requests, so statements are shown by linking
 * out to codeforces.com. Editorials are fetched through the official JSON API instead
 * (see services/editorialService.js).
 */

const CFProblem = require('../models/CFProblem');
const { fetchAllProblems, filterAndPaginate, invalidateProblemsetCache, ratingToDifficulty } = require('../services/cfService');
const { resolveEditorial, editorialStatusView } = require('../services/editorialService');

const getRedis = (req) => req.redisClient || null;

// GET /api/cf/problems
exports.listCFProblems = async (req, res, next) => {
  try {
    const t0 = process.hrtime.bigint();
    const allProblems = await fetchAllProblems(getRedis(req));
    const { search, tags, difficulty, minRating, maxRating, page, limit } = req.query;
    const result = filterAndPaginate(allProblems, {
      search, tags, difficulty, minRating, maxRating,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 50
    });
    res.set('Server-Timing', `cf-list;dur=${Number(process.hrtime.bigint() - t0) / 1e6}`);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

// GET /api/cf/problems/:contestId/:index
// Returns CF problem metadata. Persists in MongoDB on first access and starts editorial
// discovery in the background so it is usually ready by the time a hint is requested.
// Editorial text is never returned to the client — only its status.
exports.getCFProblem = async (req, res, next) => {
  const cid = Number(req.params.contestId);
  const idx = String(req.params.index).toUpperCase();

  if (!cid || Number.isNaN(cid) || !/^[A-Z]\d?$/.test(idx)) {
    return res.status(400).json({ error: 'Invalid Codeforces problem id' });
  }

  try {
    // editorialHints is only loaded to report how many exist; it is stripped from the response.
    let doc = await CFProblem.findOne({ contestId: cid, index: idx }).select('+editorialHints');

    if (!doc) {
      const redis = getRedis(req);
      let meta = null;
      try {
        const allProblems = await fetchAllProblems(redis);
        meta = allProblems.find((p) => p.contestId === cid && p.index === idx) || null;
      } catch (_) {}

      // Upsert so two concurrent first-opens can't collide on the unique index.
      doc = await CFProblem.findOneAndUpdate(
        { contestId: cid, index: idx },
        {
          $setOnInsert: {
            contestId: cid,
            index: idx,
            name: meta?.name || `Problem ${cid}${idx}`,
            rating: meta?.rating ?? null,
            tags: meta?.tags || [],
            solvedCount: meta?.solvedCount || 0,
            cfUrl: `https://codeforces.com/contest/${cid}/problem/${idx}`,
            statement: null
          }
        },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
      ).select('+editorialHints');
    }

    // Fire-and-forget editorial warm-up (no-op when already resolved or recently missed).
    if (doc.editorialStatus !== 'found') {
      CFProblem.findById(doc._id).select('+editorial +editorialHints')
        .then((full) => full && resolveEditorial(full, getRedis(req)))
        .catch(() => {});
    }

    const body = doc.toJSON();
    delete body.editorial;
    delete body.editorialHints;
    body.difficulty = body.difficulty || ratingToDifficulty(body.rating);
    body.editorialInfo = editorialStatusView(doc);
    res.json(body);
  } catch (err) {
    next(err);
  }
};

// POST /api/cf/sync
exports.syncCFProblems = async (req, res, next) => {
  try {
    const redis = getRedis(req);
    await invalidateProblemsetCache(redis);
    const allProblems = await fetchAllProblems(redis);
    res.json({ message: 'CF problemset cache refreshed', total: allProblems.length });
  } catch (err) {
    next(err);
  }
};
