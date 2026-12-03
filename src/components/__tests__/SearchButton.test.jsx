import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import SearchButton from '../SearchButton';
import { useSearchStore } from '../../store/useSearchStore';
import { getSearchShortcutLabel } from '../../utils/platform';
import i18n from '../../i18n';

describe('SearchButton & platform shortcut detection', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
    useSearchStore.setState({ isSearchOpen: false, searchQuery: '' });
  });

  it('detects Apple vs non-Apple search shortcut labels', () => {
    expect(getSearchShortcutLabel({ platform: 'MacIntel' })).toBe('⌘K');
    expect(getSearchShortcutLabel({ userAgent: 'iPhone OS 17_0' })).toBe('⌘K');
    expect(getSearchShortcutLabel({ platform: 'Win32' })).toBe('Ctrl+K');
    expect(getSearchShortcutLabel({ platform: 'Linux x86_64' })).toBe('Ctrl+K');
  });

  it('opens search dialog on click in both compact and full modes', () => {
    const { rerender } = render(<SearchButton compact />);
    fireEvent.click(screen.getByRole('button', { name: 'Search courses' }));
    expect(useSearchStore.getState().isSearchOpen).toBe(true);

    useSearchStore.setState({ isSearchOpen: false });
    rerender(<SearchButton />);
    expect(screen.getByText(/⌘K|Ctrl\+K/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Search courses' }));
    expect(useSearchStore.getState().isSearchOpen).toBe(true);
  });
});
