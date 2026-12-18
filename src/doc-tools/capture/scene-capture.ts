// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared Playwright Retina browser context factories and imperative Markdown scene-spec
 * dispatcher for multi-scene stateful DSP/WebGL documentation sessions.
 */

import path from 'node:path';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import { captureDocScreenshot } from '../overlay/annotation-overlay.js';
import type { MarkdownScreenshotSpec } from '../spec/types.js';

/** Active Playwright browser context and page configured for 2x Retina captures. */
export interface RetinaSession {
  readonly context: BrowserContext;
  readonly page: Page;
}

/** Options configuring {@link createSceneCapturer}. */
export interface SceneCapturerOptions {
  /** Optional callback invoked before measuring bounding boxes and after scrolling elements. */
  readonly waitForUiSettled?: (page: Page) => Promise<void>;
  /** Optional root directory used to resolve relative `spec.pwaCopy` paths. */
  readonly pwaCopyBaseDir?: string;
}

/** Imperative scene-capture dispatcher returned by {@link createSceneCapturer}. */
export interface SceneCapturer {
  /** Captures the screenshot matching `sceneId` against `page` and records it as captured. */
  capture(sceneId: string, page: Page): Promise<void>;
  /** Throws if any registered `scene:` spec was not captured during the session. */
  assertAllCaptured(): void;
}

/**
 * Creates a 2x Retina desktop Playwright browser context and page with downloads enabled.
 */
export async function createRetinaPage(
  browser: Browser,
  width: number = 1440,
  height: number = 900,
): Promise<RetinaSession> {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    acceptDownloads: true,
  });
  context.setDefaultTimeout(5000);
  const page = await context.newPage();
  return { context, page };
}

/**
 * Creates a 2x Retina touch/mobile Playwright browser context and page with a stubbed
 * `navigator.wakeLock` API so live-show/handheld views initialize cleanly in headless Chromium.
 */
export async function createTouchRetinaPage(
  browser: Browser,
  width: number,
  height: number,
): Promise<RetinaSession> {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: width < 680,
    acceptDownloads: true,
  });
  context.setDefaultTimeout(5000);
  const page = await context.newPage();
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => ({
          released: false,
          release: async () => {},
          addEventListener: () => {},
          removeEventListener: () => {},
        }),
      },
    });
  });
  return { context, page };
}

/**
 * Indexes all imperative `scene:` entries from `specs` and returns a {@link SceneCapturer}
 * that validates viewport dimensions, renders annotations, and verifies complete coverage.
 */
export function createSceneCapturer(
  specs: readonly MarkdownScreenshotSpec[],
  options?: SceneCapturerOptions,
): SceneCapturer {
  const byScene = new Map<string, MarkdownScreenshotSpec>();
  for (const spec of specs) {
    if (!spec.scene) continue;
    if (byScene.has(spec.scene)) {
      throw new Error(`Duplicate scene id "${spec.scene}" in Markdown screenshot specs`);
    }
    byScene.set(spec.scene, spec);
  }
  const captured = new Set<string>();

  return {
    async capture(sceneId: string, page: Page): Promise<void> {
      const spec = byScene.get(sceneId);
      if (!spec) {
        throw new Error(
          `Scene "${sceneId}" has no matching <!-- screenshot --> YAML block in any Markdown file`,
        );
      }
      const vp = page.viewportSize();
      if (vp && (vp.width !== spec.viewport.width || vp.height !== spec.viewport.height)) {
        throw new Error(
          `Scene "${sceneId}" expected viewport ${spec.viewport.width}x${spec.viewport.height}, got ${vp.width}x${vp.height}`,
        );
      }
      const cleanPwaCopyAbsPath =
        spec.pwaCopy && options?.pwaCopyBaseDir
          ? path.resolve(options.pwaCopyBaseDir, spec.pwaCopy)
          : undefined;
      await captureDocScreenshot(page, spec, {
        waitForUiSettled: options?.waitForUiSettled
          ? () => options.waitForUiSettled!(page)
          : undefined,
        cleanPwaCopyAbsPath,
      });
      captured.add(sceneId);
    },

    assertAllCaptured(): void {
      const missing: string[] = [];
      for (const sceneId of byScene.keys()) {
        if (!captured.has(sceneId)) {
          missing.push(sceneId);
        }
      }
      if (missing.length > 0) {
        throw new Error(
          `Uncaptured Markdown screenshot scenes (${missing.length}): ${missing.join(', ')}`,
        );
      }
    },
  };
}
