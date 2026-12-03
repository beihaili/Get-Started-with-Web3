import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LandingPage from '../LandingPage';
import LanguageProvider from '../../i18n/LanguageProvider';
import i18n from '../../i18n';
import { loadI18nSections } from '../../i18n/namespaceLoaders';
import { useUserStore } from '../../store/useUserStore';

vi.mock('../../components/animations', () => ({
  MouseSpotlight: () => null,
  ParticleBackground: () => null,
}));

vi.mock('../../components/interactive', () => ({
  HashVisualizer: () => <div data-testid="hash-visualizer" />,
  WalletSimulator: () => <div data-testid="wallet-simulator" />,
}));

vi.mock('../../components/DonationSection', () => ({
  default: () => <section data-testid="donation-section" />,
}));

vi.mock('../../components/SponsorSection', () => ({
  default: () => <section data-testid="sponsor-section" />,
}));

async function prepareLandingTranslations() {
  await i18n.changeLanguage('en');
  await loadI18nSections(i18n, ['landing', 'support', 'donation', 'sponsor'], 'en');
}

function renderLandingPage() {
  render(
    <MemoryRouter initialEntries={['/en']}>
      <Routes>
        <Route
          path="/:lang"
          element={
            <LanguageProvider>
              <LandingPage />
            </LanguageProvider>
          }
        />
        <Route path="/:lang/dashboard" element={<div>dashboard route</div>} />
        <Route path="/:lang/learn/:moduleId/:lessonId" element={<div>lesson route</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('LandingPage analytics', () => {
  beforeEach(async () => {
    vi.unstubAllGlobals();
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
      configurable: true,
    });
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
    await prepareLandingTranslations();
  });

  it('tracks the hero start-learning CTA', () => {
    const gtag = vi.fn();
    vi.stubGlobal('gtag', gtag);
    renderLandingPage();

    fireEvent.click(screen.getByRole('link', { name: 'Start Learning' }));

    expect(gtag).toHaveBeenCalledWith(
      'event',
      'cta_click',
      expect.objectContaining({
        event_category: 'growth',
        cta_id: 'start_learning',
        placement: 'landing_hero',
        language: 'en',
      })
    );
  });

  it('tracks GitHub repository CTA clicks', () => {
    const gtag = vi.fn();
    vi.stubGlobal('gtag', gtag);
    renderLandingPage();

    fireEvent.click(screen.getAllByRole('link', { name: /GitHub/i })[0]);

    expect(gtag).toHaveBeenCalledWith(
      'event',
      'cta_click',
      expect.objectContaining({
        event_category: 'growth',
        cta_id: 'github_repo',
        placement: 'landing_hero',
        destination_hostname: 'github.com',
      })
    );
  });

  it('tracks AI-native entrypoint clicks', () => {
    const gtag = vi.fn();
    vi.stubGlobal('gtag', gtag);
    renderLandingPage();

    fireEvent.click(screen.getByRole('link', { name: /llms.txt/i }));

    expect(gtag).toHaveBeenCalledWith(
      'event',
      'ai_entrypoint_click',
      expect.objectContaining({
        event_category: 'ai_native',
        entrypoint: 'llms.txt',
        placement: 'landing_ai_agent_entry',
      })
    );
  });

  it('copies the MCP command on click and tracks analytics', async () => {
    const gtag = vi.fn();
    vi.stubGlobal('gtag', gtag);
    renderLandingPage();

    const copyBtn = screen.getByRole('button', { name: /npm run mcp:web3/i });
    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith('npm run mcp:web3');
      expect(screen.getByText('Copied')).toBeInTheDocument();
    });

    expect(gtag).toHaveBeenCalledWith(
      'event',
      'ai_entrypoint_click',
      expect.objectContaining({
        event_category: 'ai_native',
        entrypoint: 'mcp_command',
      })
    );
  });

  it('shows smart resume CTA, module deep-links, localized user title, and top/footer navigation', () => {
    const gtag = vi.fn();
    vi.stubGlobal('gtag', gtag);
    useUserStore.setState({
      progress: { 'module-1-1-1': true },
      totalExperience: 600,
      userTitle: 'Web3 学徒',
      lastVisitedLesson: { moduleId: 'module-1', lessonId: '1-2' },
    });

    renderLandingPage();

    // Localized English user title (no Chinese)
    expect(screen.getByText(/Web3 Apprentice · 600 XP/)).toBeInTheDocument();
    expect(screen.queryByText(/Web3 学徒/)).not.toBeInTheDocument();

    // Top nav & footer links
    expect(screen.getAllByRole('link', { name: 'Glossary' })[0]).toHaveAttribute(
      'href',
      '/en/glossary'
    );
    expect(screen.getAllByRole('link', { name: 'Articles' })[0]).toHaveAttribute(
      'href',
      '/en/articles'
    );
    expect(screen.getAllByRole('link', { name: 'Labs' })[0]).toHaveAttribute(
      'href',
      '/en/labs/wallet'
    );
    expect(screen.getByRole('link', { name: 'Contributors' })).toHaveAttribute(
      'href',
      '/en/contributors'
    );

    // Module-1 card links directly to first unfinished lesson 1-2 and shows progress
    const module1Link = screen.getByRole('link', { name: /Web3 Quick Start/i });
    expect(module1Link).toHaveAttribute('href', '/en/learn/module-1/1-2');
    expect(screen.getByText('1/7 done')).toBeInTheDocument();

    // Smart resume hero CTA preserves start_learning analytics and links to lesson 1-2
    const resumeCta = screen.getByRole('link', {
      name: /Continue: Send Your First Web3 Transaction/i,
    });
    expect(resumeCta).toHaveAttribute('href', '/en/learn/module-1/1-2');
    expect(screen.getByRole('link', { name: 'Browse All Courses' })).toHaveAttribute(
      'href',
      '/en/dashboard'
    );

    fireEvent.click(resumeCta);
    expect(gtag).toHaveBeenCalledWith(
      'event',
      'cta_click',
      expect.objectContaining({
        cta_id: 'start_learning',
        placement: 'landing_hero',
      })
    );
  });
});
