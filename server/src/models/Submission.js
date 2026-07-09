const mongoose = require('mongoose');

const submissionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  problemId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Problem',
    required: true
  },
  code: {
    type: String,
    required: [true, 'Code is required']
  },
  language: {
    type: String,
    required: [true, 'Language is required'],
    enum: ['cpp', 'python', 'javascript']
  },
  verdict: {
    type: String,
    required: true,
    enum: ['AC', 'WA', 'TLE', 'MLE', 'RE', 'CE', 'PENDING']
  },
  runtimeMs: {
    type: Number,
    default: 0
  },
  memoryMb: {
    type: Number,
    default: 0
  },
  error: {
    type: String
  },
  timestamp: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('Submission', submissionSchema);
