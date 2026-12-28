import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import BitcoinScriptLabPage from '../BitcoinScriptLabPage';
import LanguageProvider from '../../i18n/LanguageProvider';
import i18n from '../../i18n';
import { loadI18nSections } from '../../i18n/namespaceLoaders';

async function prepareTranslations(language = 'en') {
  await i18n.changeLanguage(language);
  await loadI18nSections(i18n, ['bitcoinScriptLab'], language);
}

function renderLab(initialEntry = '/en/labs/bitcoin-script') {
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/:lang/labs/bitcoin-script"
          element={
            <LanguageProvider>
              <BitcoinScriptLabPage />
            </LanguageProvider>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

describe('BitcoinScriptLabPage', () => {
  beforeEach(async () => {
    await prepareTranslations('en');
  });

  it('steps forward, back, runs to end, and resets on P2PKH preset', () => {
    renderLab();

    expect(
      screen.getByRole('heading', { name: 'Bitcoin Script Stack Debugger' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Dashboard' })).toHaveAttribute(
      'href',
      '/en/dashboard'
    );
    expect(screen.getByTestId('step-counter')).toHaveTextContent('Step 0 / 8');

    // Step forward -> pushes signature onto Main Stack
    fireEvent.click(screen.getByRole('button', { name: 'Step Forward' }));
    expect(screen.getByTestId('step-counter')).toHaveTextContent('Step 1 / 8');
    expect(screen.getByTestId('main-stack-panel')).toHaveTextContent('1 item(s)');
    expect(screen.getByTestId('tape-token-0')).toHaveAttribute('data-active', 'true');

    // Step back -> returns to Step 0
    fireEvent.click(screen.getByRole('button', { name: 'Step Back' }));
    expect(screen.getByTestId('step-counter')).toHaveTextContent('Step 0 / 8');
    expect(screen.getByTestId('main-stack-panel')).toHaveTextContent('Stack is empty');

    // Run to End -> passes P2PKH
    fireEvent.click(screen.getByRole('button', { name: 'Run to End' }));
    expect(screen.getByTestId('step-explanation-card')).toHaveTextContent(/SCRIPT VALID/);

    // Reset -> back to Step 0
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByTestId('step-counter')).toHaveTextContent('Step 0 / 8');
  });

  it('demonstrates P2SH 2-of-3 multisig and the OP_CHECKMULTISIG dummy bug', () => {
    renderLab();

    fireEvent.click(screen.getByRole('button', { name: /P2SH 2-of-3 Multisig/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Run to End' }));
    expect(screen.getByTestId('step-explanation-card')).toHaveTextContent(/SCRIPT VALID/);

    // Trigger Missing OP_0 Dummy Bug
    fireEvent.click(screen.getByRole('button', { name: /Bug: Missing OP_0/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Run to End' }));
    expect(screen.getByTestId('step-explanation-card')).toHaveTextContent(/DUMMY_ELEMENT_MISSING/);
  });

  it('supports CLTV/CSV timelocks, HTLC branches, and Alt Stack visibility', () => {
    renderLab();

    // Timelock CLTV & CSV
    fireEvent.click(screen.getByRole('button', { name: /CLTV \/ CSV Timelock/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Run to End' }));
    expect(screen.getByTestId('step-explanation-card')).toHaveTextContent(/SCRIPT VALID/);

    fireEvent.click(screen.getByRole('button', { name: /CSV \(Relative Block Age\)/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Run to End' }));
    expect(screen.getByTestId('step-explanation-card')).toHaveTextContent(/SCRIPT VALID/);

    // HTLC claim & refund
    fireEvent.click(screen.getByRole('button', { name: /HTLC/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Run to End' }));
    expect(screen.getByTestId('step-explanation-card')).toHaveTextContent(/SCRIPT VALID/);

    // Custom Script + Alt Stack
    fireEvent.click(screen.getByRole('button', { name: /Custom Script \+ Alt Stack/i }));
    // Step 4 executes OP_TOALTSTACK -> Alt Stack receives item
    for (let i = 0; i < 4; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'Step Forward' }));
    }
    expect(screen.getByTestId('alt-stack-panel')).toHaveTextContent('1 item(s)');
  });
});
