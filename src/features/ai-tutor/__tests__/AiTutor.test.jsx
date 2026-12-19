import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AiTutor from '../AiTutor';
import i18n from '../../../i18n';
import { loadI18nSections } from '../../../i18n/namespaceLoaders';
import { useAppStore } from '../../../store/useAppStore';

vi.mock('../../../utils/geminiApi', () => ({
  callGemini: vi.fn(),
}));

import { callGemini } from '../../../utils/geminiApi';

describe('AiTutor', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
    await loadI18nSections(i18n, ['ai'], 'en');
    localStorage.clear();
    useAppStore.setState({ geminiApiKey: '', apiKeySet: false });
    vi.clearAllMocks();
  });

  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await i18n.changeLanguage('zh');
  });

  it('stays in BYOK key setup mode even if VITE_GEMINI_API_KEY is present in env', () => {
    vi.stubEnv('VITE_GEMINI_API_KEY', 'AIza-build-time-leaked-key');
    render(<AiTutor lessonContext="UTXO model overview" />);

    fireEvent.click(screen.getByRole('button', { name: 'AI Tutor' }));

    expect(screen.getByText(/Enter a Gemini API Key to enable AI Tutor/i)).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Ask me anything...')).not.toBeInTheDocument();
  });

  it('shows inline API key setup instead of alert and lets users save a local key', async () => {
    const alertSpy = vi.fn();
    vi.stubGlobal('alert', alertSpy);
    render(<AiTutor lessonContext="UTXO model overview" />);

    fireEvent.click(screen.getByRole('button', { name: 'AI Tutor' }));

    expect(screen.getByText(/Enter a Gemini API Key to enable AI Tutor/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Get a key from Google AI Studio/i })).toHaveAttribute(
      'href',
      'https://aistudio.google.com/apikey'
    );

    const keyInput = screen.getByPlaceholderText(/Paste Gemini API Key/i);
    fireEvent.change(keyInput, { target: { value: 'AIza-test-key' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Key' }));

    expect(useAppStore.getState().geminiApiKey).toBe('AIza-test-key');
    expect(screen.getByPlaceholderText('Ask me anything...')).toBeInTheDocument();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('sends messages, guards IME Enter, closes on Escape, and allows clearing saved key', async () => {
    useAppStore.setState({ geminiApiKey: 'AIza-saved-key', apiKeySet: true });
    callGemini.mockResolvedValueOnce('A UTXO is an unspent transaction output.');

    render(<AiTutor lessonContext="Bitcoin UTXO basics" />);

    fireEvent.click(screen.getByRole('button', { name: 'AI Tutor' }));

    const chatInput = screen.getByPlaceholderText('Ask me anything...');
    fireEvent.change(chatInput, { target: { value: 'What is UTXO?' } });

    // IME composing Enter should not send
    fireEvent.keyDown(chatInput, { key: 'Enter', isComposing: true });
    expect(callGemini).not.toHaveBeenCalled();

    // Regular Enter sends
    fireEvent.keyDown(chatInput, { key: 'Enter' });

    await waitFor(() => {
      expect(screen.getByText('A UTXO is an unspent transaction output.')).toBeInTheDocument();
    });
    expect(callGemini).toHaveBeenCalledWith(
      expect.stringContaining('What is UTXO?'),
      expect.any(String),
      false,
      { apiKey: 'AIza-saved-key' }
    );

    // Manage & clear saved key
    fireEvent.click(screen.getByRole('button', { name: 'Manage API Key' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear Saved Key' }));
    expect(useAppStore.getState().geminiApiKey).toBe('');
    expect(screen.getByText(/Enter a Gemini API Key to enable AI Tutor/i)).toBeInTheDocument();

    // Escape closes panel
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'AI Tutor' })).not.toBeInTheDocument();
  });

  it('localizes MISSING_API_KEY errors from callGemini', async () => {
    useAppStore.setState({ geminiApiKey: 'AIza-saved-key', apiKeySet: true });
    const missingErr = new Error('Missing Gemini API key');
    missingErr.code = 'MISSING_API_KEY';
    callGemini.mockRejectedValueOnce(missingErr);

    render(<AiTutor lessonContext="Ethereum gas" />);

    fireEvent.click(screen.getByRole('button', { name: 'AI Tutor' }));
    const chatInput = screen.getByPlaceholderText('Ask me anything...');
    fireEvent.change(chatInput, { target: { value: 'What is gas?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    await waitFor(() => {
      expect(
        screen.getByText(/AI Tutor requires a Gemini API Key to be configured\./i)
      ).toBeInTheDocument();
    });
  });
});
