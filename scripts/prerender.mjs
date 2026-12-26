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

function scanHtmlTagAttributes(source, startIndex = 0, stopAtTagEnd = false) {
  const s = String(source ?? '');
  const len = s.length;
  const entries = [];
  let i = startIndex;

  while (i < len) {
    // HTML5 13.2.5.32 / 13.2.5.40: skip ASCII whitespace and stray '/' before attribute names.
    while (i < len && (/\s/.test(s[i]) || s[i] === '/')) {
      if (stopAtTagEnd && s[i] === '/' && s[i + 1] === '>') {
        return { entries, attrEnd: i, tagEnd: i + 2, selfClose: '/' };
      }
      i++;
    }
    if (i >= len || s[i] === '>') {
      if (i < len && s[i] === '>') {
        return { entries, attrEnd: i, tagEnd: i + 1, selfClose: '' };
      }
      break;
    }

    const start = i;
    // HTML5 13.2.5.32: '=' before attribute name starts an attribute name beginning with '='.
    i++;
    while (i < len && !/[\s=/>]/.test(s[i])) {
      i++;
    }
    const name = s.slice(start, i);
    const key = name.toLowerCase();

    let j = i;
    while (j < len && /\s/.test(s[j])) {
      j++;
    }

    if (j < len && s[j] === '=') {
      j++;
      while (j < len && /\s/.test(s[j])) {
        j++;
      }
      if (j >= len || s[j] === '>') {
        entries.push({ name, key, value: '', hasValue: true, start, end: j });
        if (j < len && s[j] === '>') {
          return { entries, attrEnd: j, tagEnd: j + 1, selfClose: '' };
        }
        i = j;
        continue;
      }
      if (s[j] === '"' || s[j] === "'") {
        const quote = s[j];
        j++;
        const vStart = j;
        while (j < len && s[j] !== quote) {
          j++;
        }
        const value = s.slice(vStart, j);
        if (j < len && s[j] === quote) {
          j++;
        }
        entries.push({ name, key, value, hasValue: true, start, end: j });
        i = j;
        continue;
      }
      // HTML5 13.2.5.38: unquoted attribute values consume =, `, <, ', ", / until whitespace or '>'.
      const vStart = j;
      while (j < len && !/[\s>]/.test(s[j])) {
        j++;
      }
      const value = s.slice(vStart, j);
      entries.push({ name, key, value, hasValue: true, start, end: j });
      if (j < len && s[j] === '>') {
        return { entries, attrEnd: j, tagEnd: j + 1, selfClose: '' };
      }
      i = j;
      continue;
    }

    entries.push({ name, key, value: '', hasValue: false, start, end: i });
  }

  return { entries, attrEnd: len, tagEnd: -1, selfClose: '' };
}

function buildAttributeMap(entries, offset = 0) {
  const attrs = new Map();
  const duplicates = new Set();
  for (const entry of entries) {
    if (attrs.has(entry.key)) {
      // Match HTML5 first-attribute-wins semantics while recording duplicates for fail-closed checks.
      duplicates.add(entry.key);
      continue;
    }
    attrs.set(entry.key, {
      name: entry.name,
      value: entry.value,
      hasValue: entry.hasValue,
      start: entry.start - offset,
      end: entry.end - offset,
    });
  }
  attrs.duplicates = duplicates;
  return attrs;
}

export function parseHtmlTagAttributes(attrSource) {
  const { entries } = scanHtmlTagAttributes(attrSource, 0, false);
  return buildAttributeMap(entries, 0);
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

function replaceHtmlStartTag(html, tagName, onTag) {
  const openRe = new RegExp(`<${tagName}(?=[\\s/>])`, 'gi');
  let result = '';
  let cursor = 0;
  let match;

  while ((match = openRe.exec(html)) !== null) {
    if (match.index < cursor) {
      continue;
    }
    const openStart = match.index;
    const rawTagName = match[0].slice(1);
    const attrStart = openStart + match[0].length;
    const parsed = scanHtmlTagAttributes(html, attrStart, true);
    if (parsed.tagEnd === -1) {
      break;
    }
    const attrSource = html.slice(attrStart, parsed.attrEnd);
    const attrs = buildAttributeMap(parsed.entries, attrStart);
    const fullTag = html.slice(openStart, parsed.tagEnd);
    const replacement = onTag({
      fullTag,
      rawTagName,
      attrSource,
      selfClose: parsed.selfClose,
      attrs,
      tagEnd: parsed.tagEnd,
    });
    if (replacement) {
      result += html.slice(cursor, openStart) + replacement.text;
      cursor = replacement.nextCursor ?? parsed.tagEnd;
    } else {
      result += html.slice(cursor, parsed.tagEnd);
      cursor = parsed.tagEnd;
    }
    openRe.lastIndex = cursor;
  }

  return result + html.slice(cursor);
}

export function normalizeRootPrerenderHtml(html, rawSiteBaseUrl) {
  const siteBaseUrl = normalizeSiteBaseUrl(rawSiteBaseUrl);
  const rootUrl = buildSiteUrl('/', siteBaseUrl);

  let updated = String(html || '');

  updated = replaceHtmlStartTag(updated, 'link', ({ rawTagName, attrSource, selfClose, attrs }) => {
    assertNoDuplicateTagAttributes(attrs, 'link', ['rel', 'href']);
    const relTokens = (attrs.get('rel')?.value || '')
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    const hrefAttr = attrs.get('href');
    if (!relTokens.includes('canonical') || !hrefAttr || !hrefAttr.hasValue) {
      return null;
    }
    return {
      text: `<${rawTagName}${replaceHtmlTagAttribute(attrSource, hrefAttr, rootUrl)}${selfClose}>`,
    };
  });

  updated = replaceHtmlStartTag(updated, 'meta', ({ rawTagName, attrSource, selfClose, attrs }) => {
    assertNoDuplicateTagAttributes(attrs, 'meta', ['property', 'content']);
    const property = (attrs.get('property')?.value || '').trim().toLowerCase();
    const contentAttr = attrs.get('content');
    if (property !== 'og:url' || !contentAttr || !contentAttr.hasValue) {
      return null;
    }
    return {
      text: `<${rawTagName}${replaceHtmlTagAttribute(attrSource, contentAttr, rootUrl)}${selfClose}>`,
    };
  });

  updated = replaceHtmlStartTag(updated, 'script', ({ fullTag, attrs, tagEnd }) => {
    assertNoDuplicateTagAttributes(attrs, 'script', ['type', 'data-seo-head']);
    const closeRe = /<\/script(?:\s[^>]*)?>/gi;
    closeRe.lastIndex = tagEnd;
    const closeMatch = closeRe.exec(updated);
    if (!closeMatch) {
      return null;
    }
    const jsonText = updated.slice(tagEnd, closeMatch.index);
    const nextCursor = closeMatch.index + closeMatch[0].length;
    const type = (attrs.get('type')?.value || '').trim().toLowerCase();
    const seoHead = (attrs.get('data-seo-head')?.value || '').trim().toLowerCase();
    if (type !== 'application/ld+json' || seoHead !== 'true') {
      return { text: `${fullTag}${jsonText}${closeMatch[0]}`, nextCursor };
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
        return { text: `${fullTag}${serialized}${closeMatch[0]}`, nextCursor };
      }
    } catch {
      return { text: `${fullTag}${jsonText}${closeMatch[0]}`, nextCursor };
    }
    return { text: `${fullTag}${jsonText}${closeMatch[0]}`, nextCursor };
  });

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
