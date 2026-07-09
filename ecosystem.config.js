const path = require('path');

module.exports = {
  apps: [
    {
      name: 'cf-hint-api',
      script: 'server.js',
      cwd: path.resolve(__dirname, 'server'),
      instances: 'max',       // Run in cluster mode
      exec_mode: 'cluster',
      env: {
        NODE_ENV: 'production',
        PORT: 5050
      },
      env_development: {
        NODE_ENV: 'development',
        PORT: 5050
      }
    }
  ]
};
