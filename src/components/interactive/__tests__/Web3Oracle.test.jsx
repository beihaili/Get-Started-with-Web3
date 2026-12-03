import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Web3Oracle } from '../Web3Oracle';
import { HashVisualizer } from '../HashVisualizer';
import { WalletSimulator } from '../WalletSimulator';
import LanguageProvider from '../../../i18n/LanguageProvider';
import i18n from '../../../i18n';
import { loadI18nSections } from '../../../i18n/namespaceLoaders';

async function prepareTranslations(lang = 'en') {
  await i18n.changeLanguage(lang);
  await loadI18nSections(i18n, ['dashboard', 'landing'], lang);
}

function renderOracle(initialEntry = '/en/dashboard') {
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/:lang/dashboard"
          element={
            <LanguageProvider>
              <Web3Oracle />
            </LanguageProvider>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

describe('Web3Oracle', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    delete window.ethereum;
    await prepareTranslations('en');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete window.ethereum;
  });

  it('shows an inline message with Wallet Lab link instead of alert when no wallet is detected', async () => {
    const alertSpy = vi.fn();
    vi.stubGlobal('alert', alertSpy);

    renderOracle();
    fireEvent.click(screen.getByRole('button', { name: /Sign to Draw Fortune/i }));

    expect(await screen.findByText(/No browser wallet extension detected/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open Wallet Lab/i })).toHaveAttribute(
      'href',
      '/en/labs/wallet'
    );
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('shows an inline rejection notice when the user cancels wallet signing', async () => {
    window.ethereum = {
      request: vi.fn().mockRejectedValue({ code: 4001, message: 'User rejected request' }),
    };

    renderOracle();
    fireEvent.click(screen.getByRole('button', { name: /Sign to Draw Fortune/i }));

    expect(await screen.findByText(/Signature canceled/i)).toBeInTheDocument();
  });

  it('reveals a localized fortune when wallet signing succeeds', async () => {
    window.ethereum = {
      request: vi.fn().mockImplementation(async ({ method }) => {
        if (method === 'eth_requestAccounts') return ['0x1234567890abcdef'];
        if (method === 'personal_sign') return '0xabcdef05';
        return null;
      }),
    };

    renderOracle();
    fireEvent.click(screen.getByRole('button', { name: /Sign to Draw Fortune/i }));

    await waitFor(
      () => {
        expect(screen.getByRole('button', { name: /Try Again/i })).toBeInTheDocument();
      },
      { timeout: 2000 }
    );
  });
});

describe('Landing interactive demos localization', () => {
  beforeEach(async () => {
    await prepareTranslations('en');
  });

  it('renders HashVisualizer and WalletSimulator fully localized in English', () => {
    render(
      <div>
        <HashVisualizer />
        <WalletSimulator />
      </div>
    );

    expect(screen.getByText('Hash Visualizer')).toBeInTheDocument();
    expect(screen.getByText(/avalanche effect/i)).toBeInTheDocument();
    expect(screen.getByText('Wallet Simulator')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Connect Wallet/i })).toBeInTheDocument();
    expect(screen.getByText(/Your private key never leaves your device/i)).toBeInTheDocument();

    expect(screen.queryByText(/哈希可视化/)).not.toBeInTheDocument();
    expect(screen.queryByText(/钱包模拟器/)).not.toBeInTheDocument();
  });
});
