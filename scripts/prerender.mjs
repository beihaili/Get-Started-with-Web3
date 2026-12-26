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

export function normalizeRootPrerenderHtml(html, rawSiteBaseUrl) {
  const siteBaseUrl = normalizeSiteBaseUrl(rawSiteBaseUrl);
  const rootUrl = buildSiteUrl('/', siteBaseUrl);

  let updated = String(html || '');
  updated = updated.replace(
    /<link\b([^>]*?)\brel=["']canonical["']([^>]*?)\bhref=["'][^"']*["']([^>]*?)>/i,
    `<link$1rel="canonical"$2href="${rootUrl}"$3>`
  );
  updated = updated.replace(
    /<link\b([^>]*?)\bhref=["'][^"']*["']([^>]*?)\brel=["']canonical["']([^>]*?)>/i,
    `<link$1href="${rootUrl}"$2rel="canonical"$3>`
  );
  updated = updated.replace(
    /<meta\b([^>]*?)\bproperty=["']og:url["']([^>]*?)\bcontent=["'][^"']*["']([^>]*?)>/i,
    `<meta$1property="og:url"$2content="${rootUrl}"$3>`
  );
  updated = updated.replace(
    /<meta\b([^>]*?)\bcontent=["'][^"']*["']([^>]*?)\bproperty=["']og:url["']([^>]*?)>/i,
    `<meta$1content="${rootUrl}"$2property="og:url"$3>`
  );
  updated = updated.replace(
    /(<script\b[^>]*type=["']application\/ld\+json["'][^>]*data-seo-head=["']true["'][^>]*>)([\s\S]*?)(<\/script>)/i,
    (full, openTag, jsonText, closeTag) => {
      try {
        const data = JSON.parse(jsonText);
        if (data && typeof data === 'object' && 'url' in data) {
          data.url = rootUrl;
          return `${openTag}${JSON.stringify(data)}${closeTag}`;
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
