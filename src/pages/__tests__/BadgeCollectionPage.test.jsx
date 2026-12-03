import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import BadgeCollectionPage from '../BadgeCollectionPage';
import LanguageProvider from '../../i18n/LanguageProvider';
import { useUserStore } from '../../store/useUserStore';
import {
  ACHIEVEMENT_BADGES,
  SPECIAL_BADGES,
  getLocalizedBadge,
  resolveEarnedBadges,
} from '../../features/badges';
import i18n from '../../i18n';
import { loadI18nSections } from '../../i18n/namespaceLoaders';

async function prepareBadgeTranslations(lang = 'en') {
  await i18n.changeLanguage(lang);
  await loadI18nSections(i18n, ['badges', 'share'], lang);
}

function renderBadgePage(initialEntry = '/en/badges') {
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/:lang/badges"
          element={
            <LanguageProvider>
              <BadgeCollectionPage />
            </LanguageProvider>
          }
        />
        <Route
          path="/:lang/learn/:moduleId/:lessonId"
          element={<div data-testid="lesson-destination">Lesson page</div>}
        />
      </Routes>
    </MemoryRouter>
  );
}

describe('Badge localization helpers', () => {
  it('provides English title, description, and requirement for all 14 badges', () => {
    const allBadges = [...Object.values(ACHIEVEMENT_BADGES), ...Object.values(SPECIAL_BADGES)];
    expect(allBadges).toHaveLength(14);

    for (const badge of allBadges) {
      const en = getLocalizedBadge(badge, 'en');
      const zh = getLocalizedBadge(badge, 'zh');

      expect(en.title).toBeTruthy();
      expect(en.description).toBeTruthy();
      expect(en.requirement).toBeTruthy();
      expect(en.title).not.toMatch(/[\u4e00-\u9fff]/);
      expect(en.description).not.toMatch(/[\u4e00-\u9fff]/);
      expect(en.requirement).not.toMatch(/[\u4e00-\u9fff]/);

      expect(zh.title).toBe(badge.title);
      expect(zh.description).toBe(badge.description);
      expect(zh.requirement).toBe(badge.requirement);
    }
  });

  it('localizes resolveEarnedBadges when lang is provided while defaulting to zh', () => {
    const earned = { 'web3-pioneer': { moduleId: 'module-1', timestamp: 1778812000000 } };

    expect(resolveEarnedBadges(earned)[0].title).toBe('先锋开拓者');
    expect(resolveEarnedBadges(earned, 'en')[0].title).toBe('Web3 Pioneer');
  });
});

describe('BadgeCollectionPage', () => {
  beforeEach(async () => {
    await prepareBadgeTranslations('en');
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

  it('always renders the full badge wall with a guidance banner when 0 badges are earned', () => {
    renderBadgePage('/en/badges');

    // Guidance banner visible
    expect(screen.getByText('No badges yet')).toBeInTheDocument();
    expect(
      screen.getByText(/Click any module badge below to jump straight into its lessons/i)
    ).toBeInTheDocument();

    // All achievement and special badges still rendered in English
    expect(screen.getByText('Web3 Pioneer')).toBeInTheDocument();
    expect(screen.getByText('Ethereum Smart Account Builder')).toBeInTheDocument();
    expect(screen.getByText('Speed Runner')).toBeInTheDocument();
    expect(screen.getByText('Perfectionist')).toBeInTheDocument();
    expect(screen.getByText('Early Adopter')).toBeInTheDocument();

    // No Chinese user title or badge copy leaks on /en
    expect(screen.getByText('Explorer')).toBeInTheDocument();
    expect(screen.queryByText('新手探索者')).not.toBeInTheDocument();
    expect(screen.queryByText('先锋开拓者')).not.toBeInTheDocument();

    // Locked special badge is not a clickable button
    expect(screen.queryByRole('button', { name: /Early Adopter/i })).not.toBeInTheDocument();
  });

  it('computes real module progress and navigates to the first unfinished lesson when clicking a locked module badge', () => {
    useUserStore.setState({
      progress: { 'module-1-1-1': true, 'module-1-1-2': true },
      totalExperience: 200,
    });

    renderBadgePage('/en/badges');

    // 2 of 7 lessons = 29%
    expect(screen.getByLabelText('29%')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Web3 Pioneer/i }));
    expect(screen.getByTestId('lesson-destination')).toBeInTheDocument();
  });

  it('shows localized Earned status and opens ShareCard when clicking an earned badge', () => {
    useUserStore.setState({
      earnedBadges: {
        'web3-pioneer': { moduleId: 'module-1', timestamp: 1778812000000 },
      },
      totalExperience: 600,
      userTitle: 'Web3 学徒',
    });

    renderBadgePage('/en/badges');

    expect(screen.getByText('Web3 Apprentice')).toBeInTheDocument();
    expect(screen.queryByText('已获得')).not.toBeInTheDocument();
    expect(screen.getByText(/Earned •/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Web3 Pioneer/i }));
    expect(screen.getByRole('button', { name: /Save Image/i })).toBeInTheDocument();
  });
});
