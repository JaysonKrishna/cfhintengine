const env = require('../config/env');

const CODE_PATTERNS = [
  /#include\s*</i,
  /using\s+namespace\s+std/i,
  /int\s+main\s*\(/i,
  /std::/i,
  /void\s+[a-zA-Z0-9_]+\s*\([^)]*\)\s*\{/i,
  /def\s+[a-zA-Z0-9_]+\s*\([^)]*\)\s*:/i,
  /import\s+(sys|os|math|collections|heapq)/i,
  /function\s+[a-zA-Z0-9_]+\s*\([^)]*\)\s*\{/i,
  /const\s+[a-zA-Z0-9_]+\s*=\s*require\(/i,
  /console\.log\(/i,
  /class\s+[a-zA-Z0-9_]+\s*\{/i,
  /public\s+static\s+void\s+main/i,
];

const JUDGE_SYSTEM_PROMPT = `You are a security guardrail validator for an AI programming tutor.
Your job is to read the proposed hint text and determine if it contains any actual, copy-pasteable, or syntactically valid programming language code (like C++, Python, JavaScript, Java, etc.) that would leak the solution to the user.
Ignore pseudocode, plain text descriptions, mathematical formulas, and algorithm/data structure names.
If the hint contains code leaks, respond with 'YES'.
If the hint does NOT contain code leaks (only text, math, or abstract pseudocode), respond with 'NO'.
Respond ONLY with either 'YES' or 'NO' (no explanation, no extra text).`;

const runLLMJudge = async (hintText) => {
  if (env.GEMINI_API_KEY === 'mock_api_key_for_development') {
    // In dev mock mode, check if regex matches or if the text contains code fences with known languages
    const hasBackticks = hintText.includes('```');
    const hasCodeSignatures = CODE_PATTERNS.some(pattern => pattern.test(hintText));
    return (hasBackticks && hasCodeSignatures) ? 'YES' : 'NO';
  }

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${env.GEMINI_API_KEY}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `Evaluate this hint:\n\n${hintText}` }] }],
        systemInstruction: { parts: [{ text: JUDGE_SYSTEM_PROMPT }] },
        generationConfig: {
          maxOutputTokens: 10,
          temperature: 0.0
        }
      })
    });

    if (!response.ok) {
      console.error('❌ Gemini LLM Judge API error:', response.status);
      return 'NO'; // Fallback to safe if judge is down, relying on regex check
    }

    const data = await response.json();
    if (data.candidates && data.candidates.length > 0 && data.candidates[0].content?.parts?.length > 0) {
      const verdict = data.candidates[0].content.parts[0].text.trim().toUpperCase();
      return verdict === 'YES' ? 'YES' : 'NO';
    }
    return 'NO';
  } catch (error) {
    console.error('❌ Failed to run Gemini LLM Judge:', error);
    return 'NO'; // Fallback
  }
};

const validateHint = async (hintText) => {
  // Pass 1: Regex Scanner
  const failedRegex = CODE_PATTERNS.some(pattern => pattern.test(hintText));
  if (failedRegex) {
    console.warn('⚠️ Guardrail: Regex check flagged code leakage!');
    return { isValid: false, reason: 'REGEX' };
  }

  // Pass 2: LLM-as-a-Judge
  const judgeVerdict = await runLLMJudge(hintText);
  if (judgeVerdict === 'YES') {
    console.warn('⚠️ Guardrail: Gemini LLM Judge check flagged code leakage!');
    return { isValid: false, reason: 'LLM_JUDGE' };
  }

  return { isValid: true, reason: null };
};

module.exports = { validateHint };
