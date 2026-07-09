const mongoose = require('mongoose');
const connectDB = require('./src/config/db');
const Problem = require('./src/models/Problem');

const seedProblems = [
  {
    title: "Two Sum",
    statement: `Given an array of integers \`nums\` and an integer \`target\`, return indices of the two numbers such that they add up to \`target\`.
You may assume that each input would have exactly one solution, and you may not use the same element twice.
You can return the answer in any order.

### Input
- Line 1: \`N\` (number of elements) and \`target\`
- Line 2: \`N\` space-separated integers representing \`nums\`

### Output
Print two space-separated integers representing the 0-indexed positions of the numbers.

### Example Input
\`\`\`
4 9
2 7 11 15
\`\`\`

### Example Output
\`\`\`
0 1
\`\`\`
`,
    difficulty: "Easy",
    tags: ["Arrays", "Hash Table"],
    testCases: [
      {
        input: "4 9\n2 7 11 15\n",
        expectedOutput: "0 1\n",
        isSample: true
      },
      {
        input: "3 6\n3 2 4\n",
        expectedOutput: "1 2\n",
        isSample: true
      },
      {
        input: "2 6\n3 3\n",
        expectedOutput: "0 1\n",
        isSample: false
      }
    ],
    constraints: {
      timeLimitMs: 2000,
      memoryLimitMb: 256
    }
  },
  {
    title: "Valid Parentheses",
    statement: `Given a string \`s\` containing just the characters '(', ')', '{', '}', '[' and ']', determine if the input string is valid.
An input string is valid if:
1. Open brackets must be closed by the same type of brackets.
2. Open brackets must be closed in the correct order.
3. Every close bracket has a corresponding open bracket of the same type.

### Input
A single line containing the string \`s\`.

### Output
Print \`true\` if the string is valid, otherwise print \`false\`.

### Example Input
\`\`\`
()[]{}
\`\`\`

### Example Output
\`\`\`
true
\`\`\`
`,
    difficulty: "Easy",
    tags: ["Stack", "Strings"],
    testCases: [
      {
        input: "()[]{}\n",
        expectedOutput: "true\n",
        isSample: true
      },
      {
        input: "(]\n",
        expectedOutput: "false\n",
        isSample: true
      },
      {
        input: "({[]})\n",
        expectedOutput: "true\n",
        isSample: false
      }
    ],
    constraints: {
      timeLimitMs: 1000,
      memoryLimitMb: 128
    }
  },
  {
    title: "Min Stack",
    statement: `Design a stack that supports push, pop, top, and retrieving the minimum element in constant time.
Implement a program that executes a sequence of these operations.

### Input
- Line 1: \`Q\` (number of operations)
- Next \`Q\` lines contain operations:
  - \`push X\` (push integer X)
  - \`pop\` (removes top element)
  - \`top\` (prints top element)
  - \`getMin\` (prints the minimum element)

### Output
For each \`top\` or \`getMin\` operation, print the result on a new line.

### Example Input
\`\`\`
6
push -2
push 0
push -3
getMin
pop
top
getMin
\`\`\`

### Example Output
\`\`\`
-3
0
-2
\`\`\`
`,
    difficulty: "Medium",
    tags: ["Stack", "Design"],
    testCases: [
      {
        input: "7\npush -2\npush 0\npush -3\ngetMin\npop\ntop\ngetMin\n",
        expectedOutput: "-3\n0\n-2\n",
        isSample: true
      },
      {
        input: "4\npush 5\npush 3\ngetMin\ntop\n",
        expectedOutput: "3\n3\n",
        isSample: false
      }
    ],
    constraints: {
      timeLimitMs: 2000,
      memoryLimitMb: 256
    }
  },
  {
    title: "Edit Distance",
    statement: `Given two strings \`word1\` and \`word2\`, return the minimum number of operations required to convert \`word1\` to \`word2\`.
You have the following three operations permitted on a word:
1. Insert a character
2. Delete a character
3. Replace a character

### Input
- Line 1: \`word1\`
- Line 2: \`word2\`

### Output
Print the minimum number of operations.

### Example Input
\`\`\`
horse
ros
\`\`\`

### Example Output
\`\`\`
3
\`\`\`
`,
    difficulty: "Hard",
    tags: ["Dynamic Programming", "Strings"],
    testCases: [
      {
        input: "horse\nros\n",
        expectedOutput: "3\n",
        isSample: true
      },
      {
        input: "intention\nexecution\n",
        expectedOutput: "5\n",
        isSample: true
      },
      {
        input: "abcdef\nazced\n",
        expectedOutput: "3\n",
        isSample: false
      }
    ],
    constraints: {
      timeLimitMs: 2000,
      memoryLimitMb: 256
    }
  }
];

const seedDB = async () => {
  try {
    await connectDB();
    console.log('🧹 Clearing Problems collection...');
    await Problem.deleteMany({});
    console.log('🌱 Seeding Problems...');
    await Problem.insertMany(seedProblems);
    console.log('✅ Seeding completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error(`❌ Seeding failed: ${error.message}`);
    process.exit(1);
  }
};

seedDB();
