/**
 * Dedicated judge worker process: consumes the BullMQ "submissions" queue and runs each job
 * in the Docker sandbox with a fixed concurrency (JUDGE_CONCURRENCY).
 */
const connectDB = require('./src/config/db');
const { startWorker } = require('./src/queue/submissionWorker');

(async () => {
  await connectDB();
  await startWorker();
})();
