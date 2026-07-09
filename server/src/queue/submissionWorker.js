const { Worker } = require('bullmq');
const IORedis = require('ioredis');
const mongoose = require('mongoose');
const env = require('../config/env');
const Submission = require('../models/Submission');
const Problem = require('../models/Problem');
const judgeRunner = require('../../../judge/runner');

const redisConnection = new IORedis(env.REDIS_URL, {
  maxRetriesPerRequest: null
});

const worker = new Worker(
  'submissions',
  async (job) => {
    const { submissionId } = job.data;
    console.log(`👷 Processing submission ${submissionId}`);

    const submission = await Submission.findById(submissionId);
    if (!submission) {
      console.error(`❌ Submission not found: ${submissionId}`);
      return;
    }

    const problem = await Problem.findById(submission.problemId);
    if (!problem) {
      console.error(`❌ Problem not found: ${submission.problemId}`);
      submission.verdict = 'RE';
      submission.error = 'Problem data missing or deleted';
      await submission.save();
      return;
    }

    try {
      // Execute the code using the isolated Docker runner
      const result = await judgeRunner.execute(
        submission.code,
        submission.language,
        problem.testCases,
        problem.constraints
      );

      // Save execution results
      submission.verdict = result.verdict;
      submission.runtimeMs = result.runtimeMs || 0;
      submission.memoryMb = result.memoryMb || 0;
      submission.error = result.error || null;
      await submission.save();

      if (result.verdict === 'AC') {
        const HintRequest = require('../models/HintRequest');
        await HintRequest.updateMany(
          { userId: submission.userId, problemId: submission.problemId },
          { $set: { solvedAfterHint: true } }
        );
        console.log(`💡 Marked previous hint requests for problem ${submission.problemId} and user ${submission.userId} as solvedAfterHint = true`);

        const { updateUserStatsOnAC } = require('../controllers/analyticsController');
        await updateUserStatsOnAC(submission.userId, submission.problemId);
      }

      console.log(`✅ Submission ${submissionId} resolved with verdict: ${result.verdict}`);
    } catch (err) {
      console.error(`❌ Worker error processing submission ${submissionId}:`, err);
      submission.verdict = 'RE';
      submission.error = err.message || 'Worker internal execution error';
      await submission.save();
    }
  },
  {
    connection: redisConnection,
    concurrency: 2 // Set explicit concurrency
  }
);

worker.on('failed', (job, err) => {
  console.error(`❌ Job ${job?.id} failed:`, err);
});

module.exports = worker;
