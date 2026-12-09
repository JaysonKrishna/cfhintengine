const mongoose = require('mongoose');

const cfProblemSchema = new mongoose.Schema({
  // CF identity (composite key)
  contestId: {
    type: Number,
    required: true
  },
  index: {
    type: String,
    required: true,
    uppercase: true,
    trim: true
  },

  // Metadata from CF API
  name: {
    type: String,
    required: true,
    trim: true
  },
  rating: {
    type: Number,
    default: null  // null means unrated
  },
  tags: {
    type: [String],
    default: []
  },
  solvedCount: {
    type: Number,
    default: 0
  },
  cfUrl: {
    type: String
  },

  // On-demand scraped fields (null until first view)
  statement: {
    type: String,
    default: null
  },
  sampleTestCases: {
    type: [{ input: String, output: String }],
    default: []
  },
  // Editorial context for THIS problem only (code stripped). Never sent to the client.
  editorial: {
    type: String,
    default: null,  // null = not found / not yet fetched
    select: false   // load explicitly with .select('+editorial +editorialHints')
  },
  editorialHints: {
    type: [String],
    default: [],    // author-written "Hint 1", "Hint 2", ... spoilers
    select: false
  },
  editorialBlogId: {
    type: Number,
    default: null
  },
  editorialUrl: {
    type: String,
    default: null
  },
  editorialStatus: {
    type: String,
    enum: ['found', 'no_prose', 'not_found', 'error', null],
    default: null  // null = never attempted
  },
  statementFetchedAt: {
    type: Date,
    default: null
  },
  editorialFetchedAt: {
    type: Date,
    default: null
  }
}, {
  timestamps: true
});

// Compound unique index on the CF problem identity
cfProblemSchema.index({ contestId: 1, index: 1 }, { unique: true });
cfProblemSchema.index({ rating: 1 });
cfProblemSchema.index({ tags: 1 });

// Virtual: difficulty bucket mapped from rating
cfProblemSchema.virtual('difficulty').get(function () {
  if (!this.rating) return 'Unrated';
  if (this.rating <= 1200) return 'Easy';
  if (this.rating <= 1900) return 'Medium';
  return 'Hard';
});

cfProblemSchema.set('toJSON', { virtuals: true });
cfProblemSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('CFProblem', cfProblemSchema);
