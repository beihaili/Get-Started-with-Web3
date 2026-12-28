import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Eip712CalldataLabPage from '../Eip712CalldataLabPage';
import LanguageProvider from '../../i18n/LanguageProvider';
import i18n from '../../i18n';
import { loadI18nSections } from '../../i18n/namespaceLoaders';

async function prepareTranslations(language = 'en') {
  await i18n.changeLanguage(language);
  await loadI18nSections(i18n, ['eip712CalldataLab'], language);
}

function renderLab(initialEntry = '/en/labs/eip712-calldata') {
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/:lang/labs/eip712-calldata"
          element={
            <LanguageProvider>
              <Eip712CalldataLabPage />
            </LanguageProvider>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

describe('Eip712CalldataLabPage', () => {
  beforeEach(async () => {
    await prepareTranslations('en');
  });

  it('renders Calldata Builder & Decoder with 4-byte selector, 32-byte word breakdown, and unlimited approval warning', () => {
    renderLab();

    expect(screen.getByRole('heading', { name: 'EIP-712 & EVM Calldata Lab' })).toBeInTheDocument();
    expect(screen.getByTestId('decoded-selector')).toHaveTextContent('0x095ea7b3');
    expect(screen.getByTestId('calldata-risk-badge')).toHaveTextContent(/High Risk/);
    expect(screen.getByText(/UNLIMITED_APPROVAL/)).toBeInTheDocument();
    expect(screen.getByTestId('abi-word-0')).toBeInTheDocument();
    expect(screen.getByTestId('abi-word-1')).toBeInTheDocument();
  });

  it('switches across ERC-20 transfer, permit, and dynamic array presets cleanly', () => {
    renderLab();

    fireEvent.click(screen.getByRole('button', { name: 'ERC-20 transfer' }));
    expect(screen.getByTestId('decoded-selector')).toHaveTextContent('0xa9059cbb');
    expect(screen.getByTestId('calldata-risk-badge')).toHaveTextContent(/Low Risk/);

    fireEvent.click(screen.getByRole('button', { name: 'EIP-2612 permit' }));
    expect(screen.getByTestId('decoded-selector')).toHaveTextContent('0xd505accf');

    fireEvent.click(screen.getByRole('button', { name: /Dynamic Arrays/i }));
    expect(screen.getByTestId('decoded-selector')).toHaveTextContent('0x88d695b2');
    expect(screen.getAllByText(/dynamic offset/i).length).toBeGreaterThanOrEqual(2);
  });

  it('evaluates EIP-712 phishing alerts and canonical Mail spec digest accurately', () => {
    renderLab();

    fireEvent.click(screen.getByRole('tab', { name: /EIP-712 Typed Data/i }));
    expect(screen.getByTestId('eip712-risk-badge')).toHaveTextContent(/Critical Phishing Alert/);
    expect(screen.getByText(/UNLIMITED_PERMIT_VALUE/)).toBeInTheDocument();
    expect(screen.getByText(/CHAIN_ID_MISMATCH/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /EIP-712 Spec Vector \(Mail\)/i }));
    expect(screen.getByTestId('eip712-signing-digest')).toHaveTextContent(
      '0xbe609aee343fb3c4b28e1df9e632fca64fcfaede20f02e86244efddf30957bd2'
    );
    expect(screen.getByTestId('eip712-risk-badge')).toHaveTextContent(/Low Risk/);
  });
});
