// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared Playwright Page Object base class (`SbusPageDriverBase`) with typed `data-testid`
 * lookups, Lit Shadow-DOM settle waits, color-scheme emulation, print-media scoping, and
 * offline reload helpers. Uses type-only `@playwright/test` imports.
 */

import type { BrowserContext, Locator, Page } from '@playwright/test';
import { waitForLitUiSettled } from '../capture/screenshot-runner.js';

/**
 * Base class for Playwright page drivers in Lit/StageBus web applications.
 */
export class SbusPageDriverBase<TTestId extends string = string> {
  /** Underlying Playwright `Page` driven by this page object. */
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /** Returns a Playwright `Locator` matching the given typed `data-testid`. */
  byTestId(id: TTestId): Locator {
    return this.page.getByTestId(id);
  }

  /** Waits for fonts, recursive Shadow-DOM Lit `updateComplete` passes, and animation frames. */
  async waitForUiSettled(): Promise<void> {
    await waitForLitUiSettled(this.page);
  }

  /** Switches emulated `prefers-color-scheme` to `'light'` or `'dark'` and waits for UI settle. */
  async setColorScheme(theme: 'light' | 'dark'): Promise<void> {
    await this.page.emulateMedia({ colorScheme: theme });
    await this.waitForUiSettled();
  }

  /**
   * Emulates CSS `print` media for the duration of `fn`, restoring `screen` media in `finally`.
   */
  async withPrintMedia<T>(fn: () => Promise<T>): Promise<T> {
    await this.page.emulateMedia({ media: 'print' });
    await this.waitForUiSettled();
    try {
      return await fn();
    } finally {
      await this.page.emulateMedia({ media: 'screen' });
      await this.waitForUiSettled();
    }
  }

  /**
   * Transitions `context` offline, reloads the current page from Service Worker cache, and
   * waits for the UI to settle. Leaves `context` offline for subsequent assertions.
   */
  async reloadOffline(context: BrowserContext): Promise<void> {
    await context.setOffline(true);
    await this.page.reload({ waitUntil: 'domcontentloaded' });
    await this.waitForUiSettled();
  }
}
