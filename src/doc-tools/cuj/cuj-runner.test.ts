// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import { describe, expect, it, vi } from 'vitest';
import type { CujDomainSuiteDoc } from './cuj-docs.js';
import { CUJ_VIEWPORT_PRESETS, createCujRunner } from './cuj-runner.js';

interface MockPageHandle {
  readonly page: Page;
  readonly emitPageError: (err: Error) => void;
  readonly screenshotCalls: Array<{ readonly path: string; readonly fullPage?: boolean }>;
  readonly waitCalls: number[];
}

function createMockPage(): MockPageHandle {
  const listeners: Record<string, Array<(err: Error) => void>> = {};
  const screenshotCalls: Array<{ readonly path: string; readonly fullPage?: boolean }> = [];
  const waitCalls: number[] = [];

  const page = {
    on: vi.fn((event: string, cb: (err: Error) => void) => {
      (listeners[event] ??= []).push(cb);
    }),
    waitForTimeout: vi.fn(async (ms: number) => {
      waitCalls.push(ms);
    }),
    screenshot: vi.fn(async (opts: { path: string; fullPage?: boolean }) => {
      screenshotCalls.push(opts);
      fs.writeFileSync(opts.path, Buffer.from('png-stub'));
    }),
  } as unknown as Page;

  return {
    page,
    emitPageError: (err: Error) => {
      for (const cb of listeners.pageerror ?? []) cb(err);
    },
    screenshotCalls,
    waitCalls,
  };
}

function createMockBrowser() {
  const pages: MockPageHandle[] = [];
  const contextClose = vi.fn(async () => {});
  const newContext = vi.fn(async (_opts: Record<string, unknown>) => {
    const context = {
      newPage: vi.fn(async () => {
        const handle = createMockPage();
        pages.push(handle);
        return handle.page;
      }),
      close: contextClose,
    } as unknown as BrowserContext;
    return context;
  });
  const browserClose = vi.fn(async () => {});
  const browser = {
    newContext,
    close: browserClose,
  } as unknown as Browser;

  return { browser, newContext, contextClose, browserClose, pages };
}

const SAMPLE_SUITES: readonly CujDomainSuiteDoc[] = [
  {
    slug: 'setup-flow',
    title: 'Setup & Export Flow',
    summary: 'Verifies initial workspace setup and export.',
    scriptPath: 'docs/scripts/cuj-setup-flow.ts',
    journeys: [
      {
        id: 'CUJ-1',
        title: 'Create & Export',
        routes: '/',
        steps: ['Open workspace', 'Capture full view'],
        shots: [
          { shot: 'cuj01-home', caption: 'Home workspace' },
          { shot: 'cuj01-full.png', caption: 'Full page scroll' },
        ],
      },
    ],
  },
];

describe('cuj-runner', () => {
  it('configures viewport presets, colorScheme, snap/snapFull, and writes CUJ docs on success', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbus-cuj-run-'));
    try {
      const outDir = path.join(tmpDir, 'shots');
      const docsDir = path.join(tmpDir, 'docs');
      const mock = createMockBrowser();

      const runner = createCujRunner({
        outDir,
        baseUrl: 'http://127.0.0.1:4173',
        viewport: 'mobile',
        colorScheme: 'light',
        settleMs: 120,
        browser: mock.browser,
        suites: SAMPLE_SUITES,
        docsDir,
        docsOptions: { appName: 'StageManifest' },
      });

      const res = await runner.run(async (session) => {
        expect(session.baseUrl).toBe('http://127.0.0.1:4173');
        expect(session.outDir).toBe(path.resolve(outDir));
        expect(session.getShotCount()).toBe(0);

        const p1 = await session.snap('cuj01-home');
        const p2 = await session.snapFull('cuj01-full.png');
        expect(p1).toBe(path.join(path.resolve(outDir), 'cuj01-home.png'));
        expect(p2).toBe(path.join(path.resolve(outDir), 'cuj01-full.png'));
        expect(session.getShotCount()).toBe(2);
        return 'ok';
      });

      expect(res).toEqual({
        result: 'ok',
        shotCount: 2,
        outDir: path.resolve(outDir),
      });

      expect(mock.newContext).toHaveBeenCalledWith({
        viewport: {
          width: CUJ_VIEWPORT_PRESETS.mobile.width,
          height: CUJ_VIEWPORT_PRESETS.mobile.height,
        },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        colorScheme: 'light',
      });

      const mainPage = mock.pages[0]!;
      expect(mainPage.waitCalls).toEqual([120, 120]);
      expect(mainPage.screenshotCalls).toEqual([
        { path: path.join(path.resolve(outDir), 'cuj01-home.png') },
        { path: path.join(path.resolve(outDir), 'cuj01-full.png'), fullPage: true },
      ]);

      expect(fs.existsSync(path.join(docsDir, 'README.md'))).toBe(true);
      expect(fs.existsSync(path.join(docsDir, 'setup-flow.md'))).toBe(true);
      // External browser passed via options.browser must not be closed by runner
      expect(mock.contextClose).toHaveBeenCalledTimes(1);
      expect(mock.browserClose).not.toHaveBeenCalled();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('rejects undeclared screenshots when suites are provided and skips docs on failure', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbus-cuj-undecl-'));
    try {
      const docsDir = path.join(tmpDir, 'docs');
      const mock = createMockBrowser();
      const runner = createCujRunner({
        outDir: path.join(tmpDir, 'shots'),
        baseUrl: 'http://127.0.0.1:4173',
        settleMs: 0,
        browser: mock.browser,
        suites: SAMPLE_SUITES,
        docsDir,
        docsOptions: { appName: 'StageManifest' },
      });

      await expect(
        runner.run(async (session) => {
          await session.snap('undeclared-shot');
        }),
      ).rejects.toThrow(/Undeclared CUJ screenshot "undeclared-shot"/);

      expect(mock.pages[0]!.waitCalls).toEqual([]);
      expect(fs.existsSync(docsDir)).toBe(false);
      expect(mock.contextClose).toHaveBeenCalledTimes(1);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('fails fast on pageerror across main and newPage() by default, and supports failOnPageError: false', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbus-cuj-err-'));
    try {
      // 1. failOnPageError: true rejects immediately when extra page emits pageerror
      const mockFail = createMockBrowser();
      const failRunner = createCujRunner({
        outDir: path.join(tmpDir, 'shots-fail'),
        baseUrl: 'http://127.0.0.1:4173',
        viewport: { width: 1024, height: 768, deviceScaleFactor: 1 },
        browser: mockFail.browser,
      });

      await expect(
        failRunner.run(async (session) => {
          await session.newPage();
          // Trigger error from the second page opened via session.newPage()
          mockFail.pages[1]!.emitPageError(new Error('Uncaught boom in popup'));
          await new Promise((resolve) => setTimeout(resolve, 200));
        }),
      ).rejects.toThrow('Uncaught boom in popup');
      expect(mockFail.contextClose).toHaveBeenCalledTimes(1);

      // 2. failOnPageError: false collects pageErrors without failing the run
      const mockCollect = createMockBrowser();
      const collectRunner = createCujRunner({
        outDir: path.join(tmpDir, 'shots-collect'),
        baseUrl: 'http://127.0.0.1:4173',
        failOnPageError: false,
        browser: mockCollect.browser,
      });

      const recorded = await collectRunner.run(async (session) => {
        mockCollect.pages[0]!.emitPageError(new Error('Non-fatal warning'));
        return session.getPageErrors().map((e) => e.message);
      });
      expect(recorded.result).toEqual(['Non-fatal warning']);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('launches and closes Chromium automatically when browser option is omitted', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbus-cuj-launch-'));
    const mock = createMockBrowser();
    const launch = vi.fn(async () => mock.browser);

    vi.resetModules();
    vi.doMock('@playwright/test', () => ({
      chromium: { launch },
    }));

    try {
      const mod = await import('./cuj-runner.js');
      const runner = mod.createCujRunner({
        outDir: tmpDir,
        baseUrl: 'http://127.0.0.1:4173',
      });
      const out = await runner.run(async () => 'launched');
      expect(out.result).toBe('launched');
      expect(launch).toHaveBeenCalledTimes(1);
      expect(mock.contextClose).toHaveBeenCalledTimes(1);
      expect(mock.browserClose).toHaveBeenCalledTimes(1);
    } finally {
      vi.doUnmock('@playwright/test');
      vi.resetModules();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
