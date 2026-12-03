import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const MAX_SEARCH_HISTORY = 5;

/**
 * 全局搜索弹窗状态管理
 * 仅持有开关状态、查询词和最近搜索历史；模糊检索结果与高亮索引由 SearchDialog 本地派生。
 */
export const useSearchStore = create(
  persist(
    (set, get) => ({
      isSearchOpen: false,
      searchQuery: '',
      searchHistory: [],

      openSearch: () => set({ isSearchOpen: true }),

      closeSearch: () =>
        set({
          isSearchOpen: false,
          searchQuery: '',
        }),

      setSearchQuery: (query) => set({ searchQuery: query }),

      addToHistory: (query) => {
        const trimmed = String(query || '').trim();
        if (!trimmed) return;

        const nextHistory = [
          trimmed,
          ...get().searchHistory.filter((item) => item !== trimmed),
        ].slice(0, MAX_SEARCH_HISTORY);

        set({ searchHistory: nextHistory });
      },

      clearHistory: () => set({ searchHistory: [] }),
    }),
    {
      name: 'web3-search-store',
      partialize: (state) => ({
        searchHistory: state.searchHistory,
      }),
    }
  )
);
