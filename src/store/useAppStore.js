import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * AI 助教与客户端 API Key 状态管理
 */
export const useAppStore = create(
  persist(
    (set) => ({
      geminiApiKey: '',
      apiKeySet: false,

      setGeminiApiKey: (key) => {
        const normalizedKey = String(key || '').trim();
        set({
          geminiApiKey: normalizedKey,
          apiKeySet: Boolean(normalizedKey),
        });
      },

      clearGeminiApiKey: () =>
        set({
          geminiApiKey: '',
          apiKeySet: false,
        }),
    }),
    {
      name: 'web3-app-store',
      partialize: (state) => ({
        geminiApiKey: state.geminiApiKey,
        apiKeySet: state.apiKeySet,
      }),
    }
  )
);
