const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const authRoutes = require('./routes/authRoutes');
const problemRoutes = require('./routes/problemRoutes');
const submissionRoutes = require('./routes/submissionRoutes');
const hintRoutes = require('./routes/hintRoutes');
const errorHandler = require('./middleware/errorHandler');

const app = express();

// Standard middlewares
app.use(helmet());
app.use(cors());
app.use(express.json());

// Ping route
app.get('/api/ping', (req, res) => {
  res.status(200).json({ status: 'ok', message: 'CP Hint Engine API is alive' });
});

// Mount Routes
app.use('/api/auth', authRoutes);
app.use('/api/problems', problemRoutes);
app.use('/api/problems', hintRoutes);
app.use('/api', submissionRoutes);

// Global error handler
app.use(errorHandler);

module.exports = app;
