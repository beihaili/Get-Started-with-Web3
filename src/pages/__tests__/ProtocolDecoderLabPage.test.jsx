import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ProtocolDecoderLabPage from '../ProtocolDecoderLabPage';
import LanguageProvider from '../../i18n/LanguageProvider';
import i18n from '../../i18n';
import { loadI18nSections } from '../../i18n/namespaceLoaders';

async function prepareTranslations(language = 'en') {
  await i18n.changeLanguage(language);
  await loadI18nSections(i18n, ['protocolDecoderLab'], language);
}

function renderLab(initialEntry = '/en/labs/protocol-decoder') {
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/:lang/labs/protocol-decoder"
          element={
            <LanguageProvider>
              <ProtocolDecoderLabPage />
            </LanguageProvider>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

describe('ProtocolDecoderLabPage', () => {
  beforeEach(async () => {
    await prepareTranslations('en');
  });

  it('renders the default unlimited ERC-20 approve calldata with high-risk warning', () => {
    renderLab();

    expect(screen.getByRole('heading', { name: 'Web3 Protocol Decoder Lab' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Dashboard' })).toHaveAttribute(
      'href',
      '/en/dashboard'
    );
    expect(screen.getByTestId('calldata-risk-badge')).toHaveTextContent(/High Risk/);
    expect(screen.getByText(/approve\(address,uint256\)/)).toBeInTheDocument();
    expect(screen.getByText(/UNLIMITED_APPROVAL/)).toBeInTheDocument();
  });

  it('switches to safe ERC-20 transfer preset and drops risk level to low', () => {
    renderLab();

    fireEvent.click(screen.getByRole('button', { name: 'ERC-20 Transfer' }));
    expect(screen.getByTestId('calldata-risk-badge')).toHaveTextContent(/Low Risk/);
    expect(screen.getByText(/transfer\(address,uint256\)/)).toBeInTheDocument();
  });

  it('disassembles Genesis coinbase and Taproot scripts in Bitcoin Script tab', () => {
    renderLab();

    fireEvent.click(screen.getByRole('tab', { name: 'Bitcoin Script Disassembler' }));
    expect(screen.getByTestId('script-ascii-payload')).toHaveTextContent(/The Times 03\/Jan\/2009/);

    fireEvent.click(screen.getByRole('button', { name: 'Taproot P2TR' }));
    expect(screen.getByTestId('script-type-badge')).toHaveTextContent('P2TR');
  });

  it('inspects Bitcoin Taproot Bech32m and EVM Zero address in Address Inspector tab', () => {
    renderLab();

    fireEvent.click(screen.getByRole('tab', { name: 'Address Inspector' }));
    expect(screen.getByTestId('address-validity-badge')).toHaveTextContent('Valid Format');
    expect(screen.getByText(/bech32m ✓/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'EVM Zero / Burn Address' }));
    expect(screen.getByText(/permanently unrecoverable/i)).toBeInTheDocument();
  });

  it('renders multiple same-code warnings without React duplicate key errors', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      renderLab();
      const input = screen.getByLabelText(/EVM Transaction Calldata \(Hex\)/i);
      const doubleBurn =
        '0x23b872dd' +
        '0000000000000000000000000000000000000000000000000000000000000000' +
        '000000000000000000000000000000000000000000000000000000000000dead' +
        '0000000000000000000000000000000000000000000000000000000000000001';

      fireEvent.change(input, { target: { value: doubleBurn } });
      expect(screen.getAllByText(/BURN_OR_ZERO_ADDRESS/)).toHaveLength(2);
      expect(consoleErrorSpy).not.toHaveBeenCalled();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });
});
