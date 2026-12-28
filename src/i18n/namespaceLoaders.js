import enCommon from './locales/en/common.json';
import enError from './locales/en/error.json';
import enNav from './locales/en/nav.json';
import zhCommon from './locales/zh/common.json';
import zhError from './locales/zh/error.json';
import zhNav from './locales/zh/nav.json';
import { resolveRouteI18nSections } from '../config/routeManifest.js';
import { normalizeLanguage } from '../config/siteConfig.js';

export const EAGER_I18N_SECTIONS = ['common', 'nav', 'error'];

export const I18N_SECTIONS = [
  'common',
  'nav',
  'landing',
  'dashboard',
  'reader',
  'badges',
  'ai',
  'quiz',
  'search',
  'share',
  'articles',
  'support',
  'contributors',
  'donation',
  'sponsor',
  'thankAuthor',
  'error',
  'markdown',
  'glossary',
  'walletLab',
  'siweLab',
  'accountAbstractionLab',
  'l2RiskLab',
  'protocolDecoderLab',
  'bitcoinScriptLab',
  'eip712CalldataLab',
];

const eagerI18nResources = {
  en: {
    translation: {
      common: enCommon,
      nav: enNav,
      error: enError,
    },
  },
  zh: {
    translation: {
      common: zhCommon,
      nav: zhNav,
      error: zhError,
    },
  },
};

export function getEagerI18nResources() {
  return structuredClone(eagerI18nResources);
}

const localeSectionLoaders = import.meta.glob([
  './locales/*/*.json',
  '!./locales/*/common.json',
  '!./locales/*/nav.json',
  '!./locales/*/error.json',
]);
const pendingSectionLoads = new Map();

export function normalizeI18nLanguage(language) {
  return normalizeLanguage(language, 'en');
}

function hasSection(i18n, language, section) {
  return i18n.getResource(normalizeI18nLanguage(language), 'translation', section) !== undefined;
}

async function loadI18nSection(i18n, section, language) {
  const lng = normalizeI18nLanguage(language);

  if (hasSection(i18n, lng, section)) {
    return true;
  }

  const cacheKey = `${lng}/${section}`;
  if (pendingSectionLoads.has(cacheKey)) {
    return pendingSectionLoads.get(cacheKey);
  }

  const loader = localeSectionLoaders[`./locales/${lng}/${section}.json`];
  if (!loader) {
    const error = new Error(`Unknown i18n section: ${section}`);
    console.warn(`[i18n] Failed to load ${cacheKey}`, error);
    return false;
  }

  const loadPromise = loader()
    .then((module) => {
      const sectionMessages = module.default ?? module;
      i18n.addResourceBundle(lng, 'translation', { [section]: sectionMessages }, true, true);
      return true;
    })
    .catch((error) => {
      console.warn(`[i18n] Failed to load ${cacheKey}`, error);
      return false;
    })
    .finally(() => {
      pendingSectionLoads.delete(cacheKey);
    });

  pendingSectionLoads.set(cacheKey, loadPromise);
  return loadPromise;
}

export async function loadI18nSections(i18n, sections, language) {
  const uniqueSections = [...new Set(sections)];
  const results = await Promise.all(
    uniqueSections.map((section) => loadI18nSection(i18n, section, language))
  );

  return results.every(Boolean);
}

export function getRouteI18nSections(pathname) {
  return resolveRouteI18nSections(pathname);
}
