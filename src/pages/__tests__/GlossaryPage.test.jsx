import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import GlossaryPage from '../GlossaryPage';
import LanguageProvider from '../../i18n/LanguageProvider';
import i18n from '../../i18n';
import { loadI18nSections } from '../../i18n/namespaceLoaders';

function renderGlossaryPage(initialEntry = '/en/glossary') {
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/:lang/glossary"
          element={
            <LanguageProvider>
              <GlossaryPage />
            </LanguageProvider>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

describe('GlossaryPage', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
    await loadI18nSections(i18n, ['glossary'], 'en');
  });

  it('shows inline clear-search button and resets filters from empty state', () => {
    renderGlossaryPage();

    const searchInput = screen.getByPlaceholderText('Search terms...');
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'zzzz-nonexistent-term' } });
    expect(screen.getByRole('button', { name: 'Clear search' })).toBeInTheDocument();
    expect(screen.getByText('No matching terms')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(searchInput).toHaveValue('');
    expect(screen.queryByText('No matching terms')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'DeFi' }));
    fireEvent.change(searchInput, { target: { value: 'zzzz-nonexistent-term' } });
    expect(screen.getByText('No matching terms')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(searchInput).toHaveValue('');
    expect(screen.queryByText('No matching terms')).not.toBeInTheDocument();
  });
});
