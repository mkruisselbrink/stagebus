// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveE2eServer, startVitePreviewServer } from './e2e-server.js';
import { SbusPageDriverBase } from './page-driver.js';
import { validateRegisteredScenes } from './scene-validation.js';

describe('e2e-helpers', () => {
  const originalCi = process.env.CI;

  afterEach(() => {
    if (originalCi === undefined) {
      delete process.env.CI;
    } else {
      process.env.CI = originalCi;
    }
  });

  it('resolveE2eServer always uses defaultPort without reuse in CI', () => {
    process.env.CI = 'true';
    expect(resolveE2eServer(5173, 5273, 'my-app')).toEqual({
      port: 5173,
      reuseExistingServer: false,
    });
  });

  it('resolveE2eServer handles match, other, and free probe results', () => {
    delete process.env.CI;
    const seen: string[] = [];

    expect(
      resolveE2eServer(5173, 5273, 'my-target-app', (url, tag) => {
        seen.push(`${url}|${tag}`);
        return 'match';
      }),
    ).toEqual({ port: 5173, reuseExistingServer: true });

    expect(resolveE2eServer(5173, 5273, 'my-target-app', () => 'other')).toEqual({
      port: 5273,
      reuseExistingServer: false,
    });

    expect(resolveE2eServer(5173, 5273, 'my-target-app', () => 'free')).toEqual({
      port: 5173,
      reuseExistingServer: true,
    });

    expect(seen).toEqual(['http://localhost:5173/|my-target-app']);
  });

  it('startVitePreviewServer resolves when the spawned script prints the port and stops cleanly', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbus-preview-test-'));
    const fakeVite = path.join(tmpDir, 'fake-vite.mjs');
    fs.writeFileSync(
      fakeVite,
      `const portIdx = process.argv.indexOf('--port');
const port = portIdx >= 0 ? process.argv[portIdx + 1] : '0';
console.log('  Local:   http://localhost:' + port + '/');
const keepAlive = setInterval(() => {}, 10000);
process.on('SIGTERM', () => { clearInterval(keepAlive); process.exit(0); });
`,
      'utf8',
    );

    try {
      const handle = await startVitePreviewServer({
        cwd: tmpDir,
        port: 49123,
        viteBin: fakeVite,
        label: 'FakeApp',
        timeoutMs: 5000,
      });
      expect(handle.url).toBe('http://localhost:49123');
      expect(handle.process.pid).toBeGreaterThan(0);
      handle.stop();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('startVitePreviewServer rejects on early non-zero exit', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbus-preview-fail-'));
    const failVite = path.join(tmpDir, 'fail-vite.mjs');
    fs.writeFileSync(failVite, `console.error('port in use'); process.exit(2);\n`, 'utf8');

    try {
      await expect(
        startVitePreviewServer({
          cwd: tmpDir,
          port: 49124,
          viteBin: failVite,
          label: 'FailApp',
          timeoutMs: 5000,
        }),
      ).rejects.toThrow(/FailApp preview exited early \(2\):.*port in use/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('validateRegisteredScenes passes on exact bidirectional match and throws on drift', () => {
    const specs = [
      { scene: 'overview' },
      { scene: 'eq-panel' },
      { scene: undefined }, // declarative non-scene spec ignored
    ];
    expect(() => validateRegisteredScenes(specs, new Set(['overview', 'eq-panel']))).not.toThrow();
    expect(() => validateRegisteredScenes(specs, ['overview', 'eq-panel'])).not.toThrow();

    expect(() => validateRegisteredScenes(specs, ['overview'])).toThrow(/Unknown scene "eq-panel"/);
    expect(() => validateRegisteredScenes(specs, ['overview', 'eq-panel', 'extra'])).toThrow(
      /Registered scene "extra" has no Markdown/,
    );
  });

  it('SbusPageDriverBase delegates typed testid, theme, print media, and offline reload', async () => {
    const calls: string[] = [];
    const mockPage = {
      getByTestId: vi.fn((id: string) => ({ testId: id })),
      evaluate: vi.fn(async () => {
        calls.push('evaluate');
      }),
      emulateMedia: vi.fn(async (opts: Record<string, unknown>) => {
        calls.push(`emulateMedia:${JSON.stringify(opts)}`);
      }),
      reload: vi.fn(async () => {
        calls.push('reload');
      }),
    } as unknown as Page;

    const mockContext = {
      setOffline: vi.fn(async (offline: boolean) => {
        calls.push(`setOffline:${offline}`);
      }),
    } as unknown as BrowserContext;

    const driver = new SbusPageDriverBase<'save-btn' | 'title'>(mockPage);
    expect(driver.byTestId('save-btn')).toEqual({ testId: 'save-btn' });

    await driver.setColorScheme('dark');
    const result = await driver.withPrintMedia(async () => {
      calls.push('inside-print');
      return 42;
    });
    expect(result).toBe(42);

    await driver.reloadOffline(mockContext);

    expect(calls).toEqual([
      'emulateMedia:{"colorScheme":"dark"}',
      'evaluate',
      'emulateMedia:{"media":"print"}',
      'evaluate',
      'inside-print',
      'emulateMedia:{"media":"screen"}',
      'evaluate',
      'setOffline:true',
      'reload',
      'evaluate',
    ]);
  });
});
