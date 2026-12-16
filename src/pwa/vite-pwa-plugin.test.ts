// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ConfigEnv, ResolvedConfig, UserConfig } from 'vite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildServiceWorkerScript,
  computeShortHash,
  sbusLocalDevPlugin,
  sbusPwaPlugin,
} from './vite-pwa-plugin.js';

describe('vite-pwa-plugin', () => {
  const originalLocalStagebus = process.env.LOCAL_STAGEBUS;

  afterEach(() => {
    if (originalLocalStagebus === undefined) {
      delete process.env.LOCAL_STAGEBUS;
    } else {
      process.env.LOCAL_STAGEBUS = originalLocalStagebus;
    }
  });

  it('computes deterministic hashes and generates isolated SW scripts', () => {
    const h1 = computeShortHash(['assets/a.js', 'assets/b.css']);
    const h2 = computeShortHash(['assets/a.js', 'assets/b.css']);
    const h3 = computeShortHash(['assets/a.js', 'assets/c.css']);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).toHaveLength(10);

    const script = buildServiceWorkerScript('wsm-precache-', 'wsm-precache-v2-abc', [
      './',
      './index.html',
    ]);
    expect(script).toContain('const CACHE_PREFIX = "wsm-precache-";');
    expect(script).toContain('Cross-Origin-Embedder-Policy');
    expect(script).toContain("event.data.type === 'SKIP_WAITING'");

    const plugin = sbusPwaPlugin({ cachePrefix: 'wsm-precache-', cacheVersion: 'v2' });
    expect(plugin.name).toBe('sbus-offline-sw-plugin');

    const nonIsolated = buildServiceWorkerScript(
      'sm-precache-',
      'sm-precache-v1-abc',
      ['./', './index.html'],
      { crossOriginIsolation: false },
    );
    expect(nonIsolated).toContain('const CACHE_PREFIX = "sm-precache-";');
    expect(nonIsolated).not.toContain('Cross-Origin-Embedder-Policy');
  });

  it('embeds excludePathPrefixes, preserveCacheNames, and offlineCacheRoutes in SW scripts', () => {
    const script = buildServiceWorkerScript(
      'sm-precache-',
      'sm-precache-v1-xyz',
      ['./', './index.html'],
      {
        crossOriginIsolation: false,
        excludePathPrefixes: ['/api/', '/hardware/'],
        preserveCacheNames: ['sm-manuals-v1'],
        offlineCacheRoutes: [
          { pathPrefix: '/api/manuals/', pathSuffix: '.pdf', cacheName: 'sm-manuals-v1' },
        ],
      },
    );

    expect(script).toContain('const EXCLUDE_PATH_PREFIXES = ["/api/","/hardware/"];');
    expect(script).toContain('const PRESERVE_CACHE_NAMES = ["sm-manuals-v1"];');
    expect(script).toContain(
      'const OFFLINE_CACHE_ROUTES = [{"pathPrefix":"/api/manuals/","pathSuffix":".pdf","cacheName":"sm-manuals-v1"}];',
    );
    expect(script).toContain('!PRESERVE_CACHE_NAMES.includes(key)');
    expect(script).toContain('matchOfflineCacheRoute(url.pathname)');
    expect(script).toContain('EXCLUDE_PATH_PREFIXES.some');
  });

  it('sbusLocalDevPlugin returns undefined when LOCAL_STAGEBUS is unset and aliases local sources when set', () => {
    const dummyEnv: ConfigEnv = { command: 'serve', mode: 'development' };
    delete process.env.LOCAL_STAGEBUS;

    const unsetPlugin = sbusLocalDevPlugin();
    expect(unsetPlugin.name).toBe('sbus-local-dev-plugin');
    const unsetHook = unsetPlugin.config as (
      cfg: UserConfig,
      env: ConfigEnv,
    ) => UserConfig | undefined;
    expect(unsetHook({}, dummyEnv)).toBeUndefined();

    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sbus-local-dev-'));
    try {
      const appDir = path.join(tmpRoot, 'app');
      const localSbusDir = path.join(tmpRoot, 'stagebus');
      const extraDir = path.join(tmpRoot, 'shared');
      fs.mkdirSync(path.join(localSbusDir, 'src'), { recursive: true });
      fs.mkdirSync(appDir, { recursive: true });
      fs.mkdirSync(extraDir, { recursive: true });

      process.env.LOCAL_STAGEBUS = '../stagebus';
      const plugin = sbusLocalDevPlugin({ baseDir: appDir, allowDirs: [extraDir] });
      const hook = plugin.config as (cfg: UserConfig, env: ConfigEnv) => UserConfig | undefined;
      const result = hook({}, dummyEnv);

      expect(result).toBeDefined();
      expect(result?.resolve?.dedupe).toEqual(['lit']);
      expect(result?.server?.fs?.allow).toEqual([appDir, localSbusDir, extraDir]);

      const aliases = result?.resolve?.alias as { find: string | RegExp; replacement: string }[];
      expect(aliases).toHaveLength(6);
      expect(aliases.find((a) => a.find === 'stagebus/pwa/client')?.replacement).toBe(
        path.join(localSbusDir, 'src/pwa/register-sw.ts'),
      );
      expect(aliases.find((a) => a.find === 'stagebus/pwa/sw')?.replacement).toBe(
        path.join(localSbusDir, 'src/pwa/sw-core.ts'),
      );
      expect(aliases.find((a) => a.find === 'stagebus/pwa/vite')?.replacement).toBe(
        path.join(localSbusDir, 'src/pwa/vite-pwa-plugin.ts'),
      );
      expect(aliases.find((a) => a.find === 'stagebus/pwa/wco')?.replacement).toBe(
        path.join(localSbusDir, 'src/pwa/wco.ts'),
      );
      expect(
        aliases.find((a) => a.find === 'stagebus/doc-tools/e2e-coverage-fixture')?.replacement,
      ).toBe(path.join(localSbusDir, 'src/doc-tools/e2e-coverage-fixture.ts'));

      const wildcard = aliases.find((a) => a.find instanceof RegExp);
      expect(wildcard).toBeDefined();
      expect('stagebus/ui'.replace(wildcard!.find as RegExp, wildcard!.replacement)).toBe(
        path.join(localSbusDir, 'src/ui/index.ts'),
      );
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('respects Vite config.base in middleware and hashes publicDir + bundle contents on build', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sbus-pwa-base-'));
    try {
      const publicDir = path.join(tmpRoot, 'public');
      fs.mkdirSync(publicDir, { recursive: true });
      fs.writeFileSync(path.join(publicDir, 'manifest.webmanifest'), '{"name":"v1"}', 'utf8');

      const plugin = sbusPwaPlugin({
        cachePrefix: 'te-shell-',
        cacheVersion: 'v1',
        staticPaths: ['/index.html', '/manifest.webmanifest'],
        crossOriginIsolation: false,
      });

      const configResolved = plugin.configResolved as (config: ResolvedConfig) => void;
      configResolved({ base: '/TwinEntry/', publicDir } as ResolvedConfig);

      // Verify dev middleware serves /TwinEntry/sw.js with base-prefixed precache URLs
      const middlewares: Array<
        (
          req: { url?: string },
          res: { setHeader: ReturnType<typeof vi.fn>; end: ReturnType<typeof vi.fn> },
          next: () => void,
        ) => void
      > = [];
      const configureServer = plugin.configureServer as (server: {
        middlewares: { use: (fn: (typeof middlewares)[number]) => void };
      }) => void;
      configureServer({ middlewares: { use: (fn) => middlewares.push(fn) } });

      const res = { setHeader: vi.fn(), end: vi.fn() };
      const next = vi.fn();
      middlewares[0]?.({ url: '/TwinEntry/sw.js' }, res, next);
      expect(next).not.toHaveBeenCalled();
      const swBody = String(res.end.mock.calls[0]?.[0] ?? '');
      expect(swBody).toContain('"/TwinEntry/"');
      expect(swBody).toContain('"/TwinEntry/index.html"');
      expect(swBody).toContain('"/TwinEntry/manifest.webmanifest"');

      // Verify generateBundle cache hash changes when publicDir file bytes change
      const emitted: Array<{ source: string }> = [];
      const generateBundle = plugin.generateBundle as (
        this: { emitFile: (file: { source: string }) => void },
        opts: unknown,
        bundle: Record<string, { code?: string; source?: string }>,
      ) => void;
      const emitCtx = { emitFile: (f: { source: string }) => emitted.push(f) };
      generateBundle.call(emitCtx, {}, { 'assets/app.js': { code: 'console.log(1);' } });
      const firstScript = emitted[0]?.source ?? '';

      fs.writeFileSync(path.join(publicDir, 'manifest.webmanifest'), '{"name":"v2"}', 'utf8');
      generateBundle.call(emitCtx, {}, { 'assets/app.js': { code: 'console.log(1);' } });
      const secondScript = emitted[1]?.source ?? '';

      const extractCacheName = (src: string) => /const CACHE_NAME = "([^"]+)";/.exec(src)?.[1];
      expect(extractCacheName(firstScript)).toBeTruthy();
      expect(extractCacheName(firstScript)).not.toBe(extractCacheName(secondScript));
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
