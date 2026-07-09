const IORedis = require('ioredis');
const env = require('../config/env');

const redisClient = new IORedis(env.REDIS_URL);

const hintRateLimiter = async (req, res, next) => {
  try {
    const userId = req.user._id.toString();
    const problemId = req.params.id;
    const redisKey = `rate-limit:hints:${userId}:${problemId}`;

    const ttl = await redisClient.ttl(redisKey);
    if (ttl > 0) {
      return res.status(429).json({
        error: `Rate limit exceeded. You can request another hint in ${ttl} seconds.`
      });
    }

    // Set rate limit for 3 minutes (180 seconds)
    await redisClient.set(redisKey, '1', 'EX', 180);
    
    // Attach key and client to req object so they can be managed downstream (e.g. deleted on failure)
    req.rateLimitKey = redisKey;
    req.redisClient = redisClient;

    next();
  } catch (error) {
    console.error('❌ Redis Rate Limiter Error:', error);
    // Graceful degradation: let request pass if Redis is down
    next();
  }
};

module.exports = {
  hintRateLimiter,
  redisClient
};
