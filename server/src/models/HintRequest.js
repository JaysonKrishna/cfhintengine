const mongoose = require('mongoose');

const hintRequestSchema = new mongoose.Schema({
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
  cfKey: {
    type: String,
    default: null
  },
  hintLevel: {
    type: Number,
    required: true,
    enum: [1, 2, 3, 4]
  },
  hintText: {
    type: String,
    required: true
  },
  userCodeSnapshot: {
    type: String,
    default: ''
  },
  timestamp: {
    type: Date,
    default: Date.now
  },
  // Where the hint came from: the problem setter's own editorial hint, an LLM hint grounded
  // in the editorial, or an LLM hint with no editorial available.
  hintSource: {
    type: String,
    enum: ['editorial', 'editorial-grounded', 'llm', 'fallback'],
    default: 'llm'
  },
  solvedAfterHint: {
    type: Boolean,
    default: false
  }
});

hintRequestSchema.index({ userId: 1, problemId: 1, hintLevel: 1 });
hintRequestSchema.index({ userId: 1, cfKey: 1, hintLevel: 1 });

module.exports = mongoose.model('HintRequest', hintRequestSchema);
