// @vitest-environment node
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SW_CACHE_VERSION,
  createSwCacheVersion,
  createSwVersionPlugin,
  injectSwCacheVersion,
} from '../sw-version.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../..');
const swFilePath = path.join(projectRoot, 'public/sw.js');

function createMockResponse(body, { ok = true, status = 200, type = 'basic', headers = {} } = {}) {
  const normalizedHeaders = new Map(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value])
  );
  return {
    body,
    ok,
    status,
    type,
    headers: {
      get: (name) => normalizedHeaders.get(String(name).toLowerCase()) ?? null,
    },
    clone() {
      return createMockResponse(body, { ok, status, type, headers });
    },
  };
}

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function createSwHarness(
  swSource,
  {
    origin = 'https://bhbtc.xyz',
    basePath = '/',
    scope,
    initialCaches = {},
    cacheOverrides = {},
  } = {}
) {
  const listeners = new Map();
  const cacheStore = new Map();
  const normalizedBase = basePath.endsWith('/') ? basePath : `${basePath}/`;
  const swHref = `${origin}${normalizedBase}sw.js`;
  const resolveCacheKey = (request) => {
    const raw = typeof request === 'string' ? request : request.url;
    return new URL(raw, swHref).href;
  };

  for (const [cacheName, entries] of Object.entries(initialCaches)) {
    const normalizedEntries = new Map();
    for (const [key, value] of Object.entries(entries)) {
      normalizedEntries.set(resolveCacheKey(key), value);
    }
    cacheStore.set(cacheName, normalizedEntries);
  }

  const getOrCreateCache = (name) => {
    if (!cacheStore.has(name)) {
      cacheStore.set(name, new Map());
    }
    const entries = cacheStore.get(name);
    return {
      addAll: vi.fn(async (urls) => {
        if (cacheOverrides.addAll) {
          return cacheOverrides.addAll(name, urls, entries, resolveCacheKey);
        }
        for (const url of urls) {
          entries.set(resolveCacheKey(url), createMockResponse(`shell:${url}`));
        }
      }),
      put: vi.fn(async (request, response) => {
        if (cacheOverrides.put) {
          return cacheOverrides.put(name, request, response, entries, resolveCacheKey);
        }
        entries.set(resolveCacheKey(request), response);
      }),
      match: vi.fn(async (request) => {
        return entries.get(resolveCacheKey(request));
      }),
    };
  };

  const cachesMock = {
    open: vi.fn(async (name) => {
      if (cacheOverrides.open) {
        return cacheOverrides.open(name, () => getOrCreateCache(name));
      }
      return getOrCreateCache(name);
    }),
    match: vi.fn(async (request, options) => {
      const key = resolveCacheKey(request);
      if (options?.cacheName) {
        return cacheStore.get(options.cacheName)?.get(key);
      }
      for (const entries of cacheStore.values()) {
        if (entries.has(key)) {
          return entries.get(key);
        }
      }
      return undefined;
    }),
    keys: vi.fn(async () => [...cacheStore.keys()]),
    delete: vi.fn(async (name) => {
      if (cacheOverrides.delete) {
        return cacheOverrides.delete(name, () => cacheStore.delete(name));
      }
      return cacheStore.delete(name);
    }),
  };

  const fetchMock = vi.fn();
  const selfMock = {
    location: { origin, href: swHref },
    registration: scope !== undefined ? { scope } : undefined,
    addEventListener: vi.fn((type, handler) => {
      listeners.set(type, handler);
    }),
    skipWaiting: vi.fn(),
    clients: {
      claim: vi.fn(),
    },
  };

  const sandbox = {
    self: selfMock,
    caches: cachesMock,
    fetch: fetchMock,
    URL,
    Promise,
  };

  vm.runInNewContext(swSource, sandbox, { filename: 'public/sw.js' });

  const dispatchLifecycle = async (type) => {
    const handler = listeners.get(type);
    const waitPromises = [];
    handler?.({
      waitUntil: (promise) => waitPromises.push(Promise.resolve(promise)),
    });
    await Promise.all(waitPromises);
  };

  const dispatchFetch = (url, { method = 'GET', mode = 'cors', headers = {} } = {}) => {
    const handler = listeners.get('fetch');
    let responsePromise;
    let responded = false;
    const waitUntilPromises = [];
    const normalizedReqHeaders = new Map(
      Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value])
    );

    handler?.({
      request: {
        url,
        method,
        mode,
        headers: {
          get: (name) => normalizedReqHeaders.get(String(name).toLowerCase()) ?? null,
        },
      },
      respondWith: (promise) => {
        responded = true;
        responsePromise = Promise.resolve(promise);
      },
      waitUntil: (promise) => {
        waitUntilPromises.push(Promise.resolve(promise));
      },
    });

    return {
      responded,
      responsePromise,
      waitUntilPromises,
    };
  };

  return {
    cacheStore,
    cachesMock,
    fetchMock,
    selfMock,
    dispatchLifecycle,
    dispatchFetch,
  };
}

describe('Service Worker cache version injection', () => {
  it('generates deterministic versions from bundle keys and supports explicit override', () => {
    const v1 = createSwCacheVersion({
      packageVersion: '1.0.0',
      bundleKeys: ['assets/b.js', 'assets/a.js'],
    });
    const v1Reordered = createSwCacheVersion({
      packageVersion: '1.0.0',
      bundleKeys: ['assets/a.js', 'assets/b.js'],
    });
    const v2 = createSwCacheVersion({
      packageVersion: '1.0.0',
      bundleKeys: ['assets/a.js', 'assets/c.js'],
    });

    expect(v1).toMatch(/^web3-starter-[a-f0-9]{10}$/);
    expect(v1).toBe(v1Reordered);
    expect(v1).not.toBe(v2);
    expect(createSwCacheVersion({ explicitVersion: 'web3-starter-release-42' })).toBe(
      'web3-starter-release-42'
    );
  });

  it('injects build cache version into public/sw.js and cleans outdated caches on activate', async () => {
    const rawSw = await readFile(swFilePath, 'utf8');
    expect(rawSw).toContain(`const CACHE_VERSION = '${DEFAULT_SW_CACHE_VERSION}';`);

    const builtSw = injectSwCacheVersion(rawSw, 'web3-starter-build-999');
    expect(builtSw).toContain("const CACHE_VERSION = 'web3-starter-build-999';");
    expect(builtSw).not.toContain(DEFAULT_SW_CACHE_VERSION);

    const harness = createSwHarness(builtSw, {
      initialCaches: {
        'web3-starter-v2': { 'https://bhbtc.xyz/old.md': createMockResponse('old') },
      },
    });

    await harness.dispatchLifecycle('install');
    await harness.dispatchLifecycle('activate');

    expect(harness.cacheStore.has('web3-starter-build-999')).toBe(true);
    expect(harness.cacheStore.has('web3-starter-v2')).toBe(false);
    expect(harness.selfMock.clients.claim).toHaveBeenCalledTimes(1);
  });

  it('uses the default dev cache name when run without build-time injection', async () => {
    const rawSw = await readFile(swFilePath, 'utf8');
    const harness = createSwHarness(rawSw);

    await harness.dispatchLifecycle('install');

    expect(harness.cacheStore.has(DEFAULT_SW_CACHE_VERSION)).toBe(true);
  });

  it('changes CACHE_VERSION when index.html, content assets, app shell icons, or sw.js source change', async () => {
    const rawSw = await readFile(swFilePath, 'utf8');
    const runBuildSnapshot = async ({
      indexHtml = '<html><body>v1</body></html>',
      swSource = rawSw,
      favicon = '<svg>v1</svg>',
      logo = 'logo-v1',
      lesson = '# Lesson v1',
    } = {}) => {
      const tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'sw-version-test-'));
      try {
        const distDir = path.join(tmpRoot, 'dist');
        const contentDir = path.join(distDir, 'content', 'zh', 'lesson');
        await mkdir(contentDir, { recursive: true });
        await writeFile(path.join(distDir, 'index.html'), indexHtml, 'utf8');
        await writeFile(path.join(distDir, 'sw.js'), swSource, 'utf8');
        await writeFile(path.join(distDir, 'favicon.svg'), favicon, 'utf8');
        await writeFile(path.join(distDir, 'logo-192.png'), logo, 'utf8');
        await writeFile(path.join(contentDir, 'README.md'), lesson, 'utf8');

        const plugin = createSwVersionPlugin();
        plugin.configResolved({ root: tmpRoot, build: { outDir: 'dist' } });
        plugin.generateBundle({}, { 'assets/index-abc.js': {} });
        plugin.closeBundle();

        const injected = await readFile(path.join(distDir, 'sw.js'), 'utf8');
        const match = injected.match(/const CACHE_VERSION = '([^']+)';/);
        return match?.[1];
      } finally {
        await rm(tmpRoot, { recursive: true, force: true });
      }
    };

    const base = await runBuildSnapshot();
    const repeat = await runBuildSnapshot();
    const changedIndex = await runBuildSnapshot({ indexHtml: '<html><body>v2</body></html>' });
    const changedContent = await runBuildSnapshot({ lesson: '# Lesson v2' });
    const changedIcon = await runBuildSnapshot({ favicon: '<svg>v2</svg>' });
    const changedSw = await runBuildSnapshot({ swSource: `${rawSw}\n` });

    expect(base).toMatch(/^web3-starter-[a-f0-9]{10}$/);
    expect(repeat).toBe(base);
    expect(changedIndex).not.toBe(base);
    expect(changedContent).not.toBe(base);
    expect(changedIcon).not.toBe(base);
    expect(changedSw).not.toBe(base);
  });
});

describe('Service Worker fetch boundary and routing strategies', () => {
  it('ignores cross-origin, non-GET, and non-http(s) requests', async () => {
    const rawSw = await readFile(swFilePath, 'utf8');
    const harness = createSwHarness(rawSw);

    const ignoredCases = [
      {
        url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini:generateContent',
        method: 'POST',
      },
      { url: 'https://www.googletagmanager.com/gtag/js?id=G-123', method: 'GET' },
      { url: 'https://bhbtc.xyz/api/feedback', method: 'POST' },
      { url: 'https://bhbtc.xyz/content/zh/lesson/README.md', method: 'HEAD' },
      { url: 'https://user:pass@bhbtc.xyz/content/zh/lesson/README.md', method: 'GET' },
      { url: 'chrome-extension://abcdefghijklmnop/injected.js', method: 'GET' },
      { url: 'data:text/plain;base64,SGVsbG8=', method: 'GET' },
      { url: 'blob:https://bhbtc.xyz/1234-5678', method: 'GET' },
    ];

    for (const testCase of ignoredCases) {
      const result = harness.dispatchFetch(testCase.url, { method: testCase.method });
      expect(result.responded, `${testCase.method} ${testCase.url}`).toBe(false);
    }

    expect(harness.fetchMock).not.toHaveBeenCalled();
    expect(harness.cachesMock.match).not.toHaveBeenCalled();
  });

  it('serves /content/ with stale-while-revalidate and refreshes cache in the background', async () => {
    const rawSw = await readFile(swFilePath, 'utf8');
    const builtSw = injectSwCacheVersion(rawSw, 'web3-starter-swr-test');
    const lessonUrl =
      'https://bhbtc.xyz/content/zh/GetStartedWithBitcoin/01_Cryptography/README.md';
    const staleResponse = createMockResponse('# Old Lesson Content');
    const freshResponse = createMockResponse('# Updated Lesson Content');

    const harness = createSwHarness(builtSw, {
      initialCaches: {
        'web3-starter-swr-test': {
          [lessonUrl]: staleResponse,
        },
      },
    });

    const deferredFetch = createDeferred();
    harness.fetchMock.mockReturnValueOnce(deferredFetch.promise);

    const result = harness.dispatchFetch(lessonUrl);
    expect(result.responded).toBe(true);

    const delivered = await result.responsePromise;
    expect(delivered.body).toBe('# Old Lesson Content');
    expect(harness.fetchMock).toHaveBeenCalledTimes(1);
    expect(result.waitUntilPromises.length).toBe(1);

    deferredFetch.resolve(freshResponse);
    await Promise.all(result.waitUntilPromises);

    expect(harness.cacheStore.get('web3-starter-swr-test').get(lessonUrl).body).toBe(
      '# Updated Lesson Content'
    );
  });

  it('keeps cached /content/ intact when background revalidation fails or returns non-OK', async () => {
    const rawSw = await readFile(swFilePath, 'utf8');
    const builtSw = injectSwCacheVersion(rawSw, 'web3-starter-swr-err');
    const lessonUrl = 'https://bhbtc.xyz/content/en/lesson/README.md';

    const harness = createSwHarness(builtSw, {
      initialCaches: {
        'web3-starter-swr-err': {
          [lessonUrl]: createMockResponse('# Cached Fallback'),
        },
      },
    });

    harness.fetchMock.mockRejectedValueOnce(new Error('offline'));
    const failedRefresh = harness.dispatchFetch(lessonUrl);
    expect((await failedRefresh.responsePromise).body).toBe('# Cached Fallback');
    await expect(Promise.all(failedRefresh.waitUntilPromises)).resolves.toBeDefined();
    expect(harness.cacheStore.get('web3-starter-swr-err').get(lessonUrl).body).toBe(
      '# Cached Fallback'
    );

    harness.fetchMock.mockResolvedValueOnce(
      createMockResponse('Server Error', { ok: false, status: 500 })
    );
    const serverErrRefresh = harness.dispatchFetch(lessonUrl);
    expect((await serverErrRefresh.responsePromise).body).toBe('# Cached Fallback');
    await Promise.all(serverErrRefresh.waitUntilPromises);
    expect(harness.cacheStore.get('web3-starter-swr-err').get(lessonUrl).body).toBe(
      '# Cached Fallback'
    );
  });

  it('fetches and caches /content/ on cache miss and skips caching non-OK responses', async () => {
    const rawSw = await readFile(swFilePath, 'utf8');
    const builtSw = injectSwCacheVersion(rawSw, 'web3-starter-miss');
    const lessonUrl = 'https://bhbtc.xyz/content/zh/new-lesson/README.md';
    const harness = createSwHarness(builtSw);

    harness.fetchMock.mockResolvedValueOnce(
      createMockResponse('Not Found', { ok: false, status: 404 })
    );
    const miss404 = harness.dispatchFetch(lessonUrl);
    expect((await miss404.responsePromise).status).toBe(404);
    expect(harness.cacheStore.get('web3-starter-miss')?.has(lessonUrl) || false).toBe(false);

    harness.fetchMock.mockResolvedValueOnce(createMockResponse('# Fresh Lesson'));
    const miss200 = harness.dispatchFetch(lessonUrl);
    expect((await miss200.responsePromise).body).toBe('# Fresh Lesson');
    await Promise.all(miss200.waitUntilPromises);
    expect(harness.cacheStore.get('web3-starter-miss').get(lessonUrl).body).toBe('# Fresh Lesson');
  });

  it('uses network-first with cache fallback for non-/content/ same-origin GET requests', async () => {
    const rawSw = await readFile(swFilePath, 'utf8');
    const builtSw = injectSwCacheVersion(rawSw, 'web3-starter-netfirst');
    const assetUrl = 'https://bhbtc.xyz/assets/app.js';
    const harness = createSwHarness(builtSw, {
      initialCaches: {
        'web3-starter-netfirst': {
          [assetUrl]: createMockResponse('console.log("cached")'),
        },
      },
    });

    harness.fetchMock.mockResolvedValueOnce(createMockResponse('console.log("fresh")'));
    const online = harness.dispatchFetch(assetUrl);
    expect(online.responded).toBe(true);
    expect((await online.responsePromise).body).toBe('console.log("fresh")');
    await Promise.all(online.waitUntilPromises);
    expect(harness.cacheStore.get('web3-starter-netfirst').get(assetUrl).body).toBe(
      'console.log("fresh")'
    );

    harness.fetchMock.mockRejectedValueOnce(new Error('network down'));
    const offline = harness.dispatchFetch(assetUrl);
    expect((await offline.responsePromise).body).toBe('console.log("fresh")');
  });

  it('does not misclassify non-segment substring paths like /discontent/ as /content/', async () => {
    const rawSw = await readFile(swFilePath, 'utf8');
    const builtSw = injectSwCacheVersion(rawSw, 'web3-starter-segment');
    const nonContentUrl = 'https://bhbtc.xyz/zh/discontent/guide';
    const harness = createSwHarness(builtSw, {
      initialCaches: {
        'web3-starter-segment': {
          [nonContentUrl]: createMockResponse('stale'),
        },
      },
    });

    harness.fetchMock.mockResolvedValueOnce(createMockResponse('fresh-route'));
    const result = harness.dispatchFetch(nonContentUrl);
    expect((await result.responsePromise).body).toBe('fresh-route');
  });

  it('never writes opaque responses into cache', async () => {
    const rawSw = await readFile(swFilePath, 'utf8');
    const builtSw = injectSwCacheVersion(rawSw, 'web3-starter-opaque');
    const opaqueUrl = 'https://bhbtc.xyz/opaque-asset';
    const harness = createSwHarness(builtSw);

    harness.fetchMock.mockResolvedValueOnce(createMockResponse('opaque', { type: 'opaque' }));
    const result = harness.dispatchFetch(opaqueUrl);
    await result.responsePromise;

    expect(harness.cacheStore.get('web3-starter-opaque')?.has(opaqueUrl) || false).toBe(false);
  });

  it('skips caching 206 Partial Content and Vary: * responses while returning them intact', async () => {
    const rawSw = await readFile(swFilePath, 'utf8');
    const builtSw = injectSwCacheVersion(rawSw, 'web3-starter-cacheable');
    const harness = createSwHarness(builtSw);

    const partialUrl = 'https://bhbtc.xyz/assets/video-chunk.mp4';
    harness.fetchMock.mockResolvedValueOnce(
      createMockResponse('chunk', { ok: true, status: 206, type: 'basic' })
    );
    const partialRes = harness.dispatchFetch(partialUrl);
    expect((await partialRes.responsePromise).status).toBe(206);
    await Promise.all(partialRes.waitUntilPromises);
    expect(harness.cacheStore.get('web3-starter-cacheable')?.has(partialUrl) || false).toBe(false);

    const varyStarUrl = 'https://bhbtc.xyz/content/zh/dynamic/README.md';
    harness.fetchMock.mockResolvedValueOnce(
      createMockResponse('# Dynamic', {
        ok: true,
        status: 200,
        type: 'basic',
        headers: { Vary: 'Accept-Encoding, *' },
      })
    );
    const varyRes = harness.dispatchFetch(varyStarUrl);
    expect((await varyRes.responsePromise).body).toBe('# Dynamic');
    await Promise.all(varyRes.waitUntilPromises);
    expect(harness.cacheStore.get('web3-starter-cacheable')?.has(varyStarUrl) || false).toBe(false);

    const varySafeUrl = 'https://bhbtc.xyz/content/zh/static/README.md';
    harness.fetchMock.mockResolvedValueOnce(
      createMockResponse('# Static', {
        ok: true,
        status: 200,
        type: 'basic',
        headers: { Vary: 'Accept-Encoding' },
      })
    );
    const safeRes = harness.dispatchFetch(varySafeUrl);
    expect((await safeRes.responsePromise).body).toBe('# Static');
    await Promise.all(safeRes.waitUntilPromises);
    expect(harness.cacheStore.get('web3-starter-cacheable').get(varySafeUrl).body).toBe('# Static');

    const noStoreUrl = 'https://bhbtc.xyz/content/zh/nostore/README.md';
    harness.fetchMock.mockResolvedValueOnce(
      createMockResponse('# No Store', {
        ok: true,
        status: 200,
        type: 'basic',
        headers: { 'Cache-Control': 'private, no-store' },
      })
    );
    const noStoreRes = harness.dispatchFetch(noStoreUrl);
    expect((await noStoreRes.responsePromise).body).toBe('# No Store');
    await Promise.all(noStoreRes.waitUntilPromises);
    expect(harness.cacheStore.get('web3-starter-cacheable')?.has(noStoreUrl) || false).toBe(false);

    for (const [slug, headerVal] of [
      ['nostore-upper', 'NO-STORE'],
      ['nostore-compact', 'public,no-store,max-age=60'],
      ['nostore-field', 'no-store="Set-Cookie"'],
      ['nostore-field-ows', 'no-store = "Set-Cookie"'],
      ['nostore-after-escaped-quote', 'ext="foo\\"", no-store'],
      ['nostore-after-escaped-backslash', 'ext="foo\\\\", no-store'],
    ]) {
      const targetUrl = `https://bhbtc.xyz/content/zh/${slug}/README.md`;
      harness.fetchMock.mockResolvedValueOnce(
        createMockResponse('# Secret', {
          ok: true,
          status: 200,
          type: 'basic',
          headers: { 'Cache-Control': headerVal },
        })
      );
      const res = harness.dispatchFetch(targetUrl);
      expect((await res.responsePromise).body).toBe('# Secret');
      await Promise.all(res.waitUntilPromises);
      expect(harness.cacheStore.get('web3-starter-cacheable')?.has(targetUrl) || false).toBe(
        false
      );
    }

    for (const [slug, headerVal] of [
      ['custom-x-nostore', 'public, max-age=60, x-no-store=1'],
      ['quoted-ext-nostore', 'public, max-age=60, ext="a, no-store, b"'],
      ['quoted-escaped-nostore', 'public, ext="foo\\", no-store, bar", max-age=60'],
    ]) {
      const targetUrl = `https://bhbtc.xyz/content/zh/${slug}/README.md`;
      harness.fetchMock.mockResolvedValueOnce(
        createMockResponse('# Cacheable Ext', {
          ok: true,
          status: 200,
          type: 'basic',
          headers: { 'Cache-Control': headerVal },
        })
      );
      const res = harness.dispatchFetch(targetUrl);
      expect((await res.responsePromise).body).toBe('# Cacheable Ext');
      await Promise.all(res.waitUntilPromises);
      expect(harness.cacheStore.get('web3-starter-cacheable').get(targetUrl).body).toBe(
        '# Cacheable Ext'
      );
    }
  });

  it('never caches 200 text/html or xhtml SPA fallback responses for /content/ while keeping valid markdown and /index.html cacheable', async () => {
    const rawSw = await readFile(swFilePath, 'utf8');
    const builtSw = injectSwCacheVersion(rawSw, 'web3-starter-spa-guard');
    const missingLessonUrl = 'https://bhbtc.xyz/content/zh/missing/README.md';
    const metadataUrl = 'https://bhbtc.xyz/content/image-metadata.json';
    const cachedLessonUrl = 'https://bhbtc.xyz/content/zh/lesson/README.md';
    const indexUrl = 'https://bhbtc.xyz/index.html';
    const spaFallbackBody = '<!doctype html><div id="root"></div>';

    const harness = createSwHarness(builtSw, {
      initialCaches: {
        'web3-starter-spa-guard': {
          [cachedLessonUrl]: createMockResponse('# Valid Cached Lesson', {
            headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
          }),
        },
      },
    });

    harness.fetchMock.mockResolvedValueOnce(
      createMockResponse(spaFallbackBody, {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      })
    );
    const missHtml = harness.dispatchFetch(missingLessonUrl);
    const missHtmlResponse = await missHtml.responsePromise;
    expect(missHtmlResponse.status).toBe(200);
    expect(missHtmlResponse.body).toBe(spaFallbackBody);
    await Promise.all(missHtml.waitUntilPromises);
    expect(harness.cacheStore.get('web3-starter-spa-guard')?.has(missingLessonUrl)).toBe(false);

    harness.fetchMock.mockResolvedValueOnce(
      createMockResponse('<html></html>', {
        headers: { 'Content-Type': 'application/xhtml+xml; charset=utf-8' },
      })
    );
    const missXhtml = harness.dispatchFetch(metadataUrl);
    expect((await missXhtml.responsePromise).status).toBe(200);
    await Promise.all(missXhtml.waitUntilPromises);
    expect(harness.cacheStore.get('web3-starter-spa-guard')?.has(metadataUrl)).toBe(false);

    harness.fetchMock.mockResolvedValueOnce(
      createMockResponse(spaFallbackBody, {
        headers: { 'Content-Type': 'TEXT/HTML; charset=UTF-8' },
      })
    );
    const revalidateHtml = harness.dispatchFetch(cachedLessonUrl);
    expect((await revalidateHtml.responsePromise).body).toBe('# Valid Cached Lesson');
    await Promise.all(revalidateHtml.waitUntilPromises);
    expect(harness.cacheStore.get('web3-starter-spa-guard').get(cachedLessonUrl).body).toBe(
      '# Valid Cached Lesson'
    );

    harness.fetchMock.mockResolvedValueOnce(
      createMockResponse('# Updated Lesson', {
        headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
      })
    );
    const revalidateValid = harness.dispatchFetch(cachedLessonUrl);
    expect((await revalidateValid.responsePromise).body).toBe('# Valid Cached Lesson');
    await Promise.all(revalidateValid.waitUntilPromises);
    expect(harness.cacheStore.get('web3-starter-spa-guard').get(cachedLessonUrl).body).toBe(
      '# Updated Lesson'
    );

    harness.fetchMock.mockResolvedValueOnce(
      createMockResponse('<!doctype html><html><body>SPA</body></html>', {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      })
    );
    const indexFetch = harness.dispatchFetch(indexUrl);
    expect((await indexFetch.responsePromise).body).toBe(
      '<!doctype html><html><body>SPA</body></html>'
    );
    await Promise.all(indexFetch.waitUntilPromises);
    expect(harness.cacheStore.get('web3-starter-spa-guard').get(indexUrl).body).toBe(
      '<!doctype html><html><body>SPA</body></html>'
    );
  });

  it('returns the live network response even when cache.put or caches.open throws QuotaExceededError', async () => {
    const rawSw = await readFile(swFilePath, 'utf8');
    const builtSw = injectSwCacheVersion(rawSw, 'web3-starter-quota');
    const quotaError = Object.assign(new Error('Quota exceeded'), { name: 'QuotaExceededError' });

    const putFailHarness = createSwHarness(builtSw, {
      initialCaches: {
        'web3-starter-quota': {
          'https://bhbtc.xyz/assets/app.js': createMockResponse('stale-js'),
        },
      },
      cacheOverrides: {
        put: async () => {
          throw quotaError;
        },
      },
    });

    putFailHarness.fetchMock.mockResolvedValueOnce(createMockResponse('fresh-js'));
    const netFirstResult = putFailHarness.dispatchFetch('https://bhbtc.xyz/assets/app.js');
    expect((await netFirstResult.responsePromise).body).toBe('fresh-js');
    await expect(Promise.all(netFirstResult.waitUntilPromises)).resolves.toBeDefined();

    putFailHarness.fetchMock.mockResolvedValueOnce(createMockResponse('# Fresh Lesson'));
    const swrMissResult = putFailHarness.dispatchFetch('https://bhbtc.xyz/content/zh/q/README.md');
    expect((await swrMissResult.responsePromise).body).toBe('# Fresh Lesson');
    await expect(Promise.all(swrMissResult.waitUntilPromises)).resolves.toBeDefined();

    const swrHitHarness = createSwHarness(builtSw, {
      initialCaches: {
        'web3-starter-quota': {
          'https://bhbtc.xyz/content/zh/cached/README.md': createMockResponse('# Cached Lesson'),
        },
      },
      cacheOverrides: {
        put: async () => {
          throw quotaError;
        },
      },
    });
    swrHitHarness.fetchMock.mockResolvedValueOnce(createMockResponse('# Newer Lesson'));
    const swrHitResult = swrHitHarness.dispatchFetch(
      'https://bhbtc.xyz/content/zh/cached/README.md'
    );
    expect((await swrHitResult.responsePromise).body).toBe('# Cached Lesson');
    await expect(Promise.all(swrHitResult.waitUntilPromises)).resolves.toBeDefined();

    const openFailHarness = createSwHarness(builtSw, {
      cacheOverrides: {
        open: async () => {
          throw quotaError;
        },
      },
    });

    openFailHarness.fetchMock.mockResolvedValueOnce(createMockResponse('fresh-on-open-fail'));
    const openFailResult = openFailHarness.dispatchFetch('https://bhbtc.xyz/assets/main.css');
    expect((await openFailResult.responsePromise).body).toBe('fresh-on-open-fail');
    await expect(Promise.all(openFailResult.waitUntilPromises)).resolves.toBeDefined();
  });

  it('falls back to precached ./index.html for offline SPA navigation in root and subpath deployments', async () => {
    const rawSw = await readFile(swFilePath, 'utf8');
    const builtSw = injectSwCacheVersion(rawSw, 'web3-starter-nav');

    const rootHarness = createSwHarness(builtSw, {
      origin: 'https://bhbtc.xyz',
      basePath: '/',
      scope: 'https://bhbtc.xyz/',
    });
    await rootHarness.dispatchLifecycle('install');

    rootHarness.fetchMock.mockRejectedValueOnce(new Error('offline'));
    const rootNav = rootHarness.dispatchFetch('https://bhbtc.xyz/zh/learn/bitcoin', {
      mode: 'navigate',
    });
    expect((await rootNav.responsePromise).body).toBe('shell:./index.html');

    rootHarness.fetchMock.mockRejectedValueOnce(new Error('offline'));
    const nonNavMiss = rootHarness.dispatchFetch('https://bhbtc.xyz/assets/missing.js', {
      mode: 'cors',
    });
    await expect(nonNavMiss.responsePromise).rejects.toThrow('offline');

    const subpathHarness = createSwHarness(builtSw, {
      origin: 'https://bhbtc.xyz',
      basePath: '/Get-Started-with-Web3/',
      scope: 'https://bhbtc.xyz/Get-Started-with-Web3/',
    });
    await subpathHarness.dispatchLifecycle('install');

    subpathHarness.fetchMock.mockRejectedValueOnce(new Error('offline'));
    const subNav = subpathHarness.dispatchFetch(
      'https://bhbtc.xyz/Get-Started-with-Web3/en/learn/defi',
      { mode: 'navigate' }
    );
    expect((await subNav.responsePromise).body).toBe('shell:./index.html');

    const rootOnlyFallbackHarness = createSwHarness(builtSw, {
      origin: 'https://bhbtc.xyz',
      basePath: '/',
      scope: 'https://bhbtc.xyz/',
      initialCaches: {
        'web3-starter-nav': {
          './': createMockResponse('shell:./'),
        },
      },
    });
    rootOnlyFallbackHarness.fetchMock.mockRejectedValueOnce(new Error('offline'));
    const rootFallbackNav = rootOnlyFallbackHarness.dispatchFetch('https://bhbtc.xyz/zh/glossary', {
      mode: 'navigate',
    });
    expect((await rootFallbackNav.responsePromise).body).toBe('shell:./');
  });

  it('isolates cache reads to the current bucket, scopes fetches to registration.scope, and sequences lifecycle calls', async () => {
    const rawSw = await readFile(swFilePath, 'utf8');
    const builtSw = injectSwCacheVersion(rawSw, 'web3-starter-current');
    const addAllDeferred = createDeferred();
    const deleteDeferred = createDeferred();
    const events = [];

    const harness = createSwHarness(builtSw, {
      origin: 'https://bhbtc.xyz',
      basePath: '/Get-Started-with-Web3/',
      scope: 'https://bhbtc.xyz/Get-Started-with-Web3/',
      initialCaches: {
        'web3-starter-old': {
          'https://bhbtc.xyz/Get-Started-with-Web3/content/zh/lesson/README.md':
            createMockResponse('# Stale Old Bucket'),
          'https://bhbtc.xyz/Get-Started-with-Web3/assets/app.js':
            createMockResponse('old-bucket-js'),
        },
        'other-app-v1': {
          'https://bhbtc.xyz/other-app/index.html': createMockResponse('other-app'),
        },
      },
      cacheOverrides: {
        addAll: async (_name, urls, entries, resolveCacheKey) => {
          await addAllDeferred.promise;
          events.push('addAll:done');
          for (const url of urls) {
            entries.set(resolveCacheKey(url), createMockResponse(`shell:${url}`));
          }
        },
        delete: async (name, performDelete) => {
          await deleteDeferred.promise;
          events.push(`delete:${name}`);
          return performDelete();
        },
      },
    });

    harness.selfMock.skipWaiting.mockImplementation(() => {
      events.push('skipWaiting');
    });
    harness.selfMock.clients.claim.mockImplementation(() => {
      events.push('clients.claim');
    });

    const outOfScope = harness.dispatchFetch('https://bhbtc.xyz/other-app/app.js');
    const prefixCollision = harness.dispatchFetch(
      'https://bhbtc.xyz/Get-Started-with-Web3-evil/app.js'
    );
    expect(outOfScope.responded).toBe(false);
    expect(prefixCollision.responded).toBe(false);

    const lessonUrl = 'https://bhbtc.xyz/Get-Started-with-Web3/content/zh/lesson/README.md';
    harness.fetchMock.mockResolvedValueOnce(createMockResponse('# Current Bucket Fresh'));
    const swrResult = harness.dispatchFetch(lessonUrl);
    expect(swrResult.responded).toBe(true);
    expect((await swrResult.responsePromise).body).toBe('# Current Bucket Fresh');
    await Promise.all(swrResult.waitUntilPromises);
    expect(harness.cachesMock.match).not.toHaveBeenCalled();

    const assetUrl = 'https://bhbtc.xyz/Get-Started-with-Web3/assets/app.js';
    harness.fetchMock.mockRejectedValueOnce(new Error('offline'));
    const netFirstMiss = harness.dispatchFetch(assetUrl);
    await expect(netFirstMiss.responsePromise).rejects.toThrow('offline');

    const installPromise = harness.dispatchLifecycle('install');
    await Promise.resolve();
    expect(harness.selfMock.skipWaiting).not.toHaveBeenCalled();
    addAllDeferred.resolve();
    await installPromise;
    expect(events.slice(0, 2)).toEqual(['addAll:done', 'skipWaiting']);

    const activatePromise = harness.dispatchLifecycle('activate');
    await Promise.resolve();
    expect(harness.selfMock.clients.claim).not.toHaveBeenCalled();
    deleteDeferred.resolve();
    await activatePromise;

    expect(events.slice(2)).toEqual(['delete:web3-starter-old', 'clients.claim']);
    expect(harness.cacheStore.has('web3-starter-old')).toBe(false);
    expect(harness.cacheStore.has('other-app-v1')).toBe(true);
    expect(harness.cacheStore.has('web3-starter-current')).toBe(true);
  });

  it('never caches responses carrying Set-Cookie or requests carrying Authorization headers', async () => {
    const rawSw = await readFile(swFilePath, 'utf8');
    const builtSw = injectSwCacheVersion(rawSw, 'web3-starter-auth-cookie');
    const harness = createSwHarness(builtSw);

    const cookieUrl = 'https://bhbtc.xyz/content/zh/session/README.md';
    harness.fetchMock.mockResolvedValueOnce(
      createMockResponse('# Session Content', {
        headers: { 'Set-Cookie': 'sid=secret; HttpOnly' },
      })
    );
    const cookieRes = harness.dispatchFetch(cookieUrl);
    expect((await cookieRes.responsePromise).body).toBe('# Session Content');
    await Promise.all(cookieRes.waitUntilPromises);
    expect(harness.cacheStore.get('web3-starter-auth-cookie')?.has(cookieUrl) || false).toBe(false);

    const authUrl = 'https://bhbtc.xyz/content/zh/private/README.md';
    harness.fetchMock.mockResolvedValueOnce(createMockResponse('# Authorized Content'));
    const authRes = harness.dispatchFetch(authUrl, {
      headers: { Authorization: 'Bearer secret-token' },
    });
    expect((await authRes.responsePromise).body).toBe('# Authorized Content');
    await Promise.all(authRes.waitUntilPromises);
    expect(harness.cacheStore.get('web3-starter-auth-cookie')?.has(authUrl) || false).toBe(false);
  });
});
