import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import SearchDialog from '../SearchDialog';
import LanguageProvider from '../../i18n/LanguageProvider';
import i18n from '../../i18n';
import { loadI18nSections } from '../../i18n/namespaceLoaders';
import { useSearchStore } from '../../store/useSearchStore';

async function prepareSearchTranslations() {
  await i18n.changeLanguage('en');
  await loadI18nSections(i18n, ['search'], 'en');
}

function renderSearchDialog() {
  render(
    <MemoryRouter initialEntries={['/en']}>
      <Routes>
        <Route
          path="/:lang"
          element={
            <LanguageProvider>
              <SearchDialog />
            </LanguageProvider>
          }
        />
        <Route path="/:lang/learn/:moduleId/:lessonId" element={<div>lesson route</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('SearchDialog analytics', () => {
  beforeEach(async () => {
    vi.unstubAllGlobals();
    localStorage.clear();
    document.title = 'Search analytics test';
    useSearchStore.setState({
      isSearchOpen: true,
      searchQuery: '',
      searchHistory: [],
    });
    await prepareSearchTranslations();
  });

  it('tracks search result selection without sending the raw query text', async () => {
    const gtag = vi.fn();
    vi.stubGlobal('gtag', gtag);

    renderSearchDialog();

    const input = await screen.findByRole('textbox', { name: 'Search courses' });
    fireEvent.change(input, { target: { value: '交易' } });
    fireEvent.click(
      await screen.findByRole('option', { name: 'Send Your First Web3 Transaction' })
    );

    await waitFor(() =>
      expect(gtag).toHaveBeenCalledWith(
        'event',
        'search_result_select',
        expect.objectContaining({
          event_category: 'content_discovery',
          language: 'en',
          query_length: 2,
          module_id: 'module-1',
          lesson_id: '1-2',
          result_rank: 1,
        })
      )
    );

    const eventPayload = gtag.mock.calls.find((call) => call[1] === 'search_result_select')?.[2];
    expect(eventPayload).not.toHaveProperty('search_term');
    expect(eventPayload).not.toHaveProperty('query');
  });

  it('matches English lesson titles directly when searching in English', async () => {
    renderSearchDialog();

    const input = await screen.findByRole('textbox', { name: 'Search courses' });
    fireEvent.change(input, { target: { value: 'Account Abstraction' } });

    expect(
      await screen.findByRole('option', { name: 'Account Abstraction & Smart Wallets' })
    ).toBeInTheDocument();
  });

  it('shows recent searches and starter quick jumps when query is empty, and clears history', async () => {
    useSearchStore.setState({
      isSearchOpen: true,
      searchQuery: '',
      searchHistory: ['Bitcoin', 'Wallet'],
    });

    renderSearchDialog();

    expect(await screen.findByText('Recent searches')).toBeInTheDocument();
    expect(screen.getByText('Quick jumps')).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: /Create Your First Web3 Identity/ })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: /Lesson 01: Cryptography Fundamentals/ })
    ).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Lesson 15: Bitcoin Wallets/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Bitcoin' }));
    expect(useSearchStore.getState().searchQuery).toBe('Bitcoin');

    fireEvent.click(screen.getByRole('button', { name: 'Clear search input' }));
    expect(useSearchStore.getState().searchQuery).toBe('');
    expect(useSearchStore.getState().isSearchOpen).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(useSearchStore.getState().searchHistory).toEqual([]);
  });

  it('ignores Enter during IME composition and restores focus on close', async () => {
    const triggerButton = document.createElement('button');
    triggerButton.textContent = 'Open trigger';
    document.body.appendChild(triggerButton);
    triggerButton.focus();

    useSearchStore.setState({
      isSearchOpen: false,
      searchQuery: '',
      searchHistory: [],
    });

    renderSearchDialog();
    act(() => {
      useSearchStore.getState().openSearch();
    });

    const input = await screen.findByRole('textbox', { name: 'Search courses' });
    fireEvent.change(input, { target: { value: '交易' } });

    const composingEvent = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(composingEvent, 'isComposing', { value: true });
    input.dispatchEvent(composingEvent);

    expect(useSearchStore.getState().isSearchOpen).toBe(true);

    fireEvent.keyDown(input, { key: 'Escape' });
    await waitFor(() => expect(useSearchStore.getState().isSearchOpen).toBe(false));
    expect(triggerButton).toHaveFocus();

    document.body.removeChild(triggerButton);
  });
});
