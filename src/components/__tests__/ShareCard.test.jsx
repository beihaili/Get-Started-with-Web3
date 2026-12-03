import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ShareCard from '../ShareCard';
import i18n from '../../i18n';
import { loadI18nSections } from '../../i18n/namespaceLoaders';
import { useUserStore } from '../../store/useUserStore';

vi.mock('html2canvas', () => ({
  default: vi.fn(),
}));

import html2canvas from 'html2canvas';

function renderShareCard(initialEntry, onClose = vi.fn()) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/:lang/*" element={<ShareCard onClose={onClose} />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('ShareCard', () => {
  beforeEach(async () => {
    localStorage.clear();
    useUserStore.setState({
      progress: {},
      earnedBadges: { 'web3-pioneer': { moduleId: 'module-1', timestamp: Date.now() } },
      totalExperience: 600,
      userTitle: 'Web3 学徒',
      studyStreak: 3,
      lastStudyDate: null,
      quizScores: {},
      firstActivityTimestamp: null,
    });
    vi.clearAllMocks();
  });

  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    await i18n.changeLanguage('zh');
  });

  it('localizes user title and copy on /en and /zh routes', async () => {
    await i18n.changeLanguage('en');
    await loadI18nSections(i18n, ['share'], 'en');

    renderShareCard('/en/badges');
    expect(screen.getByRole('dialog', { name: 'Learning Achievement Card' })).toHaveAttribute(
      'aria-modal',
      'true'
    );
    expect(screen.getByText('Web3 Apprentice')).toBeInTheDocument();

    cleanup();
    await i18n.changeLanguage('zh');
    await loadI18nSections(i18n, ['share'], 'zh');

    renderShareCard('/zh/badges');
    expect(screen.getByRole('dialog', { name: 'Web3 学习成就卡' })).toBeInTheDocument();
    expect(screen.getByText('Web3 学徒')).toBeInTheDocument();
  });

  it('closes on backdrop click and Escape key, but not on card click', async () => {
    await i18n.changeLanguage('en');
    await loadI18nSections(i18n, ['share'], 'en');

    const onClose = vi.fn();
    renderShareCard('/en/badges', onClose);

    const dialog = screen.getByRole('dialog');
    fireEvent.click(screen.getByText('Get Started with Web3'));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('shows inline error alert if html2canvas fails', async () => {
    await i18n.changeLanguage('en');
    await loadI18nSections(i18n, ['share'], 'en');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    html2canvas.mockRejectedValueOnce(new Error('Canvas blocked'));

    renderShareCard('/en/badges');

    fireEvent.click(screen.getByRole('button', { name: /Save Image/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Failed to generate the image/i);
    });
  });
});
