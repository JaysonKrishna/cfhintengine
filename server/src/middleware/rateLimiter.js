const IORedis = require('ioredis');
const env = require('../config/env');

const redisClient = new IORedis(env.REDIS_URL);
redisClient.on('error', (err) => console.error('❌ Redis client error:', err.message));

const HINT_COOLDOWN_SECONDS = 180; // 3 minutes between hint unlocks per user per problem

/**
 * Per-user, per-problem cooldown. Uses an atomic `SET key 1 NX EX ttl` so two concurrent
 * requests can't both slip through (the old TTL-then-SET pair had that race).
 * The key is exposed as req.rateLimitKey so controllers can release it when no hint was issued.
 *
 * @param {(req) => string} keyFn  builds the problem part of the key
 */
const createHintRateLimiter = (keyFn) => async (req, res, next) => {
  const redisKey = `rate-limit:hints:${req.user._id.toString()}:${keyFn(req)}`;
  try {
    const acquired = await redisClient.set(redisKey, '1', 'EX', HINT_COOLDOWN_SECONDS, 'NX');
    if (!acquired) {
      const ttl = await redisClient.ttl(redisKey);
      return res.status(429).json({
        error: `Rate limit exceeded. You can request another hint in ${Math.max(ttl, 1)} seconds.`,
        retryAfterSeconds: Math.max(ttl, 1)
      });
    }
    req.rateLimitKey = redisKey;
    next();
  } catch (error) {
    console.error('❌ Redis Rate Limiter Error:', error.message);
    // Graceful degradation: let request pass if Redis is down
    next();
  }
};

/** Release the cooldown (used when the request did not end up issuing a hint). */
const releaseHintRateLimit = async (req) => {
  if (!req.rateLimitKey) return;
  try { await redisClient.del(req.rateLimitKey); } catch (_) {}
};

const hintRateLimiter = createHintRateLimiter((req) => req.params.id);
const cfHintRateLimiter = createHintRateLimiter(
  (req) => `cf:${Number(req.params.contestId)}:${String(req.params.index).toUpperCase()}`
);

module.exports = {
  hintRateLimiter,
  cfHintRateLimiter,
  releaseHintRateLimit,
  createHintRateLimiter,
  HINT_COOLDOWN_SECONDS,
  redisClient
};
