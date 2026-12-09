const mongoose = require('mongoose');

const testCaseSchema = new mongoose.Schema({
  input: {
    type: String,
    required: true
  },
  expectedOutput: {
    type: String,
    required: true
  },
  isSample: {
    type: Boolean,
    default: false
  }
});

const problemSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Problem title is required'],
    trim: true,
    unique: true
  },
  statement: {
    type: String,
    required: [true, 'Problem statement is required']
  },
  difficulty: {
    type: String,
    required: [true, 'Difficulty is required'],
    enum: ['Easy', 'Medium', 'Hard']
  },
  tags: {
    type: [String],
    default: []
  },
  testCases: {
    type: [testCaseSchema],
    validate: [
      (val) => val.length > 0,
      'At least one testcase is required'
    ]
  },
  constraints: {
    timeLimitMs: {
      type: Number,
      default: 2000 // 2 seconds
    },
    memoryLimitMb: {
      type: Number,
      default: 256 // 256 MB
    }
  },
  // Optional official editorial (prose only, no code). When present, hints are derived
  // from it first; otherwise the LLM generates hints on its own.
  editorial: {
    type: String,
    default: null,
    select: false
  },
  editorialHints: {
    type: [String],
    default: [],
    select: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('Problem', problemSchema);
