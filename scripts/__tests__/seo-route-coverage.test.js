// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { COURSE_DATA } from '../../src/config/courseData.js';
import {
  STATIC_ROUTES,
  buildSitemapUrls,
  getPrerenderRoutes,
} from '../../src/config/routeManifest.js';
import { buildRobotsTxt, buildSitemapXml } from '../generate-sitemap.mjs';
import { getRoutes, resolvePrerenderBasePath, shouldAllowPrerenderRequest } from '../prerender.mjs';
import { createOgTemplate } from '../generate-og-images.mjs';

describe('SEO route coverage', () => {
  it('generates localized sitemap and prerender entries for every static route', () => {
    const sitemapUrls = buildSitemapUrls(COURSE_DATA, 'https://bhbtc.xyz');
    const prerenderRoutes = getRoutes(COURSE_DATA);

    for (const lang of ['zh', 'en']) {
      for (const route of STATIC_ROUTES) {
        const expectedRoute = route.path ? `/${lang}/${route.path}` : `/${lang}`;
        expect(prerenderRoutes).toContain(expectedRoute);
        expect(sitemapUrls).toContain(`https://bhbtc.xyz${expectedRoute}`);
      }
    }
  });

  it('includes every course lesson from COURSE_DATA in sitemap and prerender outputs', () => {
    const sitemapUrls = buildSitemapUrls(COURSE_DATA, 'https://bhbtc.xyz');
    const prerenderRoutes = getPrerenderRoutes(COURSE_DATA);

    for (const module of COURSE_DATA) {
      for (const lesson of module.lessons) {
        expect(prerenderRoutes).toContain(`/zh/learn/${module.id}/${lesson.id}`);
        expect(prerenderRoutes).toContain(`/en/learn/${module.id}/${lesson.id}`);
        expect(sitemapUrls).toContain(`https://bhbtc.xyz/zh/learn/${module.id}/${lesson.id}`);
        expect(sitemapUrls).toContain(`https://bhbtc.xyz/en/learn/${module.id}/${lesson.id}`);
      }
    }
  });

  it('keeps robots.txt and sitemap XML aligned with the configured public site base', () => {
    const xml = buildSitemapXml(
      ['https://bhbtc.xyz/zh', 'https://bhbtc.xyz/en/glossary'],
      '2026-12-03'
    );
    const robots = buildRobotsTxt('https://web3.bhbtc.xyz/');

    expect(xml).toContain('<loc>https://bhbtc.xyz/en/glossary</loc>');
    expect(xml).toContain('<lastmod>2026-12-03</lastmod>');
    expect(robots).toContain('Sitemap: https://web3.bhbtc.xyz/sitemap.xml');
  });

  it('keeps prerender base path resolution aligned with Vite base path conventions', () => {
    expect(resolvePrerenderBasePath('/')).toBe('');
    expect(resolvePrerenderBasePath('/Get-Started-with-Web3/')).toBe('/Get-Started-with-Web3');
  });

  it('allows only local static server, data, and blob requests during prerender', () => {
    expect(shouldAllowPrerenderRequest('http://localhost:4173/zh/learn/module-1/1-1', 4173)).toBe(
      true
    );
    expect(shouldAllowPrerenderRequest('http://127.0.0.1:4173/content/zh/file.md', 4173)).toBe(
      true
    );
    expect(shouldAllowPrerenderRequest('data:image/png;base64,abc', 4173)).toBe(true);
    expect(shouldAllowPrerenderRequest('https://img.shields.io/badge/a-b-blue', 4173)).toBe(false);
    expect(shouldAllowPrerenderRequest('https://www.google-analytics.com/g/collect', 4173)).toBe(
      false
    );
    expect(shouldAllowPrerenderRequest('http://localhost:41730/evil', 4173)).toBe(false);
  });

  it('builds valid OG templates directly from module and lesson titles', () => {
    const firstModule = COURSE_DATA[0];
    const firstLesson = firstModule.lessons[0];
    const template = createOgTemplate(firstLesson.title, firstModule.title);

    expect(template.type).toBe('div');
    expect(template.props.style.boxSizing).toBe('border-box');
    expect(JSON.stringify(template)).toContain(firstLesson.title);
    expect(JSON.stringify(template)).toContain(firstModule.title);
  });
});
