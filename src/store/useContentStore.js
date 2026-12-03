import { create } from 'zustand';
import { APP_BASE_PATH, buildGithubRawUrl } from '../config/siteConfig';

/**
 * 课程内容与图片尺寸元数据会话缓存
 * 注意：当前选中的模块/课时以路由参数（/:lang/learn/:moduleId/:lessonId）为唯一事实源。
 */
const MAX_CACHE_ENTRIES = 50;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const looksLikeHtmlDocument = (content) => {
  const normalized = content.trimStart().toLowerCase();
  return normalized.startsWith('<!doctype html') || normalized.startsWith('<html');
};

const getLessonContentUrls = (basePath, lang, lessonPath) => [
  `${basePath}content/${lang}/${lessonPath}/README.md`,
  `${basePath}content/${lang}/${lessonPath}/README.MD`,
  buildGithubRawUrl(`${lang}/${lessonPath}/README.md`),
  buildGithubRawUrl(`${lang}/${lessonPath}/README.MD`),
];

export const useContentStore = create((set, get) => ({
  // 课程内容缓存 { cacheKey: { content, timestamp } }
  contentCache: {},

  // 正在进行的课程请求 { cacheKey: Promise }
  pendingFetches: {},

  // 图片宽高元数据缓存（按 basePath 缓存，避免每次切课重复请求）
  imageMetadataByBasePath: {},
  pendingImageMetadataFetches: {},

  // 加载状态
  contentLoading: false,
  fetchError: null,

  // 基础路径配置
  basePath: APP_BASE_PATH,

  fetchLessonContent: async (lang, lessonPath) => {
    const cacheKey = `${lang}/${lessonPath}`;
    const { contentCache, pendingFetches } = get();

    if (contentCache[cacheKey]) {
      return contentCache[cacheKey].content;
    }

    if (pendingFetches[cacheKey]) {
      return pendingFetches[cacheKey];
    }

    const fetchPromise = (async () => {
      set({ contentLoading: true, fetchError: null });

      try {
        let content = null;
        let lastStatus = 'unknown';

        for (const url of getLessonContentUrls(get().basePath, lang, lessonPath)) {
          const response = await fetch(url);
          lastStatus = response.status;

          if (!response.ok) {
            continue;
          }

          const responseText = await response.text();
          if (looksLikeHtmlDocument(responseText)) {
            continue;
          }

          content = responseText;
          break;
        }

        if (content === null) {
          throw new Error(`Failed to fetch content: ${lastStatus}`);
        }

        const currentCache = { ...get().contentCache };
        const keys = Object.keys(currentCache);
        if (keys.length >= MAX_CACHE_ENTRIES) {
          const oldest = keys.reduce((a, b) =>
            currentCache[a].timestamp < currentCache[b].timestamp ? a : b
          );
          delete currentCache[oldest];
        }

        currentCache[cacheKey] = { content, timestamp: Date.now() };

        set({
          contentCache: currentCache,
          contentLoading: false,
        });

        return content;
      } catch (error) {
        set({
          fetchError: error.message,
          contentLoading: false,
        });
        throw error;
      } finally {
        const pending = { ...get().pendingFetches };
        delete pending[cacheKey];
        set({ pendingFetches: pending });
      }
    })();

    set({
      pendingFetches: { ...get().pendingFetches, [cacheKey]: fetchPromise },
    });

    return fetchPromise;
  },

  fetchImageMetadata: async () => {
    const basePath = get().basePath;
    const cached = get().imageMetadataByBasePath[basePath];
    if (cached) {
      return cached;
    }

    const pending = get().pendingImageMetadataFetches[basePath];
    if (pending) {
      return pending;
    }

    const metadataPromise = (async () => {
      try {
        const response = await fetch(`${basePath}content/image-metadata.json`);
        const metadata = response.ok ? await response.json() : {};
        set((state) => ({
          imageMetadataByBasePath: {
            ...state.imageMetadataByBasePath,
            [basePath]: metadata,
          },
        }));
        return metadata;
      } catch (error) {
        console.warn('Failed to load image metadata:', error);
        return {};
      } finally {
        const nextPending = { ...get().pendingImageMetadataFetches };
        delete nextPending[basePath];
        set({ pendingImageMetadataFetches: nextPending });
      }
    })();

    set((state) => ({
      pendingImageMetadataFetches: {
        ...state.pendingImageMetadataFetches,
        [basePath]: metadataPromise,
      },
    }));

    return metadataPromise;
  },

  clearCache: () =>
    set({
      contentCache: {},
      imageMetadataByBasePath: {},
    }),

  getCachedContent: (lessonPath) => get().contentCache[lessonPath],

  removeCachedContent: (lessonPath) => {
    const newCache = { ...get().contentCache };
    delete newCache[lessonPath];
    set({ contentCache: newCache });
  },

  getCacheSize: () => Object.keys(get().contentCache).length,

  cleanOldCache: () => {
    const now = Date.now();
    const newCache = Object.entries(get().contentCache).reduce((acc, [key, value]) => {
      if (now - value.timestamp < SEVEN_DAYS_MS) {
        acc[key] = value;
      }
      return acc;
    }, {});

    set({ contentCache: newCache });
  },
}));
