const CACHE_PREFIX = 'web3-starter-';
const CACHE_VERSION = 'web3-starter-d4094615a6';
const APP_SHELL = ['./', './index.html', './favicon.svg', './logo-192.png'];
const CONTENT_PATH_PATTERN = /(?:^|\/)content\//;
const HTML_CONTENT_TYPE_PATTERN =
  /(?:^|[\s;,])(?:text\/html|application\/xhtml\+xml)(?:$|[\s;,])/i;

function shouldHandleFetch(request, scopeOrigin, scopeUrl) {
  if (!request || request.method !== 'GET') {
    return false;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return false;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return false;
  }

  if (url.username || url.password) {
    return false;
  }

  if (typeof scopeUrl === 'string' && scopeUrl) {
    const normalizedScope = scopeUrl.endsWith('/') ? scopeUrl : `${scopeUrl}/`;
    return url.href.startsWith(normalizedScope);
  }

  return url.origin === scopeOrigin;
}

function isContentRequest(request) {
  return CONTENT_PATH_PATTERN.test(new URL(request.url).pathname);
}

function hasNoStoreDirective(cacheControl) {
  if (!cacheControl) {
    return false;
  }
  const withoutQuotedValues = cacheControl.replace(/"(?:\\.|[^"\\])*"/g, '""');
  return withoutQuotedValues
    .split(',')
    .some((directive) => /^no-store(?:\s*=|$)/i.test(directive.trim()));
}

function isCacheableResponse(response, request) {
  if (!response || response.status !== 200 || response.ok === false) {
    return false;
  }

  if (response.type && response.type !== 'basic' && response.type !== 'default') {
    return false;
  }

  const varyHeader = response.headers?.get?.('vary') || '';
  if (/\*/.test(varyHeader)) {
    return false;
  }

  const cacheControl = response.headers?.get?.('cache-control') || '';
  if (hasNoStoreDirective(cacheControl)) {
    return false;
  }

  if (response.headers?.get?.('set-cookie')) {
    return false;
  }

  if (request?.headers?.get?.('authorization')) {
    return false;
  }

  if (request && isContentRequest(request)) {
    const contentType = response.headers?.get?.('content-type') || '';
    if (HTML_CONTENT_TYPE_PATTERN.test(contentType)) {
      return false;
    }
  }

  return true;
}

async function matchFromBucket(cacheName, request) {
  try {
    const cache = await caches.open(cacheName);
    return await cache.match(request);
  } catch {
    return undefined;
  }
}

async function matchNavigationFallback(cacheName) {
  try {
    const cache = await caches.open(cacheName);
    return (await cache.match('./index.html')) || (await cache.match('./'));
  } catch {
    return undefined;
  }
}

async function updateCache(cacheName, request, response) {
  if (!isCacheableResponse(response, request)) {
    return;
  }
  try {
    const responseClone = response.clone();
    const cache = await caches.open(cacheName);
    await cache.put(request, responseClone);
  } catch {
    return;
  }
}

function scheduleCacheUpdate(event, cacheName, request, response) {
  if (!isCacheableResponse(response, request)) {
    return;
  }
  const writePromise = updateCache(cacheName, request, response);
  if (typeof event.waitUntil === 'function') {
    event.waitUntil(writePromise);
  }
}

function handleStaleWhileRevalidate(event, cacheName) {
  const { request } = event;
  event.respondWith(
    matchFromBucket(cacheName, request).then((cached) => {
      const revalidatePromise = fetch(request)
        .then((networkResponse) => {
          if (cached) {
            return updateCache(cacheName, request, networkResponse);
          }
          scheduleCacheUpdate(event, cacheName, request, networkResponse);
          return networkResponse;
        })
        .catch((error) => {
          if (cached) {
            return undefined;
          }
          throw error;
        });

      if (cached) {
        if (typeof event.waitUntil === 'function') {
          event.waitUntil(revalidatePromise);
        }
        return cached;
      }

      return revalidatePromise;
    })
  );
}

function handleNetworkFirst(event, cacheName) {
  const { request } = event;
  event.respondWith(
    fetch(request).then(
      (networkResponse) => {
        scheduleCacheUpdate(event, cacheName, request, networkResponse);
        return networkResponse;
      },
      async (error) => {
        const cached = await matchFromBucket(cacheName, request);
        if (cached) {
          return cached;
        }
        if (request.mode === 'navigate') {
          const fallback = await matchNavigationFallback(cacheName);
          if (fallback) {
            return fallback;
          }
        }
        throw error;
      }
    )
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_VERSION)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const scopeOrigin = self.location?.origin;
  const scopeUrl = self.registration?.scope;
  if ((!scopeOrigin && !scopeUrl) || !shouldHandleFetch(event.request, scopeOrigin, scopeUrl)) {
    return;
  }

  if (isContentRequest(event.request)) {
    handleStaleWhileRevalidate(event, CACHE_VERSION);
    return;
  }

  handleNetworkFirst(event, CACHE_VERSION);
});
