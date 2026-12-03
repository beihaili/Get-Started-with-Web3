import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ArticlesPage from '../ArticlesPage';
import LanguageProvider from '../../i18n/LanguageProvider';
import { useUserStore } from '../../store/useUserStore';
import i18n from '../../i18n';
import { loadI18nSections } from '../../i18n/namespaceLoaders';

function renderArticlesPage(initialEntry = '/en/articles') {
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/:lang/articles"
          element={
            <LanguageProvider>
              <ArticlesPage />
            </LanguageProvider>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

describe('ArticlesPage', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
    await loadI18nSections(i18n, ['articles'], 'en');
    useUserStore.setState({ progress: { 'module-1-1-1': true } });
  });

  it('displays a completion badge on completed lessons only', () => {
    renderArticlesPage();

    const completedLink = screen.getByRole('link', { name: /Create Your First Web3 Identity/ });
    expect(within(completedLink).getByText('Completed')).toBeInTheDocument();

    const unfinishedLink = screen.getByRole('link', { name: /Send Your First Web3 Transaction/ });
    expect(within(unfinishedLink).queryByText('Completed')).not.toBeInTheDocument();
  });
});
