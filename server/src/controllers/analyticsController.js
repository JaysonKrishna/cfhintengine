const mongoose = require('mongoose');
const UserStats = require('../models/UserStats');
const Submission = require('../models/Submission');
const HintRequest = require('../models/HintRequest');
const GuardrailViolation = require('../models/GuardrailViolation');
const Problem = require('../models/Problem');

// Helper to update UserStats whenever a user gets an AC verdict
exports.updateUserStatsOnAC = async (userId, problemId) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let stats = await UserStats.findOne({ userId });
    if (!stats) {
      stats = new UserStats({
        userId,
        solvedProblems: [problemId],
        streak: 1,
        lastActive: new Date(),
        hintDependency: new Map()
      });
      await stats.save();
      return;
    }

    // Add problem if not already solved
    const solvedSet = new Set(stats.solvedProblems.map(id => id.toString()));
    if (!solvedSet.has(problemId.toString())) {
      stats.solvedProblems.push(problemId);
    }

    // Update streak based on last active timestamp
    const lastActiveDate = new Date(stats.lastActive);
    lastActiveDate.setHours(0, 0, 0, 0);

    const diffTime = Math.abs(today - lastActiveDate);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays === 1) {
      // Solved on consecutive day, increment streak
      stats.streak += 1;
    } else if (diffDays > 1) {
      // Streak broken, reset to 1
      stats.streak = 1;
    }
    // If diffDays is 0 (already solved today), streak remains unchanged

    stats.lastActive = new Date();
    await stats.save();

  } catch (error) {
    console.error('❌ Error updating user stats:', error);
  }
};

// Main analytics controller endpoint handler
exports.getDashboardData = async (req, res, next) => {
  try {
    const userId = req.user._id;

    // 1. Fetch or create baseline UserStats
    let userStats = await UserStats.findOne({ userId });
    if (!userStats) {
      userStats = new UserStats({
        userId,
        solvedProblems: [],
        streak: 0,
        lastActive: new Date(),
        hintDependency: new Map()
      });
      await userStats.save();
    }

    // 2. Aggregate Topic-wise Hint Dependency (Average Unlocked Hint Level per Tag)
    // Runs a MongoDB Aggregation pipeline to join HintRequests with Problems, unwind tags, and compute average hint level
    const topicHintDependency = await HintRequest.aggregate([
      { $match: { userId: new mongoose.Types.ObjectId(userId) } },
      {
        $lookup: {
          from: 'problems',
          localField: 'problemId',
          foreignField: '_id',
          as: 'problem'
        }
      },
      { $unwind: '$problem' },
      { $unwind: '$problem.tags' },
      {
        $group: {
          _id: '$problem.tags',
          avgHintLevel: { $avg: '$hintLevel' }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    // Update UserStats' hintDependency map in the database for consistency
    const dependencyMap = new Map();
    topicHintDependency.forEach(item => {
      dependencyMap.set(item._id, parseFloat(item.avgHintLevel.toFixed(2)));
    });
    userStats.hintDependency = dependencyMap;
    await userStats.save();

    // 3. Compute Solve Rate "With Hints" vs "Without Hints"
    // Definitions:
    // - "With Hints": unique problems solved (AC verdict exists) where the user requested at least 1 hint.
    // - "Without Hints": unique problems solved (AC verdict exists) where the user requested 0 hints.
    // - "Attempted With Hints": unique problems attempted where the user requested at least 1 hint.
    // - "Attempted Without Hints": unique problems attempted where the user requested 0 hints.
    
    // Get unique problem IDs for attempts, solves, and hints
    const attemptedIds = await Submission.distinct('problemId', { userId });
    const solvedIds = await Submission.distinct('problemId', { userId, verdict: 'AC' });
    const hintedIds = await HintRequest.distinct('problemId', { userId });

    const solvedSet = new Set(solvedIds.map(id => id.toString()));
    const hintedSet = new Set(hintedIds.map(id => id.toString()));

    let solvedWithHints = 0;
    let solvedWithoutHints = 0;
    let attemptedWithHints = hintedSet.size;
    let attemptedWithoutHints = 0;

    // Calculate solves
    solvedIds.forEach(idStr => {
      if (hintedSet.has(idStr.toString())) {
        solvedWithHints++;
      } else {
        solvedWithoutHints++;
      }
    });

    // Calculate total attempts without hints
    attemptedIds.forEach(idStr => {
      if (!hintedSet.has(idStr.toString())) {
        attemptedWithoutHints++;
      }
    });

    // Calculate rates (default to 0% if no attempts exist)
    const solveRateWithHints = attemptedWithHints > 0 
      ? Math.round((solvedWithHints / attemptedWithHints) * 100) 
      : 0;

    const solveRateWithoutHints = attemptedWithoutHints > 0 
      ? Math.round((solvedWithoutHints / attemptedWithoutHints) * 100) 
      : 0;

    // 4. Calculate Guardrail Block Rate
    const violationsCount = await GuardrailViolation.countDocuments({ userId });
    const successfulHintsCount = await HintRequest.countDocuments({ userId });
    const totalAttempts = successfulHintsCount + violationsCount;
    
    const guardrailBlockRate = totalAttempts > 0 
      ? Math.round((violationsCount / totalAttempts) * 100) 
      : 0;

    // Send formatted reports response
    res.json({
      summary: {
        solvedCount: solvedIds.length,
        attemptedCount: attemptedIds.length,
        streak: userStats.streak,
        lastActive: userStats.lastActive
      },
      hintDependency: topicHintDependency.map(item => ({
        topic: item._id,
        avgLevel: parseFloat(item.avgHintLevel.toFixed(2))
      })),
      solveRates: {
        withHints: {
          solved: solvedWithHints,
          attempted: attemptedWithHints,
          rate: solveRateWithHints
        },
        withoutHints: {
          solved: solvedWithoutHints,
          attempted: attemptedWithoutHints,
          rate: solveRateWithoutHints
        }
      },
      guardrails: {
        violationsCount,
        successfulHintsCount,
        blockRate: guardrailBlockRate
      }
    });

  } catch (error) {
    next(error);
  }
};
