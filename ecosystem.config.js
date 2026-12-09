const path = require('path');

const cwd = path.resolve(__dirname, 'server');

module.exports = {
  apps: [
    {
      // Stateless HTTP API: one instance per CPU core.
      name: 'cf-hint-api',
      script: 'server.js',
      cwd,
      instances: 'max',
      exec_mode: 'cluster',
      env: {
        NODE_ENV: 'production',
        PORT: 5050,
        RUN_WORKER_IN_PROCESS: 'false'
      },
      env_development: {
        NODE_ENV: 'development',
        PORT: 5050,
        RUN_WORKER_IN_PROCESS: 'false'
      }
    },
    {
      // Single judge worker: owns the BullMQ queue so sandbox concurrency is exactly
      // JUDGE_CONCURRENCY regardless of how many API instances are running.
      name: 'cf-judge-worker',
      script: 'worker.js',
      cwd,
      instances: 1,
      exec_mode: 'fork',
      kill_timeout: 15000, // let in-flight sandbox jobs finish on reload/stop
      env: {
        NODE_ENV: 'production',
        JUDGE_CONCURRENCY: 4
      },
      env_development: {
        NODE_ENV: 'development',
        JUDGE_CONCURRENCY: 4
      }
    }
  ]
};
