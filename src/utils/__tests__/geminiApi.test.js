import { afterEach, describe, expect, it, vi } from 'vitest';
import { callGemini, testApiKey } from '../geminiApi';

describe('geminiApi BYOK boundary', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('ignores VITE_GEMINI_API_KEY and rejects with MISSING_API_KEY when no user key is passed', async () => {
    vi.stubEnv('VITE_GEMINI_API_KEY', 'AIza-build-time-leaked-key');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(callGemini('What is a UTXO?')).rejects.toMatchObject({
      code: 'MISSING_API_KEY',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects whitespace-only or non-string user API keys without issuing network requests', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(callGemini('Hello', '', false, { apiKey: '   ' })).rejects.toMatchObject({
      code: 'MISSING_API_KEY',
    });
    await expect(callGemini('Hello', '', false, { apiKey: 12345 })).rejects.toMatchObject({
      code: 'MISSING_API_KEY',
    });
    await expect(callGemini('Hello', '', false, null)).rejects.toMatchObject({
      code: 'MISSING_API_KEY',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends the explicit user API key via x-goog-api-key header instead of URL query string', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({
        candidates: [{ content: { parts: [{ text: 'Proof of Work secures Bitcoin.' }] } }],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const text = await callGemini('Explain PoW', 'Be concise', true, {
      apiKey: '  AIza-user-byok-key  ',
    });

    expect(text).toBe('Proof of Work secures Bitcoin.');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent'
    );
    expect(url).not.toContain('key=');
    expect(url).not.toContain('AIza-user-byok-key');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({
      'Content-Type': 'application/json',
      'x-goog-api-key': 'AIza-user-byok-key',
    });
    expect(JSON.parse(init.body)).toEqual({
      contents: [{ parts: [{ text: 'Explain PoW' }] }],
      systemInstruction: { parts: [{ text: 'Be concise' }] },
      generationConfig: { responseMimeType: 'application/json' },
    });
  });

  it('surfaces API error messages and non-OK HTTP statuses', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: vi.fn().mockResolvedValue({ error: { message: 'API key not valid' } }),
      })
    );

    await expect(callGemini('Hi', '', false, { apiKey: 'bad-key' })).rejects.toThrow(
      'API key not valid'
    );

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 502,
        json: vi.fn().mockRejectedValue(new SyntaxError('Unexpected token')),
      })
    );

    await expect(callGemini('Hi', '', false, { apiKey: 'AIza-key' })).rejects.toThrow('502');
    expect(consoleSpy).toHaveBeenCalled();
  });

  it('verifies an explicit API key via testApiKey', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({
        candidates: [{ content: { parts: [{ text: 'Hello, Web3 Builder!' }] } }],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(testApiKey('AIza-valid-key')).resolves.toBe(true);
    expect(fetchMock.mock.calls[0][1].headers['x-goog-api-key']).toBe('AIza-valid-key');
  });
});
