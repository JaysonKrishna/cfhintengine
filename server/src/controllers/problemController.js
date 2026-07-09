const Problem = require('../models/Problem');

// GET /api/problems
exports.getProblems = async (req, res, next) => {
  try {
    // Return problems list projecting out the statement description and testCases
    const problems = await Problem.find({}, { statement: 0, testCases: 0 });
    res.json(problems);
  } catch (error) {
    next(error);
  }
};

// GET /api/problems/:id
exports.getProblemById = async (req, res, next) => {
  try {
    const problem = await Problem.findById(req.params.id);
    if (!problem) {
      return res.status(404).json({ error: 'Problem not found' });
    }

    // Convert Mongoose document to plain object
    const problemObject = problem.toObject();
    
    // Filter testcases: output only samples, strip evaluation testcases
    problemObject.testCases = problemObject.testCases.filter(tc => tc.isSample === true);

    res.json(problemObject);
  } catch (error) {
    next(error);
  }
};
