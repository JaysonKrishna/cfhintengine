/**
 * llmClient.js
 * Thin Google Gemini REST client shared by the hint engine and the guardrail judge.
 * The API key travels in the `x-goog-api-key` header (never in the URL, so it can't end up
 * in proxy or access logs).
 */

const env = require('../config/env');

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const MOCK_KEY = 'mock_api_key_for_development';

const isMockMode = () => !env.GEMINI_API_KEY || env.GEMINI_API_KEY === MOCK_KEY;

class LLMError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'LLMError';
    this.status = status;
  }
}

/**
 * @param {object} p
 * @param {string} p.system
 * @param {string} p.user
 * @param {number} [p.maxOutputTokens]
 * @param {number} [p.temperature]
 * @param {number} [p.thinkingBudget]  0 disables thinking on 2.5 models
 * @param {number} [p.timeoutMs]
 * @returns {Promise<string>}
 */
const callGemini = async ({ system, user, maxOutputTokens = 2048, temperature = 0.2, thinkingBudget, timeoutMs = 30000 }) => {
  const generationConfig = { maxOutputTokens, temperature };
  if (thinkingBudget !== undefined) generationConfig.thinkingConfig = { thinkingBudget };

  const response = await fetch(`${GEMINI_BASE}/${env.GEMINI_MODEL}:generateContent`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-goog-api-key': env.GEMINI_API_KEY
    },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: user }] }],
      systemInstruction: { parts: [{ text: system }] },
      generationConfig
    }),
    signal: AbortSignal.timeout(timeoutMs)
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new LLMError(
      response.status === 429
        ? 'Gemini API quota exceeded. Please try again later.'
        : `Gemini API request failed with status ${response.status}: ${body.slice(0, 300)}`,
      response.status
    );
  }

  const data = await response.json();
  const parts = data.candidates?.[0]?.content?.parts || [];
  const text = parts.filter((p) => !p.thought).map((p) => p.text || '').join('').trim();
  if (!text) throw new LLMError('Gemini API returned an empty response.', 502);
  return text;
};

module.exports = { callGemini, isMockMode, LLMError };
