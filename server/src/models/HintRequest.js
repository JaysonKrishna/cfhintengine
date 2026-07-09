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
  solvedAfterHint: {
    type: Boolean,
    default: false
  }
});

module.exports = mongoose.model('HintRequest', hintRequestSchema);
