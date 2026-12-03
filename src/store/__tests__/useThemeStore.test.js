import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from '@testing-library/react';
import { detectSystemTheme, useThemeStore } from '../useThemeStore';

describe('useThemeStore', () => {
  beforeEach(() => {
    useThemeStore.setState({ theme: 'dark', hasUserPreference: false });
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete window.matchMedia;
  });

  it('should default to dark theme', () => {
    expect(useThemeStore.getState().theme).toBe('dark');
  });

  it('should detect OS light theme when matchMedia reports prefers-color-scheme: light', () => {
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: query === '(prefers-color-scheme: light)',
    }));
    expect(detectSystemTheme()).toBe('light');

    window.matchMedia = vi.fn().mockImplementation(() => ({ matches: false }));
    expect(detectSystemTheme()).toBe('dark');
  });

  it('should toggle theme and mark user preference', () => {
    act(() => useThemeStore.getState().toggleTheme());
    expect(useThemeStore.getState().theme).toBe('light');
    expect(useThemeStore.getState().hasUserPreference).toBe(true);
    act(() => useThemeStore.getState().toggleTheme());
    expect(useThemeStore.getState().theme).toBe('dark');
  });

  it('should set theme directly and mark user preference', () => {
    act(() => useThemeStore.getState().setTheme('light'));
    expect(useThemeStore.getState().theme).toBe('light');
    expect(useThemeStore.getState().hasUserPreference).toBe(true);
  });

  it('should apply system theme changes only before manual override', () => {
    act(() => useThemeStore.getState().setSystemTheme('light'));
    expect(useThemeStore.getState().theme).toBe('light');
    expect(useThemeStore.getState().hasUserPreference).toBe(false);

    act(() => useThemeStore.getState().setTheme('dark'));
    act(() => useThemeStore.getState().setSystemTheme('light'));
    expect(useThemeStore.getState().theme).toBe('dark');
  });

  it('should expose isDark computed property', () => {
    expect(useThemeStore.getState().isDark()).toBe(true);
    act(() => useThemeStore.getState().setTheme('light'));
    expect(useThemeStore.getState().isDark()).toBe(false);
  });
});
