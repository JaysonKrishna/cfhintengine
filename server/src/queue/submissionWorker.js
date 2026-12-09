const { Worker } = require('bullmq');
const IORedis = require('ioredis');
const env = require('../config/env');
const Submission = require('../models/Submission');
const Problem = require('../models/Problem');
const HintRequest = require('../models/HintRequest');
const { updateUserStatsOnAC } = require('../controllers/analyticsController');
const judgeRunner = require('../../../judge/runner');

const processSubmission = async (job) => {
  const { submissionId } = job.data;
  console.log(`👷 [pid ${process.pid}] Processing submission ${submissionId}`);

  const submission = await Submission.findById(submissionId);
  if (!submission) {
    console.error(`❌ Submission not found: ${submissionId}`);
    return;
  }

  const problem = await Problem.findById(submission.problemId);
  if (!problem) {
    submission.verdict = 'RE';
    submission.error = 'Problem data missing or deleted';
    await submission.save();
    return;
  }

  try {
    const result = await judgeRunner.execute(submission.code, submission.language, problem.testCases, problem.constraints);

    submission.verdict = result.verdict;
    submission.runtimeMs = result.runtimeMs || 0;
    submission.memoryMb = result.memoryMb || 0;
    submission.error = result.error || null;
    await submission.save();

    if (result.verdict === 'AC') {
      await HintRequest.updateMany(
        { userId: submission.userId, problemId: submission.problemId },
        { $set: { solvedAfterHint: true } }
      );
      await updateUserStatsOnAC(submission.userId, submission.problemId);
    }

    console.log(`✅ Submission ${submissionId} resolved with verdict: ${result.verdict}`);
  } catch (err) {
    console.error(`❌ Worker error processing submission ${submissionId}:`, err);
    submission.verdict = 'RE';
    submission.error = err.message || 'Worker internal execution error';
    await submission.save();
  }
};

let worker = null;

/**
 * Start the BullMQ consumer. Idempotent. Removes sandbox containers orphaned by a previous
 * crash before taking jobs, and closes gracefully (finishing in-flight jobs) on SIGINT/SIGTERM.
 */
const startWorker = async () => {
  if (worker) return worker;

  const removed = await judgeRunner.cleanupOrphans();
  if (removed > 0) console.log(`🧹 Removed ${removed} orphaned sandbox container(s)`);

  const connection = new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null });
  worker = new Worker('submissions', processSubmission, {
    connection,
    concurrency: env.JUDGE_CONCURRENCY
  });

  worker.on('failed', (job, err) => console.error(`❌ Job ${job?.id} failed:`, err));
  console.log(`👷 Judge worker started (pid ${process.pid}, concurrency ${env.JUDGE_CONCURRENCY})`);

  let closing = false;
  const shutdown = async (signal) => {
    if (closing) return;
    closing = true;
    console.log(`🛑 ${signal}: draining judge worker...`);
    try {
      await worker.close();
      await judgeRunner.cleanupOrphans();
    } finally {
      process.exit(0);
    }
  };
  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));

  return worker;
};

module.exports = { startWorker, processSubmission };
