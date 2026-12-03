import { describe, it, expect, beforeEach } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import ThemeToggle from '../ThemeToggle';
import { useThemeStore } from '../../store/useThemeStore';
import i18n from '../../i18n';

describe('ThemeToggle', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
    useThemeStore.getState().setTheme('dark');
  });

  it('should render a button with localized accessible label and title', async () => {
    const { rerender } = render(<ThemeToggle />);
    const button = screen.getByRole('button', { name: 'Switch to light mode' });
    expect(button).toHaveAttribute('title', 'Switch to light mode');

    await act(async () => {
      await i18n.changeLanguage('zh');
    });
    rerender(<ThemeToggle />);
    expect(screen.getByRole('button', { name: '切换到浅色模式' })).toHaveAttribute(
      'title',
      '切换到浅色模式'
    );
  });

  it('should toggle theme on click and update label', () => {
    render(<ThemeToggle />);
    fireEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }));
    expect(useThemeStore.getState().theme).toBe('light');
    expect(screen.getByRole('button', { name: 'Switch to dark mode' })).toBeInTheDocument();
  });
});
