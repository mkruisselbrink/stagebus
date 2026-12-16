// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Generic Playwright Critical User Journey (CUJ) runner with Retina desktop (`1440×900 @ 2x`)
 * and mobile (`390×844 @ 2x`) presets, fail-fast `pageerror` detection, and `snap` / `snapFull`
 * screenshot helpers.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import {
  collectDeclaredCujShots,
  writeCujDocs,
  type CujDomainSuiteDoc,
  type RenderCujDocsOptions,
} from './cuj-docs.js';
import type { ScreenshotTheme } from './screenshot-spec.js';

/** Named viewport preset supported by {@link createCujRunner}. */
export type CujViewportPreset = 'desktop' | 'mobile';

/** Explicit Playwright viewport and device-scale settings for a CUJ run. */
export interface CujViewportConfig {
  readonly width: number;
  readonly height: number;
  readonly deviceScaleFactor: number;
  readonly isMobile?: boolean;
  readonly hasTouch?: boolean;
}

/** Standard Retina desktop (`1440×900 @ 2x`) and mobile (`390×844 @ 2x`) CUJ presets. */
export const CUJ_VIEWPORT_PRESETS: Readonly<Record<CujViewportPreset, CujViewportConfig>> = {
  desktop: {
    width: 1440,
    height: 900,
    deviceScaleFactor: 2,
    isMobile: false,
    hasTouch: false,
  },
  mobile: {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
};

/** Configuration options for {@link createCujRunner}. */
export interface CujRunnerOptions {
  /** Directory where captured CUJ PNGs are written (created automatically if missing). */
  readonly outDir: string;
  /** Base URL of the running application under test (e.g. `http://127.0.0.1:4173`). */
  readonly baseUrl: string;
  /** Viewport preset (`'desktop'` or `'mobile'`) or explicit configuration. Defaults to `'desktop'`. */
  readonly viewport?: CujViewportPreset | CujViewportConfig;
  /** Settle delay in milliseconds before each screenshot capture. Defaults to `240`. */
  readonly settleMs?: number;
  /** Optional existing Playwright Browser instance; when omitted, Chromium is launched and closed automatically. */
  readonly browser?: Browser;
  /** Optional color scheme to emulate on the browser context. */
  readonly colorScheme?: ScreenshotTheme;
  /** When true (default), any uncaught browser `pageerror` fails the CUJ run immediately. */
  readonly failOnPageError?: boolean;
  /**
   * Optional co-located CUJ suite specs. When provided, every `snap(name)` / `snapFull(name)`
   * call is validated against the declared shots (failing fast on undocumented screenshots).
   */
  readonly suites?: readonly CujDomainSuiteDoc[];
  /**
   * Optional directory where `README.md` and `<slug>.md` CUJ guides are written after a
   * successful run (requires `suites` and `docsOptions`).
   */
  readonly docsDir?: string;
  /** Rendering options used when `docsDir` and `suites` are provided. */
  readonly docsOptions?: RenderCujDocsOptions;
}

/** Live CUJ session passed into {@link CujRunner.run}. */
export interface CujSession {
  readonly browser: Browser;
  readonly context: BrowserContext;
  readonly page: Page;
  readonly baseUrl: string;
  readonly outDir: string;
  /** Captures a viewport Retina PNG named `<name>.png` in `outDir` and returns its absolute path. */
  snap(name: string): Promise<string>;
  /** Captures a full-page Retina PNG named `<name>.png` in `outDir` and returns its absolute path. */
  snapFull(name: string): Promise<string>;
  /** Opens an additional page in the same browser context with fail-fast `pageerror` monitoring attached. */
  newPage(): Promise<Page>;
  /** Returns the total number of screenshots captured so far in this session. */
  getShotCount(): number;
  /** Returns all uncaught browser `pageerror` errors observed during this session. */
  getPageErrors(): readonly Error[];
}

/** Result returned by {@link CujRunner.run}. */
export interface CujRunResult<T> {
  readonly result: T;
  readonly shotCount: number;
  readonly outDir: string;
}

/** Reusable CUJ runner handle created by {@link createCujRunner}. */
export interface CujRunner {
  /** Opens a configured Retina Playwright session, runs `fn`, and guarantees browser/context cleanup. */
  run<T>(fn: (session: CujSession) => Promise<T>): Promise<CujRunResult<T>>;
}

function resolveViewport(
  viewport: CujViewportPreset | CujViewportConfig | undefined,
): CujViewportConfig {
  if (!viewport) return CUJ_VIEWPORT_PRESETS.desktop;
  if (typeof viewport === 'string') return CUJ_VIEWPORT_PRESETS[viewport];
  return viewport;
}

/**
 * Creates a reusable Playwright CUJ runner with Retina desktop/mobile presets,
 * fail-fast `pageerror` handling, and `snap` / `snapFull` capture helpers.
 */
export function createCujRunner(options: CujRunnerOptions): CujRunner {
  const outDir = path.resolve(options.outDir);
  const vp = resolveViewport(options.viewport);
  const settleMs = options.settleMs ?? 240;
  const failOnPageError = options.failOnPageError ?? true;
  const declaredShots = options.suites ? collectDeclaredCujShots(options.suites) : null;

  const assertDeclaredShot = (name: string): void => {
    if (!declaredShots) return;
    const base = name.endsWith('.png') ? name.slice(0, -4) : name;
    if (!declaredShots.has(base)) {
      throw new Error(
        `Undeclared CUJ screenshot "${base}" — declare it in the domain runner's CUJ_SUITE_DOC.`,
      );
    }
  };

  return {
    async run<T>(fn: (session: CujSession) => Promise<T>): Promise<CujRunResult<T>> {
      fs.mkdirSync(outDir, { recursive: true });

      const ownsBrowser = !options.browser;
      const browser =
        options.browser ?? (await (await import('@playwright/test')).chromium.launch());

      let context: BrowserContext | undefined;
      try {
        context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          deviceScaleFactor: vp.deviceScaleFactor,
          isMobile: vp.isMobile,
          hasTouch: vp.hasTouch,
          colorScheme: options.colorScheme,
        });

        const pageErrors: Error[] = [];
        let rejectOnPageError: ((err: Error) => void) | undefined;
        const pageErrorPromise = new Promise<never>((_resolve, reject) => {
          rejectOnPageError = reject;
        });
        // Prevent unhandled rejection warnings if fn() finishes or throws before any pageerror occurs.
        pageErrorPromise.catch(() => {});

        const attachErrorListener = (targetPage: Page): void => {
          targetPage.on('pageerror', (err) => {
            pageErrors.push(err);
            if (failOnPageError && rejectOnPageError) {
              rejectOnPageError(err);
            }
          });
        };

        const page = await context.newPage();
        attachErrorListener(page);

        let shotCount = 0;

        const snap = async (name: string): Promise<string> => {
          assertDeclaredShot(name);
          if (settleMs > 0) await page.waitForTimeout(settleMs);
          const outPath = path.join(outDir, name.endsWith('.png') ? name : `${name}.png`);
          fs.mkdirSync(path.dirname(outPath), { recursive: true });
          await page.screenshot({ path: outPath });
          shotCount += 1;
          return outPath;
        };

        const snapFull = async (name: string): Promise<string> => {
          assertDeclaredShot(name);
          if (settleMs > 0) await page.waitForTimeout(settleMs);
          const outPath = path.join(outDir, name.endsWith('.png') ? name : `${name}.png`);
          fs.mkdirSync(path.dirname(outPath), { recursive: true });
          await page.screenshot({ path: outPath, fullPage: true });
          shotCount += 1;
          return outPath;
        };

        const newPage = async (): Promise<Page> => {
          const extra = await context!.newPage();
          attachErrorListener(extra);
          return extra;
        };

        const session: CujSession = {
          browser,
          context,
          page,
          baseUrl: options.baseUrl,
          outDir,
          snap,
          snapFull,
          newPage,
          getShotCount: () => shotCount,
          getPageErrors: () => pageErrors,
        };

        const result = failOnPageError
          ? await Promise.race([fn(session), pageErrorPromise])
          : await fn(session);

        if (failOnPageError && pageErrors.length > 0) {
          throw pageErrors[0];
        }

        if (options.suites && options.docsDir && options.docsOptions) {
          writeCujDocs(options.suites, path.resolve(options.docsDir), options.docsOptions);
        }

        return { result, shotCount, outDir };
      } finally {
        if (context) {
          await context.close().catch(() => {});
        }
        if (ownsBrowser) {
          await browser.close().catch(() => {});
        }
      }
    },
  };
}
