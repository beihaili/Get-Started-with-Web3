/**
 * Gemini API 纯客户端封装（无本地存储隐式耦合）
 */

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

function resolveApiKey(explicitApiKey) {
  const candidate =
    explicitApiKey ||
    (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_GEMINI_API_KEY : '') ||
    '';
  return String(candidate).trim();
}

/**
 * 调用 Gemini 生成内容
 * @param {string} prompt - 用户提示
 * @param {string} systemInstruction - 系统指令
 * @param {boolean} jsonMode - 是否返回 JSON 格式
 * @param {{ apiKey?: string }} options - 显式传入的 API Key
 * @returns {Promise<string>}
 */
export async function callGemini(prompt, systemInstruction = '', jsonMode = false, options = {}) {
  const apiKey = resolveApiKey(options.apiKey);

  if (!apiKey) {
    const missingKeyError = new Error('Missing Gemini API key');
    missingKeyError.code = 'MISSING_API_KEY';
    throw missingKeyError;
  }

  try {
    const payload = {
      contents: [{ parts: [{ text: prompt }] }],
      systemInstruction: { parts: [{ text: systemInstruction }] },
      generationConfig: {
        responseMimeType: jsonMode ? 'application/json' : 'text/plain',
      },
    };

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_GEMINI_MODEL}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );

    const data = await response.json();
    if (data.error) {
      throw new Error(data.error.message);
    }
    return data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response';
  } catch (error) {
    console.error('Gemini API Error:', error);
    throw error;
  }
}

export async function testApiKey(apiKey) {
  await callGemini("Say 'Hello, Web3 Builder!' in one sentence.", '', false, { apiKey });
  return true;
}
