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

interface AliasEntry {
  readonly find: string | RegExp;
  readonly replacement: string;
}

/** Matches Vite's `resolve.alias` resolution order (`@rollup/plugin-alias` / Vite `matches()`). */
function resolveViteAlias(aliases: readonly AliasEntry[], importee: string): string | undefined {
  for (const entry of aliases) {
    if (entry.find instanceof RegExp) {
      if (entry.find.test(importee)) {
        return importee.replace(entry.find, entry.replacement);
      }
      continue;
    }
    const prefix = entry.find.endsWith('/') ? entry.find : `${entry.find}/`;
    if (importee === entry.find || importee.startsWith(prefix)) {
      return importee.replace(entry.find, entry.replacement);
    }
  }
  return undefined;
}

const EXPECTED_JS_SUBPATHS: ReadonlyArray<readonly [string, string]> = [
  ['stagebus/utils', 'utils/index.ts'],
  ['stagebus/utils/file-picker', 'utils/file-picker/index.ts'],
  ['stagebus/state', 'state/index.ts'],
  ['stagebus/session', 'session/index.ts'],
  ['stagebus/session/browser', 'session/browser/index.ts'],
  ['stagebus/pwa/client', 'pwa/client/index.ts'],
  ['stagebus/pwa/sw', 'pwa/sw/sw-core.ts'],
  ['stagebus/pwa/vite', 'pwa/vite/vite-pwa-plugin.ts'],
  ['stagebus/pwa/wco', 'pwa/client/wco.ts'],
  ['stagebus/ui', 'ui/index.ts'],
  ['stagebus/ui/all', 'ui/all.ts'],
  ['stagebus/ui/styles', 'ui/styles/index.ts'],
  ['stagebus/ui/controllers', 'ui/controllers/index.ts'],
  ['stagebus/ui/lazy-load', 'ui/controllers/lazy-load.ts'],
  ['stagebus/ui/toast-controller', 'ui/controllers/toast-controller.ts'],
  ['stagebus/ui/announce', 'ui/controllers/announce.ts'],
  ['stagebus/ui/combobox', 'ui/controls/index.ts'],
  ['stagebus/ui/embed-doc-switcher', 'ui/controls/embed-doc-switcher.ts'],
  ['stagebus/ui/icons', 'ui/icons/sbus-icons.ts'],
  ['stagebus/ui/inspector', 'ui/inspector/field-primitives.ts'],
  ['stagebus/ui/keyboard', 'ui/keyboard/shortcut-router.ts'],
  ['stagebus/ui/modal', 'ui/overlays/sbus-modal.ts'],
  ['stagebus/ui/toast', 'ui/overlays/sbus-toast.ts'],
  ['stagebus/ui/confirm-dialog', 'ui/overlays/sbus-confirm-dialog.ts'],
  ['stagebus/ui/session-conflict-dialog', 'ui/overlays/sbus-session-conflict-dialog.ts'],
  ['stagebus/ui/help-modal', 'ui/overlays/sbus-help-modal.ts'],
  ['stagebus/ui/status-banner', 'ui/overlays/sbus-status-banner.ts'],
  ['stagebus/ui/popover', 'ui/overlays/sbus-popover.ts'],
  ['stagebus/ui/entity-tree', 'ui/tree/entity-tree.ts'],
  ['stagebus/doc-tools', 'doc-tools/index.ts'],
  ['stagebus/doc-tools/e2e-coverage-fixture', 'doc-tools/e2e-coverage-fixture.ts'],
  ['stagebus/eslint', 'eslint/index.ts'],
  ['stagebus/vitest', 'vitest/index.ts'],
  ['stagebus/contracts', 'contracts/index.ts'],
  ['stagebus/contracts/wss', 'contracts/wss/index.ts'],
  ['stagebus/contracts/wss/validate-project', 'contracts/wss/validate-project.ts'],
  ['stagebus/contracts/wss/validate-speaker', 'contracts/wss/validate-speaker.ts'],
  ['stagebus/contracts/patch-manifest', 'contracts/patch-manifest/index.ts'],
  ['stagebus/contracts/handoff', 'contracts/handoff/index.ts'],
  ['stagebus/dsp', 'dsp/index.ts'],
  ['stagebus/acoustics', 'acoustics/index.ts'],
  ['stagebus/interconnect', 'interconnect/index.ts'],
  ['stagebus/embed', 'embed/index.ts'],
  ['stagebus/embed/contracts', 'embed/contracts.ts'],
  ['stagebus/canvas', 'canvas/index.ts'],
  ['stagebus/charts', 'charts/index.ts'],
  ['stagebus/audio-ui', 'audio-ui/index.ts'],
  ['stagebus/audio-ui/all', 'audio-ui/all.ts'],
  ['stagebus/audio-ui/knob', 'audio-ui/sbus-knob.ts'],
  ['stagebus/audio-ui/speaker-acoustics-card', 'audio-ui/sbus-speaker-acoustics-card.ts'],
  ['stagebus/audio-ui/dsp-chain-editor', 'audio-ui/sbus-dsp-chain-editor.ts'],
  ['stagebus/audio-ui/connector-icons', 'audio-ui/connector-icons.ts'],
  ['stagebus/audio-ui/connector-picker', 'audio-ui/sbus-connector-picker.ts'],
  ['stagebus/audio-ui/connector-multi-picker', 'audio-ui/sbus-connector-multi-picker.ts'],
  ['stagebus/audio-ui/signal-multi-picker', 'audio-ui/sbus-signal-multi-picker.ts'],
  ['stagebus/audio-ui/port-list-editor', 'audio-ui/sbus-port-list-editor.ts'],
  ['stagebus/audio-ui/interconnect-editor', 'audio-ui/sbus-interconnect-editor.ts'],
];

const EXPECTED_DEFINE_TAGS = [
  'sbus-chart-panel',
  'sbus-confirm-dialog',
  'sbus-connector-multi-picker',
  'sbus-connector-picker',
  'sbus-dsp-chain-editor',
  'sbus-entity-tree',
  'sbus-help-modal',
  'sbus-interconnect-editor',
  'sbus-knob',
  'sbus-modal',
  'sbus-port-list-editor',
  'sbus-session-conflict-dialog',
  'sbus-signal-multi-picker',
  'sbus-speaker-acoustics-card',
  'sbus-status-banner',
  'sbus-toast',
] as const;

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
    expect(script).toContain("event.data.type === 'SKIP_WAITING_IF_SOLO'");
    expect(script).toContain('self.clients');
    expect(script).toContain('clients.length <= 1');
    expect(script).toContain("event.data.type === 'SKIP_WAITING_IF_SOLO'");
    expect(script).toContain("self.clients");
    expect(script).toContain("clients.length <= 1");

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

  it('sbusLocalDevPlugin returns undefined when LOCAL_STAGEBUS is unset and resolves every package subpath 1:1 when set', () => {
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

      for (const [, rel] of EXPECTED_JS_SUBPATHS) {
        const target = path.join(localSbusDir, 'src', rel);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, '// stub\n', 'utf8');
      }
      for (const tag of EXPECTED_DEFINE_TAGS) {
        const target = path.join(localSbusDir, 'src/define', `${tag}.ts`);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, '// stub\n', 'utf8');
      }

      process.env.LOCAL_STAGEBUS = '../stagebus';
      const plugin = sbusLocalDevPlugin({ baseDir: appDir, allowDirs: [extraDir] });
      const hook = plugin.config as (cfg: UserConfig, env: ConfigEnv) => UserConfig | undefined;
      const result = hook({}, dummyEnv);

      expect(result).toBeDefined();
      expect(result?.resolve?.dedupe).toEqual(['lit']);
      expect(result?.server?.fs?.allow).toEqual([appDir, localSbusDir, extraDir]);

      const aliases = result?.resolve?.alias as AliasEntry[];
      expect(aliases).toHaveLength(EXPECTED_JS_SUBPATHS.length + 1);

      for (const [subpath, expectedRel] of EXPECTED_JS_SUBPATHS) {
        const resolved = resolveViteAlias(aliases, subpath);
        const expectedAbs = path.join(localSbusDir, 'src', expectedRel);
        expect(resolved, `subpath ${subpath}`).toBe(expectedAbs);
        expect(fs.existsSync(resolved!), `file exists for ${subpath}`).toBe(true);
      }

      for (const tag of EXPECTED_DEFINE_TAGS) {
        const subpath = `stagebus/define/${tag}`;
        const resolved = resolveViteAlias(aliases, subpath);
        const expectedAbs = path.join(localSbusDir, 'src/define', `${tag}.ts`);
        expect(resolved, `subpath ${subpath}`).toBe(expectedAbs);
        expect(fs.existsSync(resolved!), `file exists for ${subpath}`).toBe(true);
      }

      // Verify local pwa/* targets exist in the real repository src/ tree
      const repoSrcDir = path.resolve(import.meta.dirname, '../..');
      for (const subpath of [
        'stagebus/pwa/client',
        'stagebus/pwa/sw',
        'stagebus/pwa/vite',
        'stagebus/pwa/wco',
      ]) {
        const resolved = resolveViteAlias(aliases, subpath)!;
        const relFromSrc = path.relative(path.join(localSbusDir, 'src'), resolved);
        expect(fs.existsSync(path.join(repoSrcDir, relFromSrc)), `repo src/${relFromSrc}`).toBe(
          true,
        );
      }
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('cross-checks every JS subpath in package.json exports resolves 1:1 through sbusLocalDevPlugin', () => {
    const repoRoot = path.resolve(import.meta.dirname, '../../..');
    const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8')) as {
      exports: Record<string, string | { import?: string; types?: string }>;
    };

    process.env.LOCAL_STAGEBUS = '.';
    const plugin = sbusLocalDevPlugin({ baseDir: repoRoot });
    const hook = plugin.config as (cfg: UserConfig, env: ConfigEnv) => UserConfig | undefined;
    const result = hook({}, { command: 'serve', mode: 'development' });
    const aliases = (result?.resolve?.alias ?? []) as AliasEntry[];

    const pkgJsSubpaths: Array<readonly [string, string]> = [];
    for (const [key, entry] of Object.entries(pkg.exports)) {
      if (typeof entry === 'string') continue;
      const importTarget = entry.import;
      if (!importTarget?.endsWith('.js')) continue;

      if (key === './define/*') {
        const defineDir = path.join(repoRoot, 'src/define');
        const defineFiles = fs
          .readdirSync(defineDir)
          .filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))
          .sort();
        expect(defineFiles.map((f) => f.replace(/\.ts$/, ''))).toEqual([...EXPECTED_DEFINE_TAGS]);
        for (const file of defineFiles) {
          const tag = file.replace(/\.ts$/, '');
          const resolved = resolveViteAlias(aliases, `stagebus/define/${tag}`);
          expect(resolved, `stagebus/define/${tag}`).toBe(path.join(defineDir, file));
          expect(fs.existsSync(resolved!)).toBe(true);
        }
        continue;
      }

      const subpath = key === '.' ? 'stagebus' : `stagebus/${key.slice(2)}`;
      const expectedRel = importTarget.replace(/^\.\/dist\//, '').replace(/\.js$/, '.ts');
      pkgJsSubpaths.push([subpath, expectedRel]);

      const resolved = resolveViteAlias(aliases, subpath);
      const expectedAbs = path.join(repoRoot, 'src', expectedRel);
      expect(resolved, `package.json export ${key}`).toBe(expectedAbs);
      expect(fs.existsSync(resolved!), `src file exists for ${key}`).toBe(true);
    }

    expect([...pkgJsSubpaths].sort()).toEqual([...EXPECTED_JS_SUBPATHS].sort());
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
