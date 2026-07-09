const { Queue } = require('bullmq');
const IORedis = require('ioredis');
const env = require('../config/env');

// Connect to Redis. Note that maxRetriesPerRequest: null is required by BullMQ.
const redisConnection = new IORedis(env.REDIS_URL, {
  maxRetriesPerRequest: null
});

const submissionQueue = new Queue('submissions', {
  connection: redisConnection
});

const enqueueSubmission = async (jobData) => {
  // jobData contains: { userId, problemId, code, language, submissionId }
  await submissionQueue.add('execute-submission', jobData, {
    removeOnComplete: true,
    removeOnFail: true
  });
};

module.exports = {
  submissionQueue,
  enqueueSubmission
};
