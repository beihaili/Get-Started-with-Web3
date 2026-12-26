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

const ASCII_WHITESPACE_EDGE_RE = /^[ \t\n\f\r]+|[ \t\n\f\r]+$/g;
const ASCII_WHITESPACE_RUN_RE = /[ \t\n\f\r]+/;
const RAW_TEXT_TAGS = new Set(['style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes']);

function isAsciiWhitespace(ch) {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\f' || ch === '\r';
}

function isAsciiAlpha(ch) {
  const code = ch.charCodeAt(0);
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function isTagNameBoundary(ch) {
  return isAsciiWhitespace(ch) || ch === '/' || ch === '>';
}

function toAsciiLowerCase(str) {
  return String(str ?? '').replace(/[A-Z]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 32));
}

function trimAsciiWhitespace(value) {
  return String(value ?? '').replace(ASCII_WHITESPACE_EDGE_RE, '');
}

function scanHtmlTagAttributes(source, startIndex = 0, stopAtTagEnd = false) {
  const s = String(source ?? '');
  const len = s.length;
  const entries = [];
  let i = startIndex;

  while (i < len) {
    // HTML5 13.2.5.32 / 13.2.5.40: skip ASCII whitespace and stray '/' before attribute names.
    while (i < len && (isAsciiWhitespace(s[i]) || s[i] === '/')) {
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
    while (i < len && !isAsciiWhitespace(s[i]) && s[i] !== '=' && s[i] !== '/' && s[i] !== '>') {
      i++;
    }
    const name = s.slice(start, i);
    const key = toAsciiLowerCase(name);

    let j = i;
    while (j < len && isAsciiWhitespace(s[j])) {
      j++;
    }

    if (j < len && s[j] === '=') {
      j++;
      while (j < len && isAsciiWhitespace(s[j])) {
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
      // HTML5 13.2.5.38: unquoted attribute values consume =, `, <, ', ", / until ASCII whitespace or '>'.
      const vStart = j;
      while (j < len && !isAsciiWhitespace(s[j]) && s[j] !== '>') {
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

function skipHtmlComment(html, startIndex) {
  const len = html.length;
  let i = startIndex + 4;
  // HTML5 13.2.5.45 / 13.2.5.46: abrupt-closing-of-empty-comment (<!--> and <!--->)
  if (i < len && html[i] === '>') {
    return i + 1;
  }
  if (i + 1 < len && html[i] === '-' && html[i + 1] === '>') {
    return i + 2;
  }
  // 0 = comment, 1 = end dash (-), 2 = end (--), 3 = end bang (--!)
  let state = 0;
  while (i < len) {
    const ch = html[i++];
    if (state === 0) {
      if (ch === '-') {
        state = 1;
      }
    } else if (state === 1) {
      if (ch === '-') {
        state = 2;
      } else {
        state = 0;
      }
    } else if (state === 2) {
      if (ch === '>') {
        return i;
      }
      if (ch === '!') {
        state = 3;
      } else if (ch !== '-') {
        state = 0;
      }
    } else if (state === 3) {
      if (ch === '>') {
        return i;
      }
      if (ch === '-') {
        state = 1;
      } else {
        state = 0;
      }
    }
  }
  return len;
}

function matchEndTagAt(html, idx, lowerTagName) {
  const afterName = idx + 2 + lowerTagName.length;
  if (afterName >= html.length) {
    return null;
  }
  if (toAsciiLowerCase(html.slice(idx + 2, afterName)) !== lowerTagName) {
    return null;
  }
  if (!isTagNameBoundary(html[afterName])) {
    return null;
  }
  const parsed = scanHtmlTagAttributes(html, afterName, true);
  // Once </tagName reaches whitespace/slash, HTML5 enters tag/attribute states until '>' or EOF.
  return parsed.tagEnd === -1 ? { unclosed: true } : { start: idx, end: parsed.tagEnd };
}

function findRawTextEndTag(html, startIndex, lowerTagName) {
  const len = html.length;
  let i = startIndex;
  while (i < len) {
    const lt = html.indexOf('</', i);
    if (lt === -1) {
      return null;
    }
    const matched = matchEndTagAt(html, lt, lowerTagName);
    if (matched) {
      return matched.unclosed ? null : matched;
    }
    i = lt + 2;
  }
  return null;
}

function findScriptEndTag(html, startIndex) {
  const len = html.length;
  // HTML5 13.2.5.17–31: 0 = script data, 1 = escaped, 2 = double escaped
  let mode = 0;
  let i = startIndex;

  while (i < len) {
    if (mode === 0) {
      if (html.startsWith('<!--', i)) {
        // HTML5 13.2.5.19–23: <!-- enters escaped-dash-dash; immediate > or -> returns to mode 0.
        if (i + 4 < len && html[i + 4] === '>') {
          i += 5;
        } else if (i + 5 < len && html[i + 4] === '-' && html[i + 5] === '>') {
          i += 6;
        } else {
          mode = 1;
          i += 4;
        }
        continue;
      }
      if (html[i] === '<' && html[i + 1] === '/') {
        const matched = matchEndTagAt(html, i, 'script');
        if (matched) {
          return matched.unclosed ? null : matched;
        }
      }
      i++;
      continue;
    }

    if (mode === 1) {
      if (html.startsWith('-->', i)) {
        mode = 0;
        i += 3;
        continue;
      }
      if (html[i] === '<' && html[i + 1] === '/') {
        const matched = matchEndTagAt(html, i, 'script');
        if (matched) {
          return matched.unclosed ? null : matched;
        }
      } else if (
        html[i] === '<' &&
        i + 7 < len &&
        toAsciiLowerCase(html.slice(i + 1, i + 7)) === 'script' &&
        isTagNameBoundary(html[i + 7])
      ) {
        mode = 2;
        i += 7;
        continue;
      }
      i++;
      continue;
    }

    // mode === 2 (script data double escaped)
    if (html.startsWith('-->', i)) {
      mode = 0;
      i += 3;
      continue;
    }
    if (
      html[i] === '<' &&
      html[i + 1] === '/' &&
      i + 8 < len &&
      toAsciiLowerCase(html.slice(i + 2, i + 8)) === 'script' &&
      isTagNameBoundary(html[i + 8])
    ) {
      mode = 1;
      i += 8;
      continue;
    }
    i++;
  }

  return null;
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
  const targetTag = toAsciiLowerCase(tagName);
  const len = html.length;
  let result = '';
  let cursor = 0;
  let i = 0;

  while (i < len) {
    const lt = html.indexOf('<', i);
    if (lt === -1 || lt + 1 >= len) {
      break;
    }
    i = lt;
    const next = html[i + 1];

    if (next === '!') {
      if (html.startsWith('<!--', i)) {
        i = skipHtmlComment(html, i);
      } else {
        // HTML5 13.2.5.42 & 13.2.5.58–67: bogus comments and DOCTYPE states (even inside quotes) close on '>'.
        const gt = html.indexOf('>', i + 2);
        i = gt === -1 ? len : gt + 1;
      }
      continue;
    }

    if (next === '?') {
      const gt = html.indexOf('>', i + 2);
      i = gt === -1 ? len : gt + 1;
      continue;
    }

    if (next === '/') {
      if (i + 2 < len && html[i + 2] === '>') {
        i += 3;
      } else if (i + 2 < len && isAsciiAlpha(html[i + 2])) {
        let nameEnd = i + 3;
        while (nameEnd < len && !isTagNameBoundary(html[nameEnd])) {
          nameEnd++;
        }
        const endParsed = scanHtmlTagAttributes(html, nameEnd, true);
        i = endParsed.tagEnd === -1 ? len : endParsed.tagEnd;
      } else {
        const gt = html.indexOf('>', i + 2);
        i = gt === -1 ? len : gt + 1;
      }
      continue;
    }

    if (!isAsciiAlpha(next)) {
      i = lt + 1;
      continue;
    }

    const openStart = i;
    let nameEnd = i + 2;
    while (nameEnd < len && !isTagNameBoundary(html[nameEnd])) {
      nameEnd++;
    }
    const rawTagName = html.slice(i + 1, nameEnd);
    const currentTag = toAsciiLowerCase(rawTagName);
    const parsed = scanHtmlTagAttributes(html, nameEnd, true);
    if (parsed.tagEnd === -1) {
      break;
    }

    if (currentTag === targetTag) {
      const attrSource = html.slice(nameEnd, parsed.attrEnd);
      const attrs = buildAttributeMap(parsed.entries, nameEnd);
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
        i = cursor;
        continue;
      }
    }

    if (currentTag === 'script') {
      const closeTag = findScriptEndTag(html, parsed.tagEnd);
      i = closeTag ? closeTag.end : len;
    } else if (RAW_TEXT_TAGS.has(currentTag)) {
      const closeTag = findRawTextEndTag(html, parsed.tagEnd, currentTag);
      i = closeTag ? closeTag.end : len;
    } else if (currentTag === 'plaintext') {
      i = len;
    } else {
      i = parsed.tagEnd;
    }
  }

  return result + html.slice(cursor);
}

export function normalizeRootPrerenderHtml(html, rawSiteBaseUrl) {
  const siteBaseUrl = normalizeSiteBaseUrl(rawSiteBaseUrl);
  const rootUrl = buildSiteUrl('/', siteBaseUrl);

  let updated = String(html || '');

  updated = replaceHtmlStartTag(updated, 'link', ({ rawTagName, attrSource, selfClose, attrs }) => {
    assertNoDuplicateTagAttributes(attrs, 'link', ['rel', 'href']);
    const relTokens = toAsciiLowerCase(attrs.get('rel')?.value || '')
      .split(ASCII_WHITESPACE_RUN_RE)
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
    const property = toAsciiLowerCase(trimAsciiWhitespace(attrs.get('property')?.value));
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
    const closeTag = findScriptEndTag(updated, tagEnd);
    if (!closeTag) {
      return null;
    }
    const jsonText = updated.slice(tagEnd, closeTag.start);
    const closeTagText = updated.slice(closeTag.start, closeTag.end);
    const nextCursor = closeTag.end;
    const type = toAsciiLowerCase(trimAsciiWhitespace(attrs.get('type')?.value));
    const seoHead = toAsciiLowerCase(trimAsciiWhitespace(attrs.get('data-seo-head')?.value));
    if (type !== 'application/ld+json' || seoHead !== 'true') {
      return null;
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
        return { text: `${fullTag}${serialized}${closeTagText}`, nextCursor };
      }
    } catch {
      return null;
    }
    return null;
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
