import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import ReaderPage from '../ReaderPage';
import LanguageProvider from '../../i18n/LanguageProvider';
import i18n from '../../i18n';
import { loadI18nSections } from '../../i18n/namespaceLoaders';
import { useContentStore } from '../../store/useContentStore';
import { useUserStore } from '../../store/useUserStore';

const originalContentState = useContentStore.getState();

function LabStateInspector() {
  const location = useLocation();
  return <div data-testid="lab-from">{location.state?.from || ''}</div>;
}

async function prepareReaderTranslations() {
  await i18n.changeLanguage('en');
  await loadI18nSections(
    i18n,
    ['reader', 'markdown', 'quiz', 'ai', 'thankAuthor', 'share', 'sponsor'],
    'en'
  );
}

function renderReader(initialEntry = '/en/learn/module-1/1-2') {
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/:lang/learn/:moduleId/:lessonId"
          element={
            <LanguageProvider>
              <ReaderPage />
            </LanguageProvider>
          }
        />
        <Route path="/:lang/labs/wallet" element={<LabStateInspector />} />
        <Route path="/:lang/dashboard" element={<div>Dashboard Mock</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('ReaderPage mobile lesson drawer and UX flows', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useContentStore.setState(originalContentState);
  });

  beforeEach(async () => {
    await prepareReaderTranslations();
    localStorage.clear();
    useUserStore.setState({
      progress: {},
      earnedBadges: {},
      totalExperience: 0,
      userTitle: '新手探索者',
      studyStreak: 0,
      lastStudyDate: null,
      quizScores: {},
      firstActivityTimestamp: null,
      lastVisitedLesson: null,
    });
    useContentStore.setState({
      basePath: '/Get-Started-with-Web3/',
      fetchLessonContent: vi.fn().mockResolvedValue('# Mock lesson\n\nLesson body'),
    });
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({}),
    });
  });

  it('opens a focusable mobile lesson drawer with completion checkmarks and closes with Escape', async () => {
    useUserStore.setState({ progress: { 'module-1-1-1': true } });
    renderReader();

    expect(
      await screen.findByRole('heading', { name: 'Send Your First Web3 Transaction' })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open lesson list' }));

    const drawer = screen.getByRole('dialog', { name: 'Lessons in Web3 Quick Start' });
    const firstLessonLink = within(drawer).getByRole('link', {
      name: /Create Your First Web3 Identity/,
    });
    expect(firstLessonLink).toBeInTheDocument();
    expect(within(firstLessonLink).getByText('✓')).toBeInTheDocument();

    expect(
      within(drawer).getByRole('link', { name: /Send Your First Web3 Transaction/ })
    ).toHaveAttribute('aria-current', 'page');

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Close lesson list' })).toHaveFocus()
    );

    const closeButton = screen.getByRole('button', { name: 'Close lesson list' });
    const drawerLinks = within(drawer).getAllByRole('link');
    const lastDrawerLink = drawerLinks[drawerLinks.length - 1];

    fireEvent.keyDown(drawer, { key: 'Tab', shiftKey: true });
    expect(lastDrawerLink).toHaveFocus();

    fireEvent.keyDown(drawer, { key: 'Tab' });
    expect(closeButton).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(
      screen.queryByRole('dialog', { name: 'Lessons in Web3 Quick Start' })
    ).not.toBeInTheDocument();
  });

  it('uses horizontal swipes to move between lessons without changing the Prev/Next links', async () => {
    renderReader();

    expect(
      await screen.findByRole('heading', { name: 'Send Your First Web3 Transaction' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Previous Lesson/ })).toHaveAttribute(
      'href',
      '/en/learn/module-1/1-1'
    );
    expect(screen.getByRole('link', { name: /Next Lesson/ })).toHaveAttribute(
      'href',
      '/en/learn/module-1/1-3'
    );

    const reader = screen.getByRole('main');
    fireEvent.touchStart(reader, { touches: [{ clientX: 220, clientY: 120 }] });
    fireEvent.touchMove(reader, { touches: [{ clientX: 80, clientY: 125 }] });
    fireEvent.touchEnd(reader);

    expect(
      await screen.findByRole('heading', { name: 'Use Your First Web3 DApp' })
    ).toBeInTheDocument();

    fireEvent.touchStart(reader, { touches: [{ clientX: 80, clientY: 125 }] });
    fireEvent.touchMove(reader, { touches: [{ clientX: 220, clientY: 120 }] });
    fireEvent.touchEnd(reader);

    expect(
      await screen.findByRole('heading', { name: 'Send Your First Web3 Transaction' })
    ).toBeInTheDocument();
  });

  it('crosses module boundaries on last lesson and hides missing prev placeholder on first lesson', async () => {
    renderReader('/en/learn/module-1/1-7');

    expect(
      await screen.findByRole('heading', { name: 'Getting Started with Web3 Exchanges' })
    ).toBeInTheDocument();

    const nextModuleLink = screen.getByRole('link', {
      name: /Next Module: Bitcoin Tech — Cryptography & Data Layer/,
    });
    expect(nextModuleLink).toHaveAttribute('href', '/en/learn/module-2/2-1');

    cleanup();
    renderReader('/en/learn/module-1/1-1');
    expect(
      await screen.findByRole('heading', { name: 'Create Your First Web3 Identity' })
    ).toBeInTheDocument();
    expect(screen.queryByText('Previous Lesson')).not.toBeInTheDocument();
  });

  it('links internal labs with React Router state so lab pages can return to the lesson', async () => {
    renderReader('/en/learn/module-7/7-5');

    expect(
      await screen.findByRole('heading', { name: 'Wallet Interoperability & Signing Lab' })
    ).toBeInTheDocument();

    const labLink = screen.getByRole('link', { name: /Start Lab/ });
    expect(labLink).toHaveAttribute('href', '/en/labs/wallet');
    expect(labLink).not.toHaveAttribute('target');
    expect(labLink).not.toHaveAttribute('rel');

    fireEvent.click(labLink);
    expect(await screen.findByTestId('lab-from')).toHaveTextContent('/en/learn/module-7/7-5');
  });

  it('records lastVisitedLesson, tracks manual completion cleanly, and allows undo via toast or toggle', async () => {
    const gtag = vi.fn();
    vi.stubGlobal('gtag', gtag);
    renderReader();

    expect(
      await screen.findByRole('heading', { name: 'Send Your First Web3 Transaction' })
    ).toBeInTheDocument();

    expect(useUserStore.getState().lastVisitedLesson).toEqual({
      moduleId: 'module-1',
      lessonId: '1-2',
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Mark as Complete' })[0]);

    expect(gtag).toHaveBeenCalledWith(
      'event',
      'lesson_complete',
      expect.objectContaining({
        event_category: 'learning',
        language: 'en',
        module_id: 'module-1',
        lesson_id: '1-2',
        completion_source: 'manual',
      })
    );
    const analyticsPayload = gtag.mock.calls[0][2];
    expect(analyticsPayload).not.toHaveProperty('quiz_score');
    expect(useUserStore.getState().progress['module-1-1-2']).toBe(true);

    // Undo via non-blocking toast
    const toast = screen.getByRole('status');
    fireEvent.click(within(toast).getByRole('button', { name: 'Undo' }));
    expect(useUserStore.getState().progress['module-1-1-2']).toBeUndefined();

    // Mark again and toggle off via header completed button
    fireEvent.click(screen.getAllByRole('button', { name: 'Mark as Complete' })[0]);
    expect(useUserStore.getState().progress['module-1-1-2']).toBe(true);
    fireEvent.click(screen.getAllByRole('button', { name: /Completed/i })[0]);
    expect(useUserStore.getState().progress['module-1-1-2']).toBeUndefined();
  });

  it('renders friendly recovery actions on load error and retries cleanly', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce('# Recovered Lesson\n\nBack online');
    useContentStore.setState({ fetchLessonContent: fetchMock });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    renderReader('/en/learn/module-1/1-2');

    expect(await screen.findByText(/We couldn't load this lesson right now/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /View on GitHub/i })).toHaveAttribute(
      'href',
      expect.stringContaining('en/Web3QuickStart/02_FirstWeb3Transaction')
    );

    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

    expect(
      await screen.findByRole('heading', { name: 'Send Your First Web3 Transaction' })
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('renders a not-found card with back-to-courses link when the lesson does not exist', async () => {
    renderReader('/en/learn/module-999/999-1');

    expect(await screen.findByRole('heading', { name: 'Course not found' })).toBeInTheDocument();
    const dashboardLinks = screen.getAllByRole('link', { name: /Back to Courses/i });
    expect(dashboardLinks.some((el) => el.getAttribute('href') === '/en/dashboard')).toBe(true);
  });
});
