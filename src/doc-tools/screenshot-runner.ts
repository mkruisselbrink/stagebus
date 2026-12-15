// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Generic declarative screenshot runner that executes a `MarkdownScreenshotSpec`
 * (`url`, `theme`, `setup`, `steps`), verifies zero horizontal layout overflow,
 * renders optional Top-Layer callouts, and saves the Retina PNG.
 */

import path from 'node:path';
import type { Page } from '@playwright/test';
import {
  assertNoHorizontalOverflow,
  captureDocScreenshot,
  type HorizontalOverflowOptions,
} from './annotation-overlay.js';
import type {
  MarkdownScreenshotSpec,
  ScreenshotStepSpec,
  ScreenshotTheme,
} from './screenshot-spec.js';

/** Runtime context passed to custom `setup:` and `custom:` step handlers. */
export interface ScreenshotRunnerContext {
  readonly baseUrl: string;
  readonly waitForUiSettled: () => Promise<void>;
}

/** Named setup hook invoked before declarative `steps` execute. */
export type ScreenshotSetupHandler = (
  page: Page,
  spec: MarkdownScreenshotSpec,
  context: ScreenshotRunnerContext,
) => Promise<void>;

/** Named custom step handler invoked for `{ custom: "<name>", args? }` YAML steps. */
export type CustomStepHandler = (
  page: Page,
  args: Readonly<Record<string, unknown>>,
  spec: MarkdownScreenshotSpec,
  context: ScreenshotRunnerContext,
) => Promise<void>;

/** Configuration options for {@link executeScreenshotSpec}. */
export interface ExecuteScreenshotSpecOptions {
  /** Base URL of the running application under test (e.g. `http://127.0.0.1:4173`). */
  readonly baseUrl: string;
  /** Optional map of named `setup:` hooks referenced by specs. */
  readonly setups?: Readonly<Record<string, ScreenshotSetupHandler>>;
  /** Optional map of named `custom:` step handlers referenced by `steps:`. */
  readonly customSteps?: Readonly<Record<string, CustomStepHandler>>;
  /** Optional callback to wait for animations, layout, or reactive updates to settle. */
  readonly waitForUiSettled?: (page: Page) => Promise<void>;
  /** Optional callback to apply `spec.theme` (`'light' | 'dark'`) to the page. */
  readonly setColorScheme?: (page: Page, theme: ScreenshotTheme) => Promise<void>;
  /** Optional root directory used to resolve relative `spec.pwaCopy` paths. */
  readonly pwaCopyBaseDir?: string;
  /** Explicit absolute path override for the clean unannotated PWA copy screenshot. */
  readonly cleanPwaCopyAbsPath?: string;
  /** When true, skips the Shadow-DOM horizontal overflow check. Defaults to false. */
  readonly skipOverflowCheck?: boolean;
  /** Optional configuration forwarded to {@link assertNoHorizontalOverflow}. */
  readonly overflowOptions?: HorizontalOverflowOptions;
  /** Default crop padding in CSS pixels when `spec.padding` is omitted; defaults to `12`. */
  readonly defaultPadding?: number;
}

/**
 * Waits for `document.fonts.ready`, two recursive Shadow-DOM Lit `updateComplete` passes,
 * and two `requestAnimationFrame` ticks so custom elements and layout have settled.
 */
export async function waitForLitUiSettled(page: Page): Promise<void> {
  await page.evaluate(async () => {
    if (document.fonts && 'ready' in document.fonts) {
      await document.fonts.ready;
    }

    const flushLitUpdates = async (): Promise<void> => {
      const pending: Promise<unknown>[] = [];
      const visit = (root: Document | ShadowRoot): void => {
        const elements = root.querySelectorAll('*');
        for (const el of elements) {
          const maybeLit = el as Element & { updateComplete?: Promise<unknown> };
          if (maybeLit.updateComplete && typeof maybeLit.updateComplete.then === 'function') {
            pending.push(maybeLit.updateComplete);
          }
          if (el.shadowRoot) {
            visit(el.shadowRoot);
          }
        }
      };
      visit(document);
      if (pending.length > 0) {
        await Promise.all(pending);
      }
    };

    await flushLitUpdates();
    await flushLitUpdates();

    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
}

async function defaultWaitForUiSettled(page: Page): Promise<void> {
  await waitForLitUiSettled(page);
}

/**
 * Executes a single declarative {@link ScreenshotStepSpec} against `page` and waits for UI settle.
 */
export async function runScreenshotStep(
  page: Page,
  step: ScreenshotStepSpec,
  spec: MarkdownScreenshotSpec,
  context: ScreenshotRunnerContext,
  customSteps?: Readonly<Record<string, CustomStepHandler>>,
): Promise<void> {
  switch (step.kind) {
    case 'click': {
      const loc = page.getByTestId(step.testid);
      await (step.nth !== undefined ? loc.nth(step.nth) : loc).click();
      break;
    }
    case 'fill': {
      const loc = page.getByTestId(step.testid);
      await (step.nth !== undefined ? loc.nth(step.nth) : loc).fill(step.value);
      break;
    }
    case 'select': {
      const loc = page.getByTestId(step.testid);
      await (step.nth !== undefined ? loc.nth(step.nth) : loc).selectOption(step.value);
      break;
    }
    case 'press': {
      await page.keyboard.press(step.key);
      break;
    }
    case 'custom': {
      const handler = customSteps?.[step.name];
      if (!handler) {
        throw new Error(`Screenshot "${spec.id}" references unknown custom step "${step.name}"`);
      }
      await handler(page, step.args ?? {}, spec, context);
      break;
    }
  }
  await context.waitForUiSettled();
}

/**
 * Executes a declarative `MarkdownScreenshotSpec` end-to-end: navigates to `spec.url`
 * (when set), applies `spec.theme`, invokes any `spec.setup` hook, replays `spec.steps`,
 * asserts zero horizontal overflow, and captures the Retina PNG (plus optional `pwaCopy`).
 */
export async function executeScreenshotSpec(
  page: Page,
  spec: MarkdownScreenshotSpec,
  options: ExecuteScreenshotSpecOptions,
): Promise<void> {
  const waitForUiSettled = async (): Promise<void> => {
    if (options.waitForUiSettled) {
      await options.waitForUiSettled(page);
    } else {
      await defaultWaitForUiSettled(page);
    }
  };

  const context: ScreenshotRunnerContext = {
    baseUrl: options.baseUrl,
    waitForUiSettled,
  };

  if (spec.url) {
    const targetUrl = new URL(spec.url, options.baseUrl).toString();
    await page.goto(targetUrl);
    await waitForUiSettled();
  }

  if (spec.theme) {
    if (options.setColorScheme) {
      await options.setColorScheme(page, spec.theme);
    } else {
      await page.emulateMedia({ colorScheme: spec.theme });
    }
    await waitForUiSettled();
  }

  if (spec.setup) {
    const setupFn = options.setups?.[spec.setup];
    if (!setupFn) {
      throw new Error(`Screenshot "${spec.id}" references unknown setup "${spec.setup}"`);
    }
    await setupFn(page, spec, context);
    await waitForUiSettled();
  }

  for (const step of spec.steps) {
    await runScreenshotStep(page, step, spec, context, options.customSteps);
  }

  if (!options.skipOverflowCheck) {
    await assertNoHorizontalOverflow(page, spec.id, options.overflowOptions);
  }

  const cleanPwaCopyAbsPath =
    options.cleanPwaCopyAbsPath ??
    (spec.pwaCopy && options.pwaCopyBaseDir
      ? path.resolve(options.pwaCopyBaseDir, spec.pwaCopy)
      : undefined);

  await captureDocScreenshot(page, spec, {
    waitForUiSettled,
    cleanPwaCopyAbsPath,
    colorScheme: spec.theme,
    defaultPadding: options.defaultPadding ?? 12,
  });
}
