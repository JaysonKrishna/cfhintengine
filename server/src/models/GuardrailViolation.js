const mongoose = require('mongoose');

const guardrailViolationSchema = new mongoose.Schema({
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
  hintLevel: {
    type: Number,
    required: true
  },
  blockedText: {
    type: String,
    required: true
  },
  reason: {
    type: String,
    enum: ['REGEX', 'CODE_FENCE', 'LEVEL_SCOPE', 'LLM_JUDGE'],
    required: true
  },
  timestamp: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('GuardrailViolation', guardrailViolationSchema);
