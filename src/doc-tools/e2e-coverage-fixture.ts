// Copyright (C) 2026 WebSoundTools Contributors
// SPDX-License-Identifier: MIT

/**
 * Opt-in Playwright fixture that captures Chromium V8 JS coverage when
 * `WST_E2E_COVERAGE=1` is set and writes raw entries to `coverage/e2e/.raw/`.
 *
 * When `WST_E2E_COVERAGE` is unset, this fixture is a zero-overhead no-op.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as base, expect } from '@playwright/test';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RAW_DIR = resolve(REPO_ROOT, 'coverage', 'e2e', '.raw');

function inferAppName(testFilePath: string): string {
  const normalized = testFilePath.replaceAll('\\', '/');
  const m = /apps\/([^/]+)\//.exec(normalized);
  return m ? m[1] : 'unknown';
}

export const test = base.extend<{ _coverageCollector: void }>({
  _coverageCollector: [
    async ({ page }, use, testInfo) => {
      if (process.env.WST_E2E_COVERAGE !== '1') {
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
        mkdirSync(RAW_DIR, { recursive: true });
        const appName = inferAppName(testInfo.file);
        const safeTitle = testInfo.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 60);
        const outPath = resolve(
          RAW_DIR,
          `${appName}--${safeTitle}--${testInfo.workerIndex}-${Date.now()}.json`,
        );
        writeFileSync(outPath, JSON.stringify({ appName, entries: filtered }), 'utf8');
      }
    },
    { auto: true },
  ],
});

export { expect };
