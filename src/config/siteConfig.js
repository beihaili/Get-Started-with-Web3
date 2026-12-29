export const DEFAULT_SITE_BASE_URL = 'https://web3.bhbtc.xyz';
export const DEFAULT_BASE_PATH = '/';

export const SUPPORTED_LANGUAGES = ['zh', 'en'];
export const DEFAULT_LANGUAGE = 'en';
export const LEGACY_REDIRECT_LANGUAGE = 'zh';
export const PREFERRED_LANGUAGE_STORAGE_KEY = 'web3-preferred-lang';

export const GITHUB_USERNAME =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GITHUB_USERNAME) || 'beihaili';
export const GITHUB_REPO =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GITHUB_REPO) ||
  'Get-Started-with-Web3';
export const GITHUB_BRANCH =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GITHUB_BRANCH) || 'main';

export const GITHUB_REPO_URL = `https://github.com/${GITHUB_USERNAME}/${GITHUB_REPO}`;
export const GITHUB_BLOB_BASE_URL = `${GITHUB_REPO_URL}/blob/${GITHUB_BRANCH}`;
export const GITHUB_RAW_BASE_URL = `https://raw.githubusercontent.com/${GITHUB_USERNAME}/${GITHUB_REPO}/${GITHUB_BRANCH}`;
export const GITHUB_API_REPO_URL = `https://api.github.com/repos/${GITHUB_USERNAME}/${GITHUB_REPO}`;
export const GITHUB_SPONSORS_URL = `https://github.com/sponsors/${GITHUB_USERNAME}`;

export const PUBLIC_REST_API_ORIGIN = 'https://get-started-with-web3.vercel.app';
export const PUBLIC_REST_API_BASE_URL = `${PUBLIC_REST_API_ORIGIN}/api/v1`;

const LEGACY_REPO_PATH_PREFIX = /^\/Get-Started-with-Web3(?=\/|$)/;

export function normalizeSiteBaseUrl(value, fallback = DEFAULT_SITE_BASE_URL) {
  const raw = String(value || fallback).trim();
  return raw.replace(/\/+$/, '');
}

export function normalizeBasePath(value, fallback = DEFAULT_BASE_PATH) {
  const raw = String(value || fallback).trim();
  if (!raw || raw === '/') return '/';
  return `/${raw.replace(/^\/+|\/+$/g, '')}/`;
}

export function joinBasePath(basePath, routePath = '/') {
  const normalizedBasePath = normalizeBasePath(basePath);
  const normalizedRoute = `/${String(routePath || '/').replace(/^\/+/, '')}`;
  if (normalizedBasePath === '/') return normalizedRoute;
  return `${normalizedBasePath.replace(/\/$/, '')}${normalizedRoute}`;
}

export function stripBasePath(pathname = '/', basePath = APP_BASE_PATH) {
  let clean = String(pathname || '/');
  const normalizedBase = normalizeBasePath(basePath).replace(/\/$/, '');

  if (normalizedBase && clean.startsWith(normalizedBase)) {
    clean = clean.slice(normalizedBase.length) || '/';
  }

  clean = clean.replace(LEGACY_REPO_PATH_PREFIX, '') || '/';
  return clean.startsWith('/') ? clean : `/${clean}`;
}

export function buildSiteUrl(routePath = '/', siteBaseUrl = DEFAULT_SITE_BASE_URL) {
  const baseUrl = normalizeSiteBaseUrl(siteBaseUrl);
  const normalizedRoute = `/${String(routePath || '/').replace(/^\/+/, '')}`;
  if (normalizedRoute === '/') return `${baseUrl}/`;
  return `${baseUrl}${normalizedRoute}`;
}

export function isSupportedLanguage(language) {
  return SUPPORTED_LANGUAGES.includes(language);
}

export function normalizeLanguage(language, fallback = DEFAULT_LANGUAGE) {
  const prefix = String(language || '')
    .trim()
    .toLowerCase()
    .split(/[-_]/)[0];
  if (prefix === 'zh') return 'zh';
  if (prefix === 'en') return 'en';
  return fallback;
}

export function getAlternateLanguage(language) {
  return normalizeLanguage(language) === 'en' ? 'zh' : 'en';
}

export function getHtmlLang(language) {
  return normalizeLanguage(language) === 'zh' ? 'zh-CN' : 'en';
}

export function getOgLocale(language) {
  return normalizeLanguage(language) === 'zh' ? 'zh_CN' : 'en_US';
}

export function detectBrowserLanguage(navigatorLike = globalThis.navigator) {
  const rawLang = navigatorLike?.language || DEFAULT_LANGUAGE;
  return normalizeLanguage(rawLang, DEFAULT_LANGUAGE);
}

export function getPreferredLanguage(storageLike) {
  try {
    const storage =
      storageLike ?? (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
    const stored = storage?.getItem?.(PREFERRED_LANGUAGE_STORAGE_KEY);
    return isSupportedLanguage(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function savePreferredLanguage(language, storageLike) {
  if (!isSupportedLanguage(language)) return false;
  try {
    const storage =
      storageLike ?? (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
    storage?.setItem?.(PREFERRED_LANGUAGE_STORAGE_KEY, language);
    return true;
  } catch {
    return false;
  }
}

export function buildLocalizedPath(language, routePath = '') {
  const lang = normalizeLanguage(language);
  const cleanSubPath = String(routePath || '').replace(/^\/+|\/+$/g, '');
  return cleanSubPath ? `/${lang}/${cleanSubPath}` : `/${lang}`;
}

export function buildLocalizedSeoUrls(language, routePath = '', siteBaseUrl = SITE_BASE_URL) {
  const lang = normalizeLanguage(language);
  const alternateLang = getAlternateLanguage(lang);
  return {
    lang,
    alternateLang,
    canonicalUrl: buildSiteUrl(buildLocalizedPath(lang, routePath), siteBaseUrl),
    alternateUrl: buildSiteUrl(buildLocalizedPath(alternateLang, routePath), siteBaseUrl),
  };
}

export function buildGithubBlobUrl(relativePath = '') {
  const cleanPath = String(relativePath || '').replace(/^\/+/, '');
  return cleanPath ? `${GITHUB_BLOB_BASE_URL}/${cleanPath}` : GITHUB_BLOB_BASE_URL;
}

export function buildGithubRawUrl(relativePath = '') {
  const cleanPath = String(relativePath || '').replace(/^\/+/, '');
  return cleanPath ? `${GITHUB_RAW_BASE_URL}/${cleanPath}` : GITHUB_RAW_BASE_URL;
}

export const SITE_BASE_URL = normalizeSiteBaseUrl(
  typeof import.meta !== 'undefined' ? import.meta.env?.VITE_SITE_BASE_URL : undefined
);
export const APP_BASE_PATH = normalizeBasePath(
  typeof import.meta !== 'undefined' ? import.meta.env?.VITE_BASE_PATH : undefined
);
export const SITE_DISPLAY_HOST = new URL(`${SITE_BASE_URL}/`).host;
