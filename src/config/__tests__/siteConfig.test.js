import { describe, expect, it } from 'vitest';
import {
  GITHUB_REPO_URL,
  PREFERRED_LANGUAGE_STORAGE_KEY,
  SITE_DISPLAY_HOST,
  buildGithubBlobUrl,
  buildGithubRawUrl,
  buildLocalizedPath,
  buildLocalizedSeoUrls,
  buildSiteUrl,
  detectBrowserLanguage,
  getAlternateLanguage,
  getHtmlLang,
  getOgLocale,
  getPreferredLanguage,
  joinBasePath,
  normalizeBasePath,
  normalizeLanguage,
  normalizeSiteBaseUrl,
  savePreferredLanguage,
  stripBasePath,
} from '../siteConfig';

describe('siteConfig', () => {
  it('normalizes custom site origins without trailing slashes', () => {
    expect(normalizeSiteBaseUrl('https://web3.bhbtc.xyz/')).toBe('https://web3.bhbtc.xyz');
    expect(normalizeSiteBaseUrl(' https://learn.bhbtc.xyz/// ')).toBe('https://learn.bhbtc.xyz');
  });

  it('builds canonical URLs from the configured site base', () => {
    expect(buildSiteUrl('/en/dashboard', 'https://web3.bhbtc.xyz/')).toBe(
      'https://web3.bhbtc.xyz/en/dashboard'
    );
    expect(
      buildSiteUrl('/en/learn/module-9/9-2?from=share#rollups', 'https://web3.bhbtc.xyz/')
    ).toBe('https://web3.bhbtc.xyz/en/learn/module-9/9-2?from=share#rollups');
  });

  it('keeps the repository base path explicit for GitHub Pages assets and analytics paths', () => {
    expect(normalizeBasePath('Get-Started-with-Web3')).toBe('/Get-Started-with-Web3/');
    expect(joinBasePath('/Get-Started-with-Web3/', '/en/glossary')).toBe(
      '/Get-Started-with-Web3/en/glossary'
    );
    expect(joinBasePath('/', '/en/glossary')).toBe('/en/glossary');
    expect(stripBasePath('/Get-Started-with-Web3/zh/labs/siwe', '/')).toBe('/zh/labs/siwe');
  });

  it('defaults production URLs and paths to the web3.bhbtc.xyz custom domain', () => {
    expect(normalizeSiteBaseUrl()).toBe('https://web3.bhbtc.xyz');
    expect(normalizeBasePath()).toBe('/');
    expect(SITE_DISPLAY_HOST).toBe('web3.bhbtc.xyz');
    expect(buildSiteUrl('/ai/manifest.json')).toBe('https://web3.bhbtc.xyz/ai/manifest.json');
  });

  it('normalizes language codes, HTML/OG locales, and localized SEO URLs consistently', () => {
    expect(normalizeLanguage('zh-CN')).toBe('zh');
    expect(normalizeLanguage('en-US')).toBe('en');
    expect(normalizeLanguage('fr', 'en')).toBe('en');
    expect(getAlternateLanguage('zh')).toBe('en');
    expect(getHtmlLang('zh')).toBe('zh-CN');
    expect(getOgLocale('zh')).toBe('zh_CN');
    expect(detectBrowserLanguage({ language: 'zh-HK' })).toBe('zh');
    expect(buildLocalizedPath('zh', '/labs/wallet')).toBe('/zh/labs/wallet');
    expect(buildLocalizedSeoUrls('en', '/glossary', 'https://bhbtc.xyz')).toEqual({
      lang: 'en',
      alternateLang: 'zh',
      canonicalUrl: 'https://bhbtc.xyz/en/glossary',
      alternateUrl: 'https://bhbtc.xyz/zh/glossary',
    });
  });

  it('derives GitHub repository, blob, and raw URLs from a single source', () => {
    expect(GITHUB_REPO_URL).toBe('https://github.com/beihaili/Get-Started-with-Web3');
    expect(buildGithubBlobUrl('/docs/api.md')).toBe(
      'https://github.com/beihaili/Get-Started-with-Web3/blob/main/docs/api.md'
    );
    expect(buildGithubRawUrl('zh/README.md')).toBe(
      'https://raw.githubusercontent.com/beihaili/Get-Started-with-Web3/main/zh/README.md'
    );
  });

  it('reads and writes preferred language safely across storage environments', () => {
    const map = new Map();
    const memoryStorage = {
      getItem: (key) => (map.has(key) ? map.get(key) : null),
      setItem: (key, value) => map.set(key, value),
    };

    expect(PREFERRED_LANGUAGE_STORAGE_KEY).toBe('web3-preferred-lang');
    expect(getPreferredLanguage(memoryStorage)).toBeNull();
    expect(savePreferredLanguage('fr', memoryStorage)).toBe(false);
    expect(savePreferredLanguage('zh', memoryStorage)).toBe(true);
    expect(getPreferredLanguage(memoryStorage)).toBe('zh');

    const throwingStorage = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('SecurityError');
      },
    };
    expect(getPreferredLanguage(throwingStorage)).toBeNull();
    expect(savePreferredLanguage('en', throwingStorage)).toBe(false);
  });
});
