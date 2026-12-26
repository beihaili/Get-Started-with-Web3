/**
 * Sitemap 与 Robots 生成脚本
 * 直接复用 src/config/routeManifest.js 与 COURSE_DATA 生成 dist/sitemap.xml 和 dist/robots.txt
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COURSE_DATA } from '../src/config/courseData.js';
import { buildSitemapUrls } from '../src/config/routeManifest.js';
import { buildSiteUrl, normalizeSiteBaseUrl } from '../src/config/siteConfig.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DEFAULT_DIST_DIR = join(__dirname, '..', 'dist');

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildSitemapXml(urls, lastmod = new Date().toISOString().slice(0, 10)) {
  const urlEntries = urls
    .map(
      (url) => `  <url>
    <loc>${escapeXml(url)}</loc>
    <lastmod>${escapeXml(lastmod)}</lastmod>
    <changefreq>weekly</changefreq>
  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlEntries}
</urlset>
`;
}

export const EXPLICIT_ROBOTS_ALLOW_AGENTS = [
  'OAI-SearchBot',
  'PerplexityBot',
  'Claude-SearchBot',
  'Googlebot',
  'GPTBot',
  'ClaudeBot',
];

export const DATASET_HTML_SITEMAP_PATHS = [
  '/data/web3-curriculum-index.html',
  '/data/eip712-phishing-vectors.html',
];

export function buildRobotsTxt(baseUrl) {
  const explicitGroups = EXPLICIT_ROBOTS_ALLOW_AGENTS.map(
    (agent) => `User-agent: ${agent}\nAllow: /`
  ).join('\n\n');

  return `${explicitGroups}

User-agent: *
Allow: /

Sitemap: ${buildSiteUrl('/sitemap.xml', baseUrl)}
`;
}

export function generateSitemap(options = {}) {
  const distDir = options.distDir || DEFAULT_DIST_DIR;
  const baseUrl = normalizeSiteBaseUrl(
    options.baseUrl || process.env.SITE_BASE_URL || process.env.VITE_SITE_BASE_URL
  );
  const datasetUrls = DATASET_HTML_SITEMAP_PATHS.map((p) => buildSiteUrl(p, baseUrl));
  const allUrls = [...buildSitemapUrls(options.courseData || COURSE_DATA, baseUrl), ...datasetUrls];

  mkdirSync(distDir, { recursive: true });

  const sitemapPath = join(distDir, 'sitemap.xml');
  writeFileSync(sitemapPath, buildSitemapXml(allUrls, options.lastmod), 'utf-8');

  const robotsPath = join(distDir, 'robots.txt');
  writeFileSync(robotsPath, buildRobotsTxt(baseUrl), 'utf-8');

  console.log(`[sitemap] Generated ${allUrls.length} URLs -> ${sitemapPath}`);
  console.log(`[robots] Written to ${robotsPath}`);

  return { urls: allUrls, sitemapPath, robotsPath };
}

if (process.argv[1] === __filename) {
  generateSitemap();
}
