// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Self-contained Network-First Service Worker script generator (`buildServiceWorkerScript`)
 * used by `sbusPwaPlugin` for dev/preview middleware and production `sw.js` emission.
 */

import type { OfflineCacheRoute } from '../sw/sw-core.js';

/** Options for {@link buildServiceWorkerScript}. */
export interface BuildServiceWorkerScriptOptions {
  /** Whether the generated Service Worker attaches `COOP`/`COEP`/`CORP` headers. Defaults to `true`. */
  readonly crossOriginIsolation?: boolean;
  /** Pathname prefixes never intercepted or cached unless matched by `offlineCacheRoutes`. */
  readonly excludePathPrefixes?: readonly string[];
  /** Cache names preserved during Service Worker `activate` cleanup even if matching `cachePrefix`. */
  readonly preserveCacheNames?: readonly string[];
  /** Network-first routes falling back to a dedicated named cache without writing to the app shell cache. */
  readonly offlineCacheRoutes?: readonly OfflineCacheRoute[];
}

function buildWrapResponseHelper(crossOriginIsolation: boolean): string {
  if (!crossOriginIsolation) {
    return `function wrapResponse(response) {
  return response;
}`;
  }
  return `function wrapResponse(response) {
  if (!response || response.status === 0 || response.type === 'opaque') return response;
  const coop = response.headers.get('Cross-Origin-Opener-Policy');
  const coep = response.headers.get('Cross-Origin-Embedder-Policy');
  const corp = response.headers.get('Cross-Origin-Resource-Policy');
  if (coop === 'same-origin' && coep === 'require-corp' && corp === 'same-origin' && !response.redirected) {
    return response;
  }
  const headers = new Headers(response.headers);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}`;
}

function buildOfflineRouteBlock(): string {
  return `  const offlineRoute = matchOfflineCacheRoute(url.pathname);
  if (offlineRoute) {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(request);
          if (networkResponse && networkResponse.ok) {
            return wrapResponse(networkResponse);
          }
          const routeCache = await caches.open(offlineRoute.cacheName);
          const cachedFallback = await routeCache.match(request);
          if (cachedFallback) {
            return wrapResponse(cachedFallback);
          }
          if (networkResponse) {
            return wrapResponse(networkResponse);
          }
        } catch {
          const routeCache = await caches.open(offlineRoute.cacheName);
          const cachedFallback = await routeCache.match(request);
          if (cachedFallback) {
            return wrapResponse(cachedFallback);
          }
        }
        return new Response('Offline and resource not in cache.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      })()
    );
    return;
  }`;
}

function buildDefaultFetchBlock(): string {
  return `  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const acceptHeader = request.headers.get('accept') || '';
      const isNavigation = request.mode === 'navigate' || acceptHeader.includes('text/html');

      if (isNavigation) {
        try {
          const networkResponse = await fetch(request);
          if (networkResponse && networkResponse.ok) {
            await cache.put('/index.html', networkResponse.clone());
            return wrapResponse(networkResponse);
          }
        } catch {
          // Offline fallback
        }
        const cachedHtml =
          (await cache.match('/index.html')) ||
          (await cache.match('./index.html')) ||
          (await cache.match('/')) ||
          (await cache.match(request));
        if (cachedHtml) {
          return wrapResponse(cachedHtml);
        }
        return new Response('Offline and application shell not cached.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }

      try {
        const networkResponse = await fetch(request);
        if (networkResponse && networkResponse.ok) {
          await cache.put(request, networkResponse.clone());
          return wrapResponse(networkResponse);
        }
      } catch {
        // Offline fallback
      }

      const cachedAsset = await cache.match(request);
      if (cachedAsset) {
        return wrapResponse(cachedAsset);
      }

      return new Response('Offline and asset not in cache.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    })()
  );`;
}

/** Generates a self-contained Network-First offline Service Worker script string. */
export function buildServiceWorkerScript(
  cachePrefix: string,
  cacheName: string,
  precacheUrls: readonly string[],
  options: BuildServiceWorkerScriptOptions = {},
): string {
  const crossOriginIsolation = options.crossOriginIsolation ?? true;
  const excludePathPrefixes = options.excludePathPrefixes ?? [];
  const preserveCacheNames = options.preserveCacheNames ?? [];
  const offlineCacheRoutes = options.offlineCacheRoutes ?? [];
  const wrapResponseHelper = buildWrapResponseHelper(crossOriginIsolation);

  return `// Auto-generated StageBus Offline Service Worker
const CACHE_PREFIX = ${JSON.stringify(cachePrefix)};
const CACHE_NAME = ${JSON.stringify(cacheName)};
const PRECACHE_URLS = ${JSON.stringify(precacheUrls)};
const EXCLUDE_PATH_PREFIXES = ${JSON.stringify(excludePathPrefixes)};
const PRESERVE_CACHE_NAMES = ${JSON.stringify(preserveCacheNames)};
const OFFLINE_CACHE_ROUTES = ${JSON.stringify(offlineCacheRoutes)};

${wrapResponseHelper}

function matchOfflineCacheRoute(pathname) {
  for (const route of OFFLINE_CACHE_ROUTES) {
    if (
      pathname.startsWith(route.pathPrefix) &&
      (route.pathSuffix === undefined || pathname.endsWith(route.pathSuffix))
    ) {
      return route;
    }
  }
  return null;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
});

self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (event.data.type === 'SKIP_WAITING_IF_SOLO') {
    event.waitUntil(
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((clients) => {
          if (clients.length <= 1) {
            return self.skipWaiting();
          }
          return undefined;
        })
    );
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      for (const key of keys) {
        if (key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME && !PRESERVE_CACHE_NAMES.includes(key)) {
          await caches.delete(key);
        }
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/@vite') || url.searchParams.has('html-proxy')) return;

${buildOfflineRouteBlock()}

  if (EXCLUDE_PATH_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return;

${buildDefaultFetchBlock()}
});
`;
}
