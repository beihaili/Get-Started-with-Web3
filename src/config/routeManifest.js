import { COURSE_DATA } from './courseData.js';
import {
  LEGACY_REDIRECT_LANGUAGE,
  SITE_BASE_URL,
  SUPPORTED_LANGUAGES,
  buildLocalizedPath,
  buildSiteUrl,
  isSupportedLanguage,
  stripBasePath,
} from './siteConfig.js';

/**
 * 权威路由注册表（浏览器路由、按需 i18n 加载、Sitemap 与 SSG 预渲染共享单一事实源）
 * 注意：保持纯 JS 零 React/DOM 依赖，确保 Node 构建脚本可直接安全导入。
 */
export const STATIC_ROUTES = [
  {
    id: 'landing',
    path: '',
    i18nSections: ['landing', 'support', 'donation', 'sponsor'],
    legacyRedirect: false,
  },
  {
    id: 'dashboard',
    path: 'dashboard',
    i18nSections: ['dashboard'],
    legacyRedirect: true,
  },
  {
    id: 'badges',
    path: 'badges',
    i18nSections: ['badges', 'share'],
    legacyRedirect: true,
  },
  {
    id: 'articles',
    path: 'articles',
    i18nSections: ['articles'],
    legacyRedirect: true,
  },
  {
    id: 'support',
    path: 'support',
    i18nSections: ['support', 'donation'],
    legacyRedirect: true,
  },
  {
    id: 'contributors',
    path: 'contributors',
    i18nSections: ['contributors', 'support'],
    legacyRedirect: true,
  },
  {
    id: 'glossary',
    path: 'glossary',
    i18nSections: ['glossary'],
    legacyRedirect: true,
  },
  {
    id: 'walletLab',
    path: 'labs/wallet',
    i18nSections: ['walletLab'],
    legacyRedirect: true,
  },
  {
    id: 'siweLab',
    path: 'labs/siwe',
    i18nSections: ['siweLab'],
    legacyRedirect: true,
  },
  {
    id: 'accountAbstractionLab',
    path: 'labs/account-abstraction',
    i18nSections: ['accountAbstractionLab'],
    legacyRedirect: true,
  },
  {
    id: 'l2RiskLab',
    path: 'labs/l2-risk',
    i18nSections: ['l2RiskLab'],
    legacyRedirect: true,
  },
  {
    id: 'protocolDecoderLab',
    path: 'labs/protocol-decoder',
    i18nSections: ['protocolDecoderLab'],
    legacyRedirect: true,
  },
  {
    id: 'bitcoinScriptLab',
    path: 'labs/bitcoin-script',
    i18nSections: ['bitcoinScriptLab'],
    legacyRedirect: true,
  },
  {
    id: 'eip712CalldataLab',
    path: 'labs/eip712-calldata',
    i18nSections: ['eip712CalldataLab'],
    legacyRedirect: true,
  },
];

export const DYNAMIC_ROUTES = [
  {
    id: 'reader',
    path: 'learn/:moduleId/:lessonId',
    prefix: 'learn/',
    i18nSections: ['reader', 'markdown', 'quiz', 'ai', 'thankAuthor', 'share', 'sponsor'],
    legacyRedirect: true,
  },
];

export const LEGACY_REDIRECT_ROUTES = [...STATIC_ROUTES, ...DYNAMIC_ROUTES]
  .filter((route) => route.legacyRedirect && route.path)
  .map((route) => ({
    id: route.id,
    from: `/${route.path}`,
    to: `/${LEGACY_REDIRECT_LANGUAGE}/${route.path}`,
  }));

export function getCourseLessonRoutePaths(courseData = COURSE_DATA) {
  return courseData.flatMap((module) =>
    (module.lessons || []).map((lesson) => `/learn/${module.id}/${lesson.id}`)
  );
}

export function buildSitemapUrls(
  courseData = COURSE_DATA,
  siteBaseUrl = SITE_BASE_URL,
  languages = SUPPORTED_LANGUAGES
) {
  const lessonPaths = getCourseLessonRoutePaths(courseData);
  const urls = [];

  for (const lang of languages) {
    for (const route of STATIC_ROUTES) {
      urls.push(buildSiteUrl(buildLocalizedPath(lang, route.path), siteBaseUrl));
    }

    for (const lessonPath of lessonPaths) {
      urls.push(buildSiteUrl(buildLocalizedPath(lang, lessonPath), siteBaseUrl));
    }
  }

  return urls;
}

export function getPrerenderRoutes(courseData = COURSE_DATA, languages = SUPPORTED_LANGUAGES) {
  const lessonPaths = getCourseLessonRoutePaths(courseData);
  const routes = ['/'];

  for (const lang of languages) {
    for (const route of STATIC_ROUTES) {
      routes.push(buildLocalizedPath(lang, route.path));
    }

    for (const lessonPath of lessonPaths) {
      routes.push(buildLocalizedPath(lang, lessonPath));
    }
  }

  return routes;
}

export function resolveRouteI18nSections(pathname = '/') {
  const cleanPath = stripBasePath(pathname).replace(/\/+$/, '');
  const segments = cleanPath.split('/').filter(Boolean);

  if (segments.length === 0) {
    return STATIC_ROUTES[0].i18nSections;
  }

  const subSegments = isSupportedLanguage(segments[0]) ? segments.slice(1) : segments;
  const subPath = subSegments.join('/');

  const matchedStatic = STATIC_ROUTES.find((route) => route.path === subPath);
  if (matchedStatic) {
    return matchedStatic.i18nSections;
  }

  const matchedDynamic = DYNAMIC_ROUTES.find(
    (route) => subPath === route.prefix.replace(/\/$/, '') || subPath.startsWith(route.prefix)
  );
  if (matchedDynamic) {
    return matchedDynamic.i18nSections;
  }

  return [];
}
