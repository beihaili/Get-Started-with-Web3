import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export function detectSystemTheme() {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
}

/**
 * 主题状态管理
 * 无手动偏好时跟随系统 prefers-color-scheme（不可用时回退 dark）；
 * 手动切换后持久化到 localStorage 且不再被系统变更覆盖。
 */
export const useThemeStore = create(
  persist(
    (set, get) => ({
      theme: detectSystemTheme(),
      hasUserPreference: false,

      toggleTheme: () =>
        set((state) => ({
          theme: state.theme === 'dark' ? 'light' : 'dark',
          hasUserPreference: true,
        })),

      setTheme: (theme) => set({ theme, hasUserPreference: true }),

      setSystemTheme: (theme) => set((state) => (state.hasUserPreference ? state : { theme })),

      isDark: () => get().theme === 'dark',
    }),
    {
      name: 'web3-theme-store',
      partialize: (state) => ({
        theme: state.theme,
        hasUserPreference: state.hasUserPreference,
      }),
      merge: (persistedState, currentState) => {
        if (!persistedState || typeof persistedState !== 'object') {
          return currentState;
        }
        const hasUserPreference =
          typeof persistedState.hasUserPreference === 'boolean'
            ? persistedState.hasUserPreference
            : persistedState.theme === 'dark' || persistedState.theme === 'light';
        return {
          ...currentState,
          ...persistedState,
          hasUserPreference,
          theme: hasUserPreference
            ? persistedState.theme || currentState.theme
            : detectSystemTheme(),
        };
      },
    }
  )
);
