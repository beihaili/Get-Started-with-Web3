import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import DashboardPage from '../DashboardPage';
import LanguageProvider from '../../i18n/LanguageProvider';
import { useUserStore } from '../../store/useUserStore';
import { buildProgressExport } from '../../utils/progressExport';
import i18n from '../../i18n';
import { loadI18nSections } from '../../i18n/namespaceLoaders';

async function prepareDashboardTranslations() {
  await i18n.changeLanguage('en');
  await loadI18nSections(i18n, ['dashboard'], 'en');
}

function renderDashboard(initialEntry = '/en/dashboard') {
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/:lang/dashboard"
          element={
            <LanguageProvider>
              <DashboardPage />
            </LanguageProvider>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

function createProgressFile(payload, name = 'web3-progress.json') {
  return new File([JSON.stringify(payload)], name, {
    type: 'application/json',
  });
}

function uploadImportFile(file) {
  fireEvent.change(screen.getByLabelText('Import progress file'), {
    target: { files: [file] },
  });
}

describe('DashboardPage progress export', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    await prepareDashboardTranslations();

    localStorage.clear();
    useUserStore.setState({
      progress: { 'module-1-1-1': true, 'module-2-2-1': true },
      earnedBadges: {
        starter: { moduleId: 'module-1', timestamp: 1778812000000 },
      },
      totalExperience: 1200,
      userTitle: 'Web3 学徒',
      studyStreak: 4,
      lastStudyDate: 'Fri May 15 2026',
      quizScores: {
        '1-1': { score: 3, total: 3, isPerfect: true },
      },
      firstActivityTimestamp: 1778810000000,
    });
  });

  it('downloads a parseable JSON progress snapshot with today in the filename', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-05-15T09:30:00.000Z'));

    const createdUrls = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      createdUrls.push(blob);
      return 'blob:progress-export';
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const clickedLinks = [];
    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName, options) => {
      const element = originalCreateElement(tagName, options);
      if (tagName.toLowerCase() === 'a') {
        vi.spyOn(element, 'click').mockImplementation(() => {
          clickedLinks.push({
            download: element.download,
            href: element.href,
          });
        });
      }
      return element;
    });

    renderDashboard();
    fireEvent.click(screen.getByRole('button', { name: /export progress/i }));

    expect(clickedLinks).toEqual([
      {
        download: 'web3-progress-2026-05-15.json',
        href: 'blob:progress-export',
      },
    ]);

    const exportedText = await createdUrls[0].text();
    const exportedJson = JSON.parse(exportedText);

    expect(exportedJson).toMatchObject({
      version: 1,
      exportedAt: '2026-05-15T09:30:00.000Z',
      data: {
        progress: { 'module-1-1-1': true, 'module-2-2-1': true },
        earnedBadges: {
          starter: { moduleId: 'module-1', timestamp: 1778812000000 },
        },
        totalExperience: 1200,
        userTitle: 'Web3 学徒',
        studyStreak: 4,
        lastStudyDate: 'Fri May 15 2026',
        quizScores: {
          '1-1': { score: 3, total: 3, isPerfect: true },
        },
        firstActivityTimestamp: 1778810000000,
      },
    });

    expect(screen.getByText('Progress export started.')).toBeInTheDocument();
  });

  it('hides the export button when user has no progress', () => {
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

    renderDashboard();

    expect(screen.queryByRole('button', { name: /export progress/i })).not.toBeInTheDocument();
  });
});

describe('DashboardPage progress import', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    await prepareDashboardTranslations();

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
  });

  it('shows a friendly error for invalid JSON files', async () => {
    const invalidFile = new File(['{not json'], 'broken.json', { type: 'application/json' });

    renderDashboard();
    uploadImportFile(invalidFile);

    expect(
      await screen.findByText('Could not read this progress file. Choose a valid JSON export.')
    ).toBeInTheDocument();
    expect(useUserStore.getState().progress).toEqual({});
  });

  it('rejects unsupported export versions with an inline error', async () => {
    renderDashboard();
    uploadImportFile(createProgressFile({ version: 999, data: {} }));

    expect(
      await screen.findByText('This progress file uses an unsupported version.')
    ).toBeInTheDocument();
    expect(useUserStore.getState().progress).toEqual({});
  });

  it('imports an exported progress snapshot when local progress is empty', async () => {
    const exportedState = {
      progress: { 'module-1-1-1': true },
      earnedBadges: { starter: { moduleId: 'module-1', timestamp: 1778812000000 } },
      totalExperience: 1200,
      userTitle: 'Web3 学徒',
      studyStreak: 4,
      lastStudyDate: 'Fri May 15 2026',
      quizScores: { '1-1': { score: 3, total: 3, isPerfect: true } },
      firstActivityTimestamp: 1778810000000,
    };
    const file = createProgressFile(buildProgressExport(exportedState));

    renderDashboard();
    uploadImportFile(file);

    expect(await screen.findByText('Progress imported.')).toBeInTheDocument();
    expect(useUserStore.getState()).toMatchObject(exportedState);
  });

  it('prompts with local vs incoming summary, focuses Merge, and applies the merge choice', async () => {
    useUserStore.setState({
      progress: { 'module-1-1-1': true },
      earnedBadges: {},
      totalExperience: 500,
      userTitle: 'Web3 学徒',
      studyStreak: 2,
      lastStudyDate: 'Thu May 14 2026',
      quizScores: {},
      firstActivityTimestamp: 1778800000000,
    });
    const incoming = {
      progress: { 'module-2-2-1': true, 'module-2-2-2': true },
      earnedBadges: { bitcoin: { moduleId: 'module-2', timestamp: 1778812000000 } },
      totalExperience: 900,
      userTitle: 'Web3 进阶者',
      studyStreak: 1,
      lastStudyDate: 'Fri May 15 2026',
      quizScores: { '2-1': { score: 3, total: 3, isPerfect: true } },
      firstActivityTimestamp: 1778790000000,
    };

    renderDashboard();
    uploadImportFile(createProgressFile(buildProgressExport(incoming)));

    expect(await screen.findByRole('dialog', { name: 'Import progress' })).toBeInTheDocument();
    expect(screen.getByText('1 lessons done · 500 XP')).toBeInTheDocument();
    expect(screen.getByText('2 lessons done · 900 XP')).toBeInTheDocument();

    const mergeButton = screen.getByRole('button', { name: 'Merge (Recommended)' });
    expect(mergeButton).toHaveFocus();
    fireEvent.click(mergeButton);

    expect(await screen.findByText('Progress merged.')).toBeInTheDocument();
    expect(useUserStore.getState()).toMatchObject({
      progress: { 'module-1-1-1': true, 'module-2-2-1': true, 'module-2-2-2': true },
      earnedBadges: { bitcoin: { moduleId: 'module-2', timestamp: 1778812000000 } },
      totalExperience: 900,
      userTitle: 'Web3 进阶者',
      studyStreak: 2,
      lastStudyDate: 'Fri May 15 2026',
      quizScores: { '2-1': { score: 3, total: 3, isPerfect: true } },
      firstActivityTimestamp: 1778790000000,
    });
  });

  it('closes import dialog on Escape and supports undoing Replace All', async () => {
    useUserStore.setState({
      progress: { 'module-1-1-1': true },
      earnedBadges: {},
      totalExperience: 500,
      userTitle: 'Web3 学徒',
      studyStreak: 2,
      lastStudyDate: 'Thu May 14 2026',
      quizScores: {},
      firstActivityTimestamp: 1778800000000,
    });
    const incoming = {
      progress: { 'module-2-2-1': true },
      earnedBadges: {},
      totalExperience: 100,
      userTitle: '新手探索者',
      studyStreak: 1,
      lastStudyDate: 'Fri May 15 2026',
      quizScores: {},
      firstActivityTimestamp: 1778810000000,
    };

    renderDashboard();

    // First open dialog and cancel via Escape
    uploadImportFile(createProgressFile(buildProgressExport(incoming)));
    expect(await screen.findByRole('dialog', { name: 'Import progress' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Progress import canceled.')).toBeInTheDocument();

    // Re-open dialog, click Replace All, then click Undo replace
    uploadImportFile(createProgressFile(buildProgressExport(incoming)));
    expect(await screen.findByRole('dialog', { name: 'Import progress' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Replace All' }));

    expect(await screen.findByText('Progress imported.')).toBeInTheDocument();
    expect(useUserStore.getState().totalExperience).toBe(100);

    fireEvent.click(screen.getByRole('button', { name: 'Undo replace' }));
    expect(screen.getByText('Replace undone. Previous progress restored.')).toBeInTheDocument();
    expect(useUserStore.getState().totalExperience).toBe(500);
    expect(useUserStore.getState().progress).toEqual({ 'module-1-1-1': true });
  }, 15000);
});

describe('DashboardPage UX discovery & resume', () => {
  beforeEach(async () => {
    await prepareDashboardTranslations();
    useUserStore.setState({
      progress: { 'module-1-1-1': true },
      earnedBadges: {},
      totalExperience: 1200,
      userTitle: 'Web3 学徒',
      studyStreak: 3,
      lastStudyDate: 'Fri May 15 2026',
      quizScores: {},
      firstActivityTimestamp: 1778810000000,
      lastVisitedLesson: { moduleId: 'module-1', lessonId: '1-2' },
    });
  });

  it('renders localized user title, resume banner, nav links, and interactive labs strip', () => {
    renderDashboard();

    expect(screen.getByText('Web3 Apprentice')).toBeInTheDocument();
    expect(screen.queryByText('Web3 学徒')).not.toBeInTheDocument();

    // Resume banner points to lesson 1-2
    expect(screen.getByText('Continue where you left off')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Continue Learning/i })).toHaveAttribute(
      'href',
      '/en/learn/module-1/1-2'
    );

    // Header links for Glossary & Articles
    expect(screen.getByRole('link', { name: 'Glossary' })).toHaveAttribute('href', '/en/glossary');
    expect(screen.getByRole('link', { name: 'Articles' })).toHaveAttribute('href', '/en/articles');

    // All 4 interactive labs quick-access cards
    expect(screen.getByRole('link', { name: /Wallet Interop Lab/i })).toHaveAttribute(
      'href',
      '/en/labs/wallet'
    );
    expect(screen.getByRole('link', { name: /SIWE Identity Lab/i })).toHaveAttribute(
      'href',
      '/en/labs/siwe'
    );
    expect(screen.getByRole('link', { name: /Account Abstraction Lab/i })).toHaveAttribute(
      'href',
      '/en/labs/account-abstraction'
    );
    expect(screen.getByRole('link', { name: /L2 & Bridge Risk Lab/i })).toHaveAttribute(
      'href',
      '/en/labs/l2-risk'
    );
    expect(screen.getByRole('link', { name: /Bitcoin Script Stack Debugger/i })).toHaveAttribute(
      'href',
      '/en/labs/bitcoin-script'
    );
    expect(screen.getByRole('link', { name: /EIP-712 & EVM Calldata Lab/i })).toHaveAttribute(
      'href',
      '/en/labs/eip712-calldata'
    );

    // Module anchors exist
    expect(document.getElementById('module-1')).toBeInTheDocument();
  });
});
