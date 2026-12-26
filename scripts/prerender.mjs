/**
 * SSG 预渲染脚本
 * 使用 Playwright 访问 routeManifest.js 中声明的全部静态与课程路由并生成静态 HTML
 */

import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COURSE_DATA } from '../src/config/courseData.js';
import { getPrerenderRoutes } from '../src/config/routeManifest.js';
import { buildSiteUrl, normalizeBasePath, normalizeSiteBaseUrl } from '../src/config/siteConfig.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DIST_DIR = join(__dirname, '..', 'dist');
const PORT = 4173;

export function resolvePrerenderBasePath(rawBasePath = process.env.VITE_BASE_PATH) {
  return normalizeBasePath(rawBasePath).replace(/\/$/, '');
}

export function getRoutes(courseData = COURSE_DATA) {
  return getPrerenderRoutes(courseData);
}

function createStaticServer(basePath = resolvePrerenderBasePath()) {
  const mimeTypes = {
    '.html': 'text/html',
    '.js': 'application/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.md': 'text/markdown',
    '.MD': 'text/markdown',
  };

  const resolvedDistDir = resolve(DIST_DIR);

  return createServer((req, res) => {
    let urlPath = '/';
    try {
      urlPath = new URL(req.url || '/', 'http://127.0.0.1').pathname;
    } catch {
      res.writeHead(400);
      res.end('Bad Request');
      return;
    }

    if (basePath && urlPath.startsWith(basePath)) {
      urlPath = urlPath.slice(basePath.length) || '/';
    }

    let decodedPath;
    try {
      decodedPath = decodeURIComponent(urlPath);
    } catch {
      res.writeHead(400);
      res.end('Bad Request');
      return;
    }

    const candidatePath = resolve(resolvedDistDir, `.${decodedPath.startsWith('/') ? decodedPath : `/${decodedPath}`}`);
    if (
      candidatePath !== resolvedDistDir &&
      !candidatePath.startsWith(`${resolvedDistDir}${sep}`)
    ) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    let filePath = candidatePath;
    if (!existsSync(filePath) || decodedPath === '/') {
      filePath = join(resolvedDistDir, 'index.html');
    }

    try {
      const data = readFileSync(filePath);
      const ext = '.' + filePath.split('.').pop();
      const contentType = mimeTypes[ext] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(data);
    } catch {
      try {
        const data = readFileSync(join(DIST_DIR, 'index.html'));
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(data);
      } catch {
        res.writeHead(404);
        res.end('Not Found');
      }
    }
  });
}

export function shouldAllowPrerenderRequest(requestUrl, port = PORT) {
  const url = String(requestUrl || '');
  return (
    url.startsWith(`http://localhost:${port}/`) ||
    url === `http://localhost:${port}` ||
    url.startsWith(`http://127.0.0.1:${port}/`) ||
    url === `http://127.0.0.1:${port}` ||
    url.startsWith('data:') ||
    url.startsWith('blob:')
  );
}

const HTML_TAG_ATTR_RE =
  /([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

export function parseHtmlTagAttributes(attrSource) {
  const attrs = new Map();
  const duplicates = new Set();
  for (const match of String(attrSource ?? '').matchAll(HTML_TAG_ATTR_RE)) {
    const key = match[1].toLowerCase();
    const hasValue =
      match[2] !== undefined || match[3] !== undefined || match[4] !== undefined;
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    if (attrs.has(key)) {
      // Match HTML5 first-attribute-wins semantics while recording duplicates for fail-closed checks.
      duplicates.add(key);
      continue;
    }
    attrs.set(key, {
      name: match[1],
      value: val,
      hasValue,
      start: match.index,
      end: match.index + match[0].length,
    });
  }
  attrs.duplicates = duplicates;
  return attrs;
}

function assertNoDuplicateTagAttributes(attrs, tagName, criticalAttrs) {
  for (const attrName of criticalAttrs) {
    if (attrs.duplicates?.has(attrName)) {
      throw new Error(
        `Duplicate critical attribute "${attrName}" on <${tagName}> tag during prerender normalization`
      );
    }
  }
}

function replaceHtmlTagAttribute(attrSource, attr, nextValue) {
  return (
    attrSource.slice(0, attr.start) +
    `${attr.name}="${nextValue}"` +
    attrSource.slice(attr.end)
  );
}

export function normalizeRootPrerenderHtml(html, rawSiteBaseUrl) {
  const siteBaseUrl = normalizeSiteBaseUrl(rawSiteBaseUrl);
  const rootUrl = buildSiteUrl('/', siteBaseUrl);

  let updated = String(html || '');

  updated = updated.replace(
    /<link\b((?:"[^"]*"|'[^']*'|[^>"'])*)(\/?)>/gi,
    (full, attrSource, selfClose) => {
      const attrs = parseHtmlTagAttributes(attrSource);
      assertNoDuplicateTagAttributes(attrs, 'link', ['rel', 'href']);
      const relTokens = (attrs.get('rel')?.value || '')
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean);
      const hrefAttr = attrs.get('href');
      if (!relTokens.includes('canonical') || !hrefAttr || !hrefAttr.hasValue) {
        return full;
      }
      return `<link${replaceHtmlTagAttribute(attrSource, hrefAttr, rootUrl)}${selfClose}>`;
    }
  );

  updated = updated.replace(
    /<meta\b((?:"[^"]*"|'[^']*'|[^>"'])*)(\/?)>/gi,
    (full, attrSource, selfClose) => {
      const attrs = parseHtmlTagAttributes(attrSource);
      assertNoDuplicateTagAttributes(attrs, 'meta', ['property', 'content']);
      const property = (attrs.get('property')?.value || '').trim().toLowerCase();
      const contentAttr = attrs.get('content');
      if (property !== 'og:url' || !contentAttr || !contentAttr.hasValue) {
        return full;
      }
      return `<meta${replaceHtmlTagAttribute(attrSource, contentAttr, rootUrl)}${selfClose}>`;
    }
  );

  updated = updated.replace(
    /<script\b((?:"[^"]*"|'[^']*'|[^>"'])*)>([\s\S]*?)<\/script>/gi,
    (full, attrSource, jsonText) => {
      const attrs = parseHtmlTagAttributes(attrSource);
      assertNoDuplicateTagAttributes(attrs, 'script', ['type', 'data-seo-head']);
      const type = (attrs.get('type')?.value || '').trim().toLowerCase();
      const seoHead = (attrs.get('data-seo-head')?.value || '').trim().toLowerCase();
      if (type !== 'application/ld+json' || seoHead !== 'true') {
        return full;
      }
      try {
        const data = JSON.parse(jsonText);
        if (
          data &&
          typeof data === 'object' &&
          !Array.isArray(data) &&
          Object.prototype.hasOwnProperty.call(data, 'url')
        ) {
          data.url = rootUrl;
          const serialized = JSON.stringify(data).replace(/</g, '\\u003c');
          return `<script${attrSource}>${serialized}</script>`;
        }
      } catch {
        return full;
      }
      return full;
    }
  );

  return updated;
}

export async function prerender() {
  const basePath = resolvePrerenderBasePath();
  const siteBaseUrl = normalizeSiteBaseUrl(
    process.env.SITE_BASE_URL || process.env.VITE_SITE_BASE_URL
  );
  const routes = getRoutes();
  console.log(`[prerender] Found ${routes.length} routes to prerender`);

  const server = createStaticServer(basePath);
  await new Promise((resolveListen) => server.listen(PORT, '127.0.0.1', resolveListen));
  console.log(`[prerender] Static server running on http://localhost:${PORT}`);

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  await context.route('**/*', (routeRequest) => {
    if (shouldAllowPrerenderRequest(routeRequest.request().url(), PORT)) {
      return routeRequest.continue();
    }
    return routeRequest.abort();
  });

  let success = 0;
  let failed = 0;

  for (const route of routes) {
    const url = `http://localhost:${PORT}${basePath}${route}`;
    const page = await context.newPage();

    try {
      await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForTimeout(1000);

      const rawHtml = await page.content();
      const html = route === '/' ? normalizeRootPrerenderHtml(rawHtml, siteBaseUrl) : rawHtml;
      const outputPath =
        route === '/' ? join(DIST_DIR, 'index.html') : join(DIST_DIR, route.slice(1), 'index.html');

      mkdirSync(dirname(outputPath), { recursive: true });
      writeFileSync(outputPath, html, 'utf-8');
      success++;
      console.log(`  ✓ ${route}`);
    } catch (err) {
      failed++;
      console.error(`  ✗ ${route}: ${err.message}`);
    } finally {
      await page.close();
    }
  }

  await browser.close();
  server.close();

  console.log(
    `\n[prerender] Done: ${success} succeeded, ${failed} failed out of ${routes.length} routes`
  );

  if (failed > 0) {
    process.exit(1);
  }
}

if (process.argv[1] === __filename) {
  prerender().catch((err) => {
    console.error('[prerender] Fatal error:', err);
    process.exit(1);
  });
}
