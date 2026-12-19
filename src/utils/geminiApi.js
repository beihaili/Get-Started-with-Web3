const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_GEMINI_MODEL}:generateContent`;

function resolveApiKey(explicitApiKey) {
  if (typeof explicitApiKey !== 'string') {
    return '';
  }
  return explicitApiKey.trim();
}

export async function callGemini(prompt, systemInstruction = '', jsonMode = false, options = {}) {
  const apiKey = resolveApiKey(options?.apiKey);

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

    const response = await fetch(GEMINI_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(payload),
    });

    let data = null;
    try {
      data = await response.json();
    } catch {
      if (!response.ok) {
        throw new Error(`Gemini API request failed (${response.status})`);
      }
      throw new Error('Invalid JSON response from Gemini API');
    }

    if (data?.error?.message) {
      throw new Error(data.error.message);
    }
    if (!response.ok) {
      throw new Error(`Gemini API request failed (${response.status})`);
    }
    return data?.candidates?.[0]?.content?.parts?.[0]?.text || 'No response';
  } catch (error) {
    console.error('Gemini API Error:', error);
    throw error;
  }
}

export async function testApiKey(apiKey) {
  await callGemini("Say 'Hello, Web3 Builder!' in one sentence.", '', false, { apiKey });
  return true;
}
