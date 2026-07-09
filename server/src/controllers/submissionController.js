const Submission = require('../models/Submission');
const Problem = require('../models/Problem');
const { enqueueSubmission } = require('../queue/submissionQueue');

exports.submitCode = async (req, res, next) => {
  try {
    const { id: problemId } = req.params;
    const { code, language } = req.body;

    if (!code || !language) {
      return res.status(400).json({ error: 'Code and language are required fields' });
    }

    const problem = await Problem.findById(problemId);
    if (!problem) {
      return res.status(404).json({ error: 'Problem not found' });
    }

    // Save initial PENDING submission
    const submission = new Submission({
      userId: req.user._id,
      problemId: problem._id,
      code,
      language,
      verdict: 'PENDING',
      runtimeMs: 0,
      memoryMb: 0
    });

    await submission.save();

    // Enqueue the submission for background execution
    await enqueueSubmission({
      submissionId: submission._id
    });

    res.status(201).json({
      message: 'Submission enqueued',
      submission: {
        id: submission._id,
        verdict: submission.verdict,
        runtimeMs: submission.runtimeMs,
        memoryMb: submission.memoryMb,
        error: submission.error,
        timestamp: submission.timestamp
      }
    });

  } catch (error) {
    next(error);
  }
};

exports.getSubmissionStatus = async (req, res, next) => {
  try {
    const { id: submissionId } = req.params;

    const submission = await Submission.findById(submissionId);
    if (!submission) {
      return res.status(404).json({ error: 'Submission not found' });
    }

    // Optional safety: Ensure the user requesting is the owner
    if (submission.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Unauthorized to view this submission' });
    }

    res.json({
      submission: {
        id: submission._id,
        verdict: submission.verdict,
        runtimeMs: submission.runtimeMs,
        memoryMb: submission.memoryMb,
        error: submission.error,
        timestamp: submission.timestamp
      }
    });

  } catch (error) {
    next(error);
  }
};
