const mongoose = require('mongoose');
const connectDB = require('./src/config/db');
const Problem = require('./src/models/Problem');
const Submission = require('./src/models/Submission');
const HintRequest = require('./src/models/HintRequest');
const GuardrailViolation = require('./src/models/GuardrailViolation');
const UserStats = require('./src/models/UserStats');

const seedProblems = [
  {
    title: "Two Sum",
    statement: `Given an array of integers \`nums\` and an integer \`target\`, return indices of the two numbers such that they add up to \`target\`.
You may assume that each input would have exactly one solution, and you may not use the same element twice.
You can return the answer in any order.`,
    difficulty: "Easy",
    tags: ["Arrays", "Hash Table"],
    testCases: [
      { input: "4 9\n2 7 11 15\n", expectedOutput: "0 1\n", isSample: true }
    ],
    constraints: { timeLimitMs: 2000, memoryLimitMb: 256 }
  },
  {
    title: "Valid Parentheses",
    statement: `Given a string \`s\` containing just the characters '(', ')', '{', '}', '[' and ']', determine if the input string is valid.`,
    difficulty: "Easy",
    tags: ["Stack", "Strings"],
    testCases: [
      { input: "()[]{}\n", expectedOutput: "true\n", isSample: true }
    ],
    constraints: { timeLimitMs: 1000, memoryLimitMb: 128 }
  },
  {
    title: "Min Stack",
    statement: `Design a stack that supports push, pop, top, and retrieving the minimum element in constant time.`,
    difficulty: "Medium",
    tags: ["Stack", "Design"],
    testCases: [
      { input: "7\npush -2\npush 0\npush -3\ngetMin\npop\ntop\ngetMin\n", expectedOutput: "-3\n0\n-2\n", isSample: true }
    ],
    constraints: { timeLimitMs: 2000, memoryLimitMb: 256 }
  },
  {
    title: "Edit Distance",
    statement: `Given two strings \`word1\` and \`word2\`, return the minimum number of operations required to convert \`word1\` to \`word2\`.`,
    difficulty: "Hard",
    tags: ["Dynamic Programming", "Strings"],
    testCases: [
      { input: "horse\nros\n", expectedOutput: "3\n", isSample: true }
    ],
    constraints: { timeLimitMs: 2000, memoryLimitMb: 256 }
  }
];

const mockUserId = new mongoose.Types.ObjectId("6a4f8f465d44e093c126f23f");

const seedDB = async () => {
  try {
    await connectDB();

    console.log('🧹 Clearing collection records...');
    await Problem.deleteMany({});
    await Submission.deleteMany({});
    await HintRequest.deleteMany({});
    await GuardrailViolation.deleteMany({});
    await UserStats.deleteMany({});

    console.log('🌱 Seeding Problems...');
    const insertedProblems = await Problem.insertMany(seedProblems);
    console.log(`✅ Seeded ${insertedProblems.length} problems.`);

    const twoSum = insertedProblems[0];
    const validParentheses = insertedProblems[1];
    const minStack = insertedProblems[2];
    const editDistance = insertedProblems[3];

    // Seeding Submissions
    console.log('🌱 Seeding Submissions...');
    const submissions = [
      // Two Sum (solved with hints)
      {
        userId: mockUserId,
        problemId: twoSum._id,
        code: `// Two Sum Submission`,
        language: "cpp",
        verdict: "WA",
        runtimeMs: 15,
        memoryMb: 4,
        timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
      },
      {
        userId: mockUserId,
        problemId: twoSum._id,
        code: `// Two Sum Correct`,
        language: "cpp",
        verdict: "AC",
        runtimeMs: 10,
        memoryMb: 4,
        timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000 + 10000)
      },
      // Valid Parentheses (solved without hints)
      {
        userId: mockUserId,
        problemId: validParentheses._id,
        code: `// Valid Parentheses Correct`,
        language: "python",
        verdict: "AC",
        runtimeMs: 35,
        memoryMb: 8,
        timestamp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000)
      },
      // Min Stack (attempted but not solved, has hints)
      {
        userId: mockUserId,
        problemId: minStack._id,
        code: `// Min Stack Incorrect`,
        language: "python",
        verdict: "WA",
        runtimeMs: 40,
        memoryMb: 12,
        timestamp: new Date(Date.now() - 12 * 60 * 60 * 1000)
      },
      // Edit Distance (solved with hints)
      {
        userId: mockUserId,
        problemId: editDistance._id,
        code: `// Edit Distance Correct`,
        language: "javascript",
        verdict: "AC",
        runtimeMs: 110,
        memoryMb: 24,
        timestamp: new Date()
      }
    ];
    await Submission.insertMany(submissions);

    // Seeding Hint Requests
    console.log('🌱 Seeding HintRequests...');
    const hintRequests = [
      // Two Sum
      {
        userId: mockUserId,
        problemId: twoSum._id,
        hintLevel: 1,
        hintText: "Think about how you can find the difference target - nums[i] using a fast lookup mechanism.",
        userCodeSnapshot: "// Two Sum initial code",
        timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000 - 5000),
        solvedAfterHint: true
      },
      {
        userId: mockUserId,
        problemId: twoSum._id,
        hintLevel: 2,
        hintText: "Consider using a Hash Map to store the indices of the numbers you've processed.",
        userCodeSnapshot: "// Two Sum hashmap code attempt",
        timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000 - 2000),
        solvedAfterHint: true
      },
      // Min Stack
      {
        userId: mockUserId,
        problemId: minStack._id,
        hintLevel: 1,
        hintText: "Can you maintain the minimum value alongside each element inside the stack structure?",
        userCodeSnapshot: "// Min Stack draft",
        timestamp: new Date(Date.now() - 12 * 60 * 60 * 1000 - 10000),
        solvedAfterHint: false
      },
      {
        userId: mockUserId,
        problemId: minStack._id,
        hintLevel: 2,
        hintText: "Use a secondary helper stack to track the minimum element at each step of the main stack.",
        userCodeSnapshot: "// Min Stack design draft",
        timestamp: new Date(Date.now() - 12 * 60 * 60 * 1000 - 5000),
        solvedAfterHint: false
      },
      // Edit Distance
      {
        userId: mockUserId,
        problemId: editDistance._id,
        hintLevel: 1,
        hintText: "What are the edit options if word1[i] matches word2[j]? What if they don't match?",
        userCodeSnapshot: "// DP Edit Distance initialization",
        timestamp: new Date(Date.now() - 3000),
        solvedAfterHint: true
      }
    ];
    await HintRequest.insertMany(hintRequests);

    // Seeding Guardrail Violations
    console.log('🌱 Seeding GuardrailViolations...');
    const violations = [
      {
        userId: mockUserId,
        problemId: twoSum._id,
        hintLevel: 3,
        blockedText: "Failed hint containing complete C++ leaked code block: #include <unordered_map>",
        reason: "REGEX",
        timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000 - 3000)
      },
      {
        userId: mockUserId,
        problemId: editDistance._id,
        hintLevel: 2,
        blockedText: "Leakage of JavaScript DP matrix nested loops code block.",
        reason: "LLM_JUDGE",
        timestamp: new Date(Date.now() - 5000)
      }
    ];
    await GuardrailViolation.insertMany(violations);

    // Seeding UserStats
    console.log('🌱 Seeding UserStats...');
    const dependencyMap = new Map();
    dependencyMap.set("Arrays", 1.5);
    dependencyMap.set("Hash Table", 1.5);
    dependencyMap.set("Stack", 1.5);
    dependencyMap.set("Design", 1.5);
    dependencyMap.set("Dynamic Programming", 1.0);
    dependencyMap.set("Strings", 1.0);

    const userStats = new UserStats({
      userId: mockUserId,
      solvedProblems: [twoSum._id, validParentheses._id, editDistance._id],
      hintDependency: dependencyMap,
      streak: 3,
      lastActive: new Date()
    });
    await userStats.save();

    console.log('✅ Seeding completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error(`❌ Seeding failed: ${error.message}`);
    process.exit(1);
  }
};

seedDB();
