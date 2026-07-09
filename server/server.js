const app = require('./src/app');
const env = require('./src/config/env');
const connectDB = require('./src/config/db');
require('./src/queue/submissionWorker');

const startServer = async () => {
  // Connect to database
  await connectDB();

  const PORT = env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`🚀 Server running in ${env.NODE_ENV} mode on port ${PORT}`);
  });
};

startServer();
