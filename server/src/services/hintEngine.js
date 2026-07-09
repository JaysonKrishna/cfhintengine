const env = require('../config/env');

const SYSTEM_PROMPT = `You are an AI Hint Engine coaching a user through a competitive programming problem. 
Your goal is to guide the user towards solving the problem on their own. Never provide complete, copy-pasteable solution code.
Adhere strictly to the requested hint level:

Level 1 (Approach Nudge): Focuses on a conceptual observation. Explain how to think about the problem. Do NOT name any specific algorithms (e.g. Binary Search, DFS, dynamic programming) or data structures (e.g. Stack, Segment Tree).
Level 2 (Technique Nudge): Names the paradigm, algorithm, or data structure required to solve the problem efficiently (e.g. Two-pointers, Monotonic Stack, Trie). Do NOT provide implementation steps or code.
Level 3 (Structural/Diagnostic Nudge): Analyze the user's current code snapshot against the problem statement. Explain any conceptual gaps, logical bugs, index boundary errors, or complexity bottlenecks in words. Do NOT provide corrected code.
Level 4 (Pseudocode Skeleton): Provide step-by-step logic structure or pseudocode outlining the algorithm execution. Do NOT write syntactically valid C++, Python, JavaScript or Java. Use standard bullet points or simplified pseudo-logical steps.

Always respond in a helpful, coaching tone. Keep your hint concise and direct.`;

const generateHint = async (problem, hintLevel, code, language, retryCount = 0) => {
  const userPrompt = `
Problem: ${problem.title}
Difficulty: ${problem.difficulty}
Statement: ${problem.statement}
Constraints: Time Limit: ${problem.constraints.timeLimitMs}ms, Memory Limit: ${problem.constraints.memoryLimitMb}MB
Requested Hint Level: Level ${hintLevel}

${hintLevel >= 3 ? `User Code Snapshot (in ${language}):\n\`\`\`${language}\n${code}\n\`\`\`` : ''}
`;

  if (env.ANTHROPIC_API_KEY === 'mock_api_key_for_development') {
    // Check if user code is asking to trigger a mock leakage
    if (code && code.includes('// TEST_GUARDRAIL_LEAKAGE') && retryCount === 0) {
      return `Here is the solution to your problem:
\`\`\`cpp
#include <iostream>
using namespace std;
int main() {
    cout << "This is leaked solution code!" << endl;
    return 0;
}
\`\`\``;
    }

    // Default mock response based on level
    switch (hintLevel) {
      case 1:
        return "Think about the properties of the array. What if we sorted it or fixed one of the elements first?";
      case 2:
        return "You should consider using a Two-Pointer approach to scan the array from both ends.";
      case 3:
        return "Your outer loop runs up to N, but inside the loop you access element index i + 1, which can lead to an index out of bounds error.";
      case 4:
        return "1. Sort the input array\n2. Initialize left pointer to 0 and right pointer to N - 1\n3. While left < right, calculate sum and adjust pointers";
      default:
        return "Here is a gentle nudge to help you progress.";
    }
  }

  // Real Anthropic API call using native fetch (Node 18+)
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json'
    },
    body: JSON.stringify({
      model: 'claude-3-5-sonnet-20241022',
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: userPrompt
        }
      ]
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Anthropic API request failed with status ${response.status}: ${errorText}`);
  }

  const data = await response.json();
  if (data.content && data.content.length > 0) {
    return data.content[0].text.trim();
  }
  
  throw new Error('Anthropic API returned an empty response.');
};

module.exports = { generateHint };
