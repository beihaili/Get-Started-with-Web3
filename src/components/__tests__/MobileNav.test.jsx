import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import MobileNav from '../MobileNav';
import i18n from '../../i18n';

function renderMobileNav(props = {}) {
  return render(
    <MemoryRouter initialEntries={['/en/dashboard']}>
      <Routes>
        <Route
          path="/:lang/dashboard"
          element={<MobileNav items={[{ label: 'Glossary', to: '/en/glossary' }]} {...props} />}
        />
      </Routes>
    </MemoryRouter>
  );
}

describe('MobileNav', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('supports hideFrom="md" on both trigger and drawer wrapper', () => {
    renderMobileNav({ hideFrom: 'md' });

    const trigger = screen.getByRole('button', { name: 'Open menu' });
    expect(trigger.className).toContain('md:hidden');
    expect(trigger.className).not.toContain('sm:hidden');

    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Open menu' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog.parentElement?.className).toContain('md:hidden');
  });

  it('focuses close button on open, closes on Escape, and restores focus', async () => {
    await i18n.changeLanguage('zh');
    renderMobileNav();

    const trigger = screen.getByRole('button', { name: '打开菜单' });
    trigger.focus();
    fireEvent.click(trigger);

    const closeButton = screen.getByRole('button', { name: '关闭菜单' });
    expect(closeButton).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
