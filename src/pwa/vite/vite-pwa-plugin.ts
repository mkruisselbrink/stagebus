// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Vite plugin and Service Worker script builder (`stagebus/pwa/vite`) supporting
 * offline precaching and opt-in Cross-Origin Isolation (`COOP`/`COEP`/`CORP`).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import type { Plugin } from 'vite';
import type { OfflineCacheRoute } from '../sw/sw-core.js';

export type { OfflineCacheRoute };

/** Options configuring {@link sbusLocalDevPlugin} local source aliasing. */
export interface SbusLocalDevPluginOptions {
  /** Base directory used to resolve relative `LOCAL_STAGEBUS` paths. Defaults to `process.cwd()`. */
  readonly baseDir?: string;
  /** Additional directories permitted by Vite's `server.fs.allow`. */
  readonly allowDirs?: readonly string[];
}

/**
 * Ordered 1:1 `stagebus/*` subpath -> `src/*.ts` mappings (longer/more-specific keys before
 * shorter prefixes so e.g. `stagebus/ui` never hijacks `stagebus/ui/styles`).
 */
const LOCAL_DEV_SUBPATH_TARGETS: ReadonlyArray<readonly [string, string]> = [
  ['stagebus/contracts/wss/validate-project', 'contracts/wss/validate-project.ts'],
  ['stagebus/contracts/wss/validate-speaker', 'contracts/wss/validate-speaker.ts'],
  ['stagebus/contracts/patch-manifest', 'contracts/patch-manifest/index.ts'],
  ['stagebus/contracts/handoff', 'contracts/handoff/index.ts'],
  ['stagebus/contracts/wss', 'contracts/wss/index.ts'],
  ['stagebus/contracts', 'contracts/index.ts'],
  ['stagebus/doc-tools/e2e-coverage-fixture', 'doc-tools/e2e-coverage-fixture.ts'],
  ['stagebus/doc-tools', 'doc-tools/index.ts'],
  ['stagebus/utils/file-picker', 'utils/file-picker/index.ts'],
  ['stagebus/utils', 'utils/index.ts'],
  ['stagebus/pwa/client', 'pwa/client/index.ts'],
  ['stagebus/pwa/sw', 'pwa/sw/sw-core.ts'],
  ['stagebus/pwa/vite', 'pwa/vite/vite-pwa-plugin.ts'],
  ['stagebus/pwa/wco', 'pwa/client/wco.ts'],
  ['stagebus/ui/toast-controller', 'ui/controllers/toast-controller.ts'],
  ['stagebus/ui/confirm-dialog', 'ui/overlays/sbus-confirm-dialog.ts'],
  ['stagebus/ui/status-banner', 'ui/overlays/sbus-status-banner.ts'],
  ['stagebus/ui/entity-tree', 'ui/tree/entity-tree.ts'],
  ['stagebus/ui/controllers', 'ui/controllers/index.ts'],
  ['stagebus/ui/help-modal', 'ui/overlays/sbus-help-modal.ts'],
  ['stagebus/ui/inspector', 'ui/inspector/field-primitives.ts'],
  ['stagebus/ui/keyboard', 'ui/keyboard/shortcut-router.ts'],
  ['stagebus/ui/lazy-load', 'ui/controllers/lazy-load.ts'],
  ['stagebus/ui/combobox', 'ui/controls/index.ts'],
  ['stagebus/ui/announce', 'ui/controllers/announce.ts'],
  ['stagebus/ui/popover', 'ui/overlays/sbus-popover.ts'],
  ['stagebus/ui/styles', 'ui/styles/index.ts'],
  ['stagebus/ui/modal', 'ui/overlays/sbus-modal.ts'],
  ['stagebus/ui/toast', 'ui/overlays/sbus-toast.ts'],
  ['stagebus/ui/icons', 'ui/icons/sbus-icons.ts'],
  ['stagebus/ui/all', 'ui/all.ts'],
  ['stagebus/ui', 'ui/index.ts'],
  ['stagebus/audio-ui/speaker-acoustics-card', 'audio-ui/sbus-speaker-acoustics-card.ts'],
  ['stagebus/audio-ui/dsp-chain-editor', 'audio-ui/sbus-dsp-chain-editor.ts'],
  ['stagebus/audio-ui/knob', 'audio-ui/sbus-knob.ts'],
  ['stagebus/audio-ui/all', 'audio-ui/all.ts'],
  ['stagebus/audio-ui', 'audio-ui/index.ts'],
  ['stagebus/state', 'state/index.ts'],
  ['stagebus/eslint', 'eslint/index.ts'],
  ['stagebus/vitest', 'vitest/index.ts'],
  ['stagebus/dsp', 'dsp/index.ts'],
  ['stagebus/acoustics', 'acoustics/index.ts'],
  ['stagebus/canvas', 'canvas/index.ts'],
  ['stagebus/charts', 'charts/index.ts'],
];

/**
 * Vite plugin that aliases `stagebus/*` imports directly to a local StageBus checkout's
 * TypeScript sources whenever `process.env.LOCAL_STAGEBUS` is set.
 */
export function sbusLocalDevPlugin(options: SbusLocalDevPluginOptions = {}): Plugin {
  return {
    name: 'sbus-local-dev-plugin',
    config() {
      const raw = process.env.LOCAL_STAGEBUS?.trim();
      if (!raw) return undefined;

      const baseDir = options.baseDir ?? process.cwd();
      const fromBase = path.resolve(baseDir, raw);
      const fromCwd = path.resolve(process.cwd(), raw);
      const localRoot = fs.existsSync(path.join(fromBase, 'src'))
        ? fromBase
        : fs.existsSync(path.join(fromCwd, 'src'))
          ? fromCwd
          : fromBase;
      const localSrc = path.join(localRoot, 'src');

      return {
        resolve: {
          alias: [
            ...LOCAL_DEV_SUBPATH_TARGETS.map(([find, rel]) => ({
              find,
              replacement: path.join(localSrc, rel),
            })),
            { find: /^stagebus\/define\/(.+)$/, replacement: path.join(localSrc, 'define/$1.ts') },
          ],
          dedupe: ['lit'],
        },
        server: {
          fs: {
            allow: Array.from(new Set([baseDir, localRoot, ...(options.allowDirs ?? [])])),
          },
        },
      };
    },
  };
}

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
  /** Pathname prefixes never intercepted or cached unless matched by `offlineCacheRoutes`. */
  readonly excludePathPrefixes?: readonly string[];
  /** Cache names preserved during Service Worker `activate` cleanup even if matching `cachePrefix`. */
  readonly preserveCacheNames?: readonly string[];
  /** Network-first routes falling back to a dedicated named cache without writing to the app shell cache. */
  readonly offlineCacheRoutes?: readonly OfflineCacheRoute[];
}

/** Options for `buildServiceWorkerScript`. */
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
  const excludePathPrefixes = options.excludePathPrefixes ?? [];
  const preserveCacheNames = options.preserveCacheNames ?? [];
  const offlineCacheRoutes = options.offlineCacheRoutes ?? [];
  const wrapResponseHelper = crossOriginIsolation
    ? `function wrapResponse(response) {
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
}`
    : `function wrapResponse(response) {
  return response;
}`;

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
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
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

  const offlineRoute = matchOfflineCacheRoute(url.pathname);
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
  }

  if (EXCLUDE_PATH_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return;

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

function normalizeBasePath(base?: string): string {
  const trimmed = (base ?? '/').trim();
  if (!trimmed || trimmed === '/' || trimmed === './') {
    return '/';
  }
  const withoutDot = trimmed.startsWith('./') ? trimmed.slice(1) : trimmed;
  const withLeading = withoutDot.startsWith('/') ? withoutDot : `/${withoutDot}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

function prefixWithBase(base: string, assetPath: string): string {
  const clean = assetPath.replace(/^\/+/, '');
  return `${base}${clean}`;
}

function collectPublicDirFiles(dir: string, baseDir: string = dir): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectPublicDirFiles(abs, baseDir));
    } else if (entry.isFile()) {
      results.push(path.relative(baseDir, abs));
    }
  }
  return results.sort();
}

function computeBundleAndPublicDigest(
  bundle: Record<
    string,
    { readonly type?: string; readonly code?: string; readonly source?: string | Uint8Array }
  >,
  sortedFiles: readonly string[],
  publicDir: string | null,
): string {
  const hash = crypto.createHash('sha256');
  for (const fileName of sortedFiles) {
    hash.update(`bundle:${fileName}\0`);
    const entry = bundle[fileName];
    if (entry?.code !== undefined) {
      hash.update(entry.code);
    } else if (entry?.source !== undefined) {
      hash.update(entry.source);
    }
    hash.update('\0');
  }
  if (publicDir && fs.existsSync(publicDir)) {
    for (const relPath of collectPublicDirFiles(publicDir)) {
      hash.update(`public:${relPath}\0`);
      hash.update(fs.readFileSync(path.join(publicDir, relPath)));
      hash.update('\0');
    }
  }
  return hash.digest('hex').slice(0, 10);
}

/**
 * Vite plugin serving `<base>sw.js` (and `/sw.js`) in dev/preview, emitting a content-hashed
 * precaching `sw.js` on build, and optionally injecting `COOP`/`COEP`/`CORP` headers.
 */
export function sbusPwaPlugin(options: SbusPwaPluginOptions): Plugin {
  const {
    cachePrefix,
    cacheVersion = 'v1',
    staticPaths = DEFAULT_STATIC_PATHS,
    crossOriginIsolation = true,
    excludePathPrefixes,
    preserveCacheNames,
    offlineCacheRoutes,
  } = options;
  const swOptions: BuildServiceWorkerScriptOptions = {
    crossOriginIsolation,
    excludePathPrefixes,
    preserveCacheNames,
    offlineCacheRoutes,
  };
  const devCacheName = `${cachePrefix}${cacheVersion}-dev`;
  let resolvedBase = '/';
  let resolvedPublicDir: string | null = null;

  function buildDevPrecache(): string[] {
    const urls = new Set<string>([resolvedBase]);
    for (const p of staticPaths) {
      urls.add(prefixWithBase(resolvedBase, p));
    }
    return Array.from(urls);
  }

  function handleMiddleware(req: IncomingMessage, res: ServerResponse, next: () => void): void {
    if (crossOriginIsolation) {
      for (const [k, v] of Object.entries(CROSS_ORIGIN_ISOLATION_HEADERS)) {
        res.setHeader(k, v);
      }
    }
    const reqPath = req?.url?.split('?')[0];
    if (reqPath === '/sw.js' || reqPath === `${resolvedBase}sw.js`) {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.end(buildServiceWorkerScript(cachePrefix, devCacheName, buildDevPrecache(), swOptions));
      return;
    }
    next();
  }

  return {
    name: 'sbus-offline-sw-plugin',
    configResolved(config) {
      resolvedBase = normalizeBasePath(config.base);
      resolvedPublicDir = config.publicDir ? path.resolve(config.publicDir) : null;
    },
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
      const digest = computeBundleAndPublicDigest(
        bundle as Record<
          string,
          { readonly type?: string; readonly code?: string; readonly source?: string | Uint8Array }
        >,
        sortedFiles,
        resolvedPublicDir,
      );
      const cacheName = `${cachePrefix}${cacheVersion}-${digest}`;
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: buildServiceWorkerScript(cachePrefix, cacheName, Array.from(urls), swOptions),
      });
    },
  };
}
