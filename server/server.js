const app = require('./src/app');
const env = require('./src/config/env');
const connectDB = require('./src/config/db');

const startServer = async () => {
  await connectDB();

  // In dev the judge worker runs in-process. Under PM2 cluster mode the API instances set
  // RUN_WORKER_IN_PROCESS=false and a single dedicated worker.js process owns the queue, so
  // sandbox concurrency stays fixed at JUDGE_CONCURRENCY no matter how many API instances run.
  if (env.RUN_WORKER_IN_PROCESS) {
    const { startWorker } = require('./src/queue/submissionWorker');
    await startWorker();
  }

  const PORT = env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`🚀 Server running in ${env.NODE_ENV} mode on port ${PORT} (pid ${process.pid})`);
  });
};

startServer();
