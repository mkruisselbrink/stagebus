// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Opt-in Playwright fixture that captures Chromium V8 JS coverage when
 * `SBUS_E2E_COVERAGE=1` is set and writes raw entries to `coverage/e2e/.raw/`.
 *
 * When `SBUS_E2E_COVERAGE` is unset, this fixture is a zero-overhead no-op.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test as base, expect } from '@playwright/test';

/** Configuration options for {@link createE2eCoverageFixture}. */
export interface E2eCoverageFixtureOptions {
  /** Environment variable name checked for `'1'` to enable collection. Defaults to `'SBUS_E2E_COVERAGE'`. */
  readonly envVar?: string;
  /** Output directory for raw V8 coverage JSON dumps. Defaults to `<cwd>/coverage/e2e/.raw`. */
  readonly rawDir?: string;
  /** Optional explicit app name stored in each coverage dump instead of inferring from the test path. */
  readonly appName?: string;
}

function inferAppName(testFilePath: string): string {
  const normalized = testFilePath.replaceAll('\\', '/');
  const m = /apps\/([^/]+)\//.exec(normalized);
  return m ? m[1] : 'app';
}

/**
 * Creates a Playwright `test` fixture that records Chromium V8 JS coverage when
 * enabled via environment variable (`SBUS_E2E_COVERAGE=1` by default).
 */
export function createE2eCoverageFixture(options?: E2eCoverageFixtureOptions) {
  const envVar = options?.envVar ?? 'SBUS_E2E_COVERAGE';
  const rawDir =
    options?.rawDir ??
    process.env.SBUS_E2E_COVERAGE_DIR ??
    resolve(process.cwd(), 'coverage', 'e2e', '.raw');

  return base.extend<{ _sbusCoverageCollector: void }>({
    _sbusCoverageCollector: [
      async ({ page }, use, testInfo) => {
        if (process.env[envVar] !== '1') {
          await use();
          return;
        }

        await page.coverage.startJSCoverage({ resetOnNavigation: false });
        await use();
        const rawEntries = await page.coverage.stopJSCoverage();

        const filtered = rawEntries.filter((entry) => {
          if (!entry.url || !entry.source) return false;
          if (entry.url.includes('/node_modules/')) return false;
          if (entry.url.includes('/@vite/')) return false;
          if (entry.url.includes('/@id/')) return false;
          return (
            entry.url.startsWith('http://localhost:') || entry.url.startsWith('http://127.0.0.1:')
          );
        });

        if (filtered.length > 0) {
          mkdirSync(rawDir, { recursive: true });
          const appName = options?.appName ?? inferAppName(testInfo.file);
          const safeTitle = testInfo.title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 60);
          const outPath = resolve(
            rawDir,
            `${appName}--${safeTitle}--${testInfo.workerIndex}-${Date.now()}.json`,
          );
          writeFileSync(outPath, JSON.stringify({ appName, entries: filtered }), 'utf8');
        }
      },
      { auto: true },
    ],
  });
}

/** Default Playwright `test` instance with automatic `SBUS_E2E_COVERAGE=1` V8 coverage capture. */
export const test = createE2eCoverageFixture();

/** Re-exported Playwright `expect` assertion helper paired with {@link test}. */
export { expect };
