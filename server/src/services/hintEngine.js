const env = require('../config/env');

const SYSTEM_PROMPT = `You are an AI Hint Engine coaching a user through a competitive programming problem. 
Your goal is to guide the user towards solving the problem on their own. Never provide complete, copy-pasteable solution code.
Adhere strictly to the requested hint level:

Level 1 (Approach Nudge): Focuses on a conceptual observation. Explain how to think about the problem. Do NOT name any specific algorithms (e.g. Binary Search, DFS, dynamic programming) or data structures (e.g. Stack, Segment Tree).
Level 2 (Technique Nudge): Names the paradigm, algorithm, or data structure required to solve the problem efficiently (e.g. Two-pointers, Monotonic Stack, Trie). Do NOT provide implementation steps or code.
Level 3 (Structural/Diagnostic Nudge): Analyze the user's current code snapshot against the problem statement. Explain any conceptual gaps, logical bugs, index boundary errors, or complexity bottlenecks in words. Do NOT provide corrected code.
Level 4 (Pseudocode Skeleton): Provide step-by-step logic structure or pseudocode outlining the algorithm execution. Do NOT write syntactically valid C++, Python, JavaScript or Java. Use standard bullet points or simplified pseudo-logical steps.

Always respond in a helpful, coaching tone. Keep your hint concise and direct.`;

const EDITORIAL_INSTRUCTION = `
You have access to the editorial solution approach below.
Use it ONLY to understand the intended algorithm so your hint is accurate and targeted.
NEVER reveal, quote, repeat, or paraphrase the editorial content in your response.
Do not mention that an editorial exists.

[EDITORIAL CONTEXT]
{EDITORIAL}
[/EDITORIAL CONTEXT]`;


const getMockHint = (problem, hintLevel) => {
  const title = (problem.title || problem.name || 'this problem').toLowerCase();
  
  if (title.includes('two sum')) {
    const hints = {
      1: "Level 1 (Approach Nudge): Try to find a way to check if the complement (target - current_value) exists in the array as you iterate over it. You do not need to search the entire array each time.",
      2: "Level 2 (Technique Nudge): Use a Hash Map to store elements you have already visited. This allows you to look up the complement in O(1) time, bringing total time complexity down to O(N).",
      3: "Level 3 (Structural Nudge): Look at your loops. If you are using nested loops, it takes O(N^2) which is too slow. With a Hash Map, you can solve this in a single pass. Make sure you don't use the same index twice.",
      4: "Level 4 (Pseudocode Skeleton):\n1. Initialize an empty hash map (value -> index).\n2. Iterate through each element with index 'i'.\n3. Calculate complement = target - nums[i].\n4. If complement is in the map, return [map[complement], i].\n5. Otherwise, insert nums[i] into the map with index 'i'."
    };
    return hints[hintLevel] || `Mock hint for Two Sum Level ${hintLevel}`;
  }

  if (title.includes('parentheses')) {
    const hints = {
      1: "Level 1 (Approach Nudge): Keep track of the opening brackets that need to be closed. Each closing bracket must match the most recently opened bracket.",
      2: "Level 2 (Technique Nudge): This problem is best solved using a Stack. It naturally processes elements in Last-In, First-Out (LIFO) order.",
      3: "Level 3 (Structural Nudge): Ensure you push opening brackets to the stack and pop them when you encounter matching closing brackets. Don't forget to check if the stack is empty before popping, and ensure the stack is completely empty at the end.",
      4: "Level 4 (Pseudocode Skeleton):\n1. Initialize an empty stack.\n2. Loop through each character in the string.\n3. If character is opening ( '(', '{', '[' ), push to stack.\n4. If closing, check if stack is empty (invalid if true). Else pop from stack and check if it matches the closing bracket.\n5. After loop, return true if stack is empty, else false."
    };
    return hints[hintLevel] || `Mock hint for Valid Parentheses Level ${hintLevel}`;
  }

  // Generic fallback hints for other problems (e.g. Codeforces problems)
  const genericHints = {
    1: `Level 1 (Approach Nudge): Review the problem constraints. For the target complexity, look for invariant properties or patterns in the input examples. Try to solve the problem for small values of N manually.`,
    2: `Level 2 (Technique Nudge): Consider the problem tags: ${(problem.tags || []).join(', ') || 'algorithmic paradigm'}. Think about how you can apply standard techniques (like Greedy, Dynamic Programming, or Binary Search) to optimize your approach.`,
    3: `Level 3 (Structural Nudge): Analyze your code logic. Check if you are handling edge cases (like empty inputs, negative values, or index boundary bounds). Make sure your loops terminate correctly and do not execute redundant operations.`,
    4: `Level 4 (Pseudocode Skeleton):\n1. Parse inputs and set up initial state.\n2. Apply the core algorithmic technique (e.g. sort search space or initialize DP array).\n3. Iterate and transition states according to the constraints.\n4. Validate output bounds and print the solution.`
  };

  return genericHints[hintLevel] || `Mock hint for Level ${hintLevel}`;
};

const generateHint = async (problem, hintLevel, code, language, editorial = null, retryCount = 0) => {
  // Build the editorial-aware system prompt if editorial context is available
  const systemPrompt = editorial
    ? SYSTEM_PROMPT + EDITORIAL_INSTRUCTION.replace('{EDITORIAL}', editorial.substring(0, 4000))
    : SYSTEM_PROMPT;

  const userPrompt = `
Problem: ${problem.title || problem.name}
Difficulty: ${problem.difficulty || 'Unknown'}
${
  problem.statement
    ? `Statement: ${problem.statement}`
    : `Topic Tags: ${(problem.tags || []).join(', ')}\n(Full statement visible on Codeforces. Generate hints based on problem name, tags, and user code.)`
}
Constraints: Time Limit: ${problem.constraints?.timeLimitMs ?? 2000}ms, Memory Limit: ${problem.constraints?.memoryLimitMb ?? 256}MB
Requested Hint Level: Level ${hintLevel}

${hintLevel >= 3 ? `User Code Snapshot (in ${language}):\n\`\`\`${language}\n${code}\n\`\`\`` : ''}
`;

  if (env.GEMINI_API_KEY === 'mock_api_key_for_development') {
    return getMockHint(problem, hintLevel);
  }

  try {
    // Real Google Gemini API call
    console.log(`[REAL LLM CALL] Timestamp: ${new Date().toISOString()}, Problem ID: ${problem._id || problem.id}`);
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${env.GEMINI_API_KEY}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: userPrompt }] }],
        systemInstruction: { parts: [{ text: systemPrompt }] },
        generationConfig: {
          maxOutputTokens: 8192,
          temperature: 0.2
        }
      })
    });

    if (!response.ok) {
      if (response.status === 429) {
        console.warn('⚠️ Gemini API returned 429: Quota exceeded.');
        if (env.NODE_ENV === 'development') {
          console.info('🛠️ Development Mode: Falling back to generated mock hints to keep testing fluid.');
          return getMockHint(problem, hintLevel);
        }
        throw new Error('Gemini API Quota Exceeded. The free tier rate limit was hit. Please try again later, or configure a custom GEMINI_API_KEY in server/.env.');
      }
      const errorText = await response.text();
      throw new Error(`Gemini API request failed with status ${response.status}: ${errorText}`);
    }

    const data = await response.json();
    if (data.candidates && data.candidates.length > 0 && data.candidates[0].content?.parts?.length > 0) {
      return data.candidates[0].content.parts[0].text.trim();
    }
    
    throw new Error('Gemini API returned an empty response.');
  } catch (err) {
    if (env.NODE_ENV === 'development' || env.GEMINI_API_KEY === 'mock_api_key_for_development') {
      console.warn('⚠️ Gemini API call failed. Falling back to mock hint in development mode. Error:', err.message);
      return getMockHint(problem, hintLevel);
    }
    throw err;
  }
};

module.exports = { generateHint };
