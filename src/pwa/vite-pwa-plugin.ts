// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Vite plugin and Service Worker script builder (`stagebus/pwa/vite`) supporting
 * offline precaching and opt-in Cross-Origin Isolation (`COOP`/`COEP`/`CORP`).
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

/** HTTP response headers enabling `SharedArrayBuffer` (`crossOriginIsolated === true`). */
export const CROSS_ORIGIN_ISOLATION_HEADERS: Readonly<Record<string, string>> = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

/** Options configuring `sbusPwaPlugin` precaching and cross-origin isolation. */
export interface SbusPwaPluginOptions {
  readonly cachePrefix: string;
  readonly cacheVersion?: string;
  readonly staticPaths?: readonly string[];
  /**
   * Inject `COOP`/`COEP`/`CORP` headers in Vite dev/preview middleware and the generated
   * Service Worker. Defaults to `true` (required for `SharedArrayBuffer` apps such as
   * `WebSoundMeter` and `WebSpeakerSim`); set `false` for apps without `SharedArrayBuffer`.
   */
  readonly crossOriginIsolation?: boolean;
}

/** Options for `buildServiceWorkerScript`. */
export interface BuildServiceWorkerScriptOptions {
  /** Whether the generated Service Worker attaches `COOP`/`COEP`/`CORP` headers. Defaults to `true`. */
  readonly crossOriginIsolation?: boolean;
}

/** Computes a deterministic 10-hex-character hash over a list of asset paths. */
export function computeShortHash(items: readonly string[]): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const joined = items.join('|');
  for (let i = 0; i < joined.length; i++) {
    const ch = joined.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0').slice(0, 2);
}

/** Generates a self-contained Network-First offline Service Worker script string. */
export function buildServiceWorkerScript(
  cachePrefix: string,
  cacheName: string,
  precacheUrls: readonly string[],
  options: BuildServiceWorkerScriptOptions = {},
): string {
  const crossOriginIsolation = options.crossOriginIsolation ?? true;
  const wrapResponseHelper = crossOriginIsolation
    ? `function wrapResponse(response) {
  if (!response || response.status === 0 || response.type === 'opaque') {
    return response;
  }
  const coop = response.headers.get('Cross-Origin-Opener-Policy');
  const coep = response.headers.get('Cross-Origin-Embedder-Policy');
  const corp = response.headers.get('Cross-Origin-Resource-Policy');
  if (
    coop === 'same-origin' &&
    coep === 'require-corp' &&
    corp === 'same-origin' &&
    !response.redirected
  ) {
    return response;
  }
  const headers = new Headers(response.headers);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}`
    : `function wrapResponse(response) {
  return response;
}`;

  return `// Auto-generated StageBus Offline Service Worker
const CACHE_PREFIX = ${JSON.stringify(cachePrefix)};
const CACHE_NAME = ${JSON.stringify(cacheName)};
const PRECACHE_URLS = ${JSON.stringify(precacheUrls)};

${wrapResponseHelper}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      for (const key of keys) {
        if (key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME) {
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

  event.respondWith(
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
  );
});
`;
}

const DEFAULT_STATIC_PATHS: readonly string[] = [
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon.svg',
];

/**
 * Vite plugin serving `/sw.js` in dev/preview, emitting a hashed precaching `sw.js` on build,
 * and optionally injecting `COOP`/`COEP`/`CORP` headers.
 */
export function sbusPwaPlugin(options: SbusPwaPluginOptions): Plugin {
  const {
    cachePrefix,
    cacheVersion = 'v1',
    staticPaths = DEFAULT_STATIC_PATHS,
    crossOriginIsolation = true,
  } = options;
  const devPrecache = ['/', ...staticPaths];
  const devCacheName = `${cachePrefix}${cacheVersion}-dev`;

  function handleMiddleware(req: IncomingMessage, res: ServerResponse, next: () => void): void {
    if (crossOriginIsolation) {
      for (const [k, v] of Object.entries(CROSS_ORIGIN_ISOLATION_HEADERS)) {
        res.setHeader(k, v);
      }
    }
    const reqUrl = req?.url;
    if (reqUrl && reqUrl.split('?')[0] === '/sw.js') {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.end(
        buildServiceWorkerScript(cachePrefix, devCacheName, devPrecache, {
          crossOriginIsolation,
        }),
      );
      return;
    }
    next();
  }

  return {
    name: 'sbus-offline-sw-plugin',
    configureServer(server) {
      server.middlewares.use(handleMiddleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handleMiddleware);
    },
    generateBundle(_outputOptions, bundle) {
      const urls = new Set<string>(['./']);
      for (const p of staticPaths) {
        urls.add(p.startsWith('/') ? `.${p}` : p);
      }

      const sortedFiles = Object.keys(bundle).sort();
      for (const fileName of sortedFiles) {
        if (fileName.endsWith('.map')) continue;
        urls.add(`./${fileName}`);
      }
      const cacheName = `${cachePrefix}${cacheVersion}-${computeShortHash(sortedFiles)}`;
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: buildServiceWorkerScript(cachePrefix, cacheName, Array.from(urls), {
          crossOriginIsolation,
        }),
      });
    },
  };
}
