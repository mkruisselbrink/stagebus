// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Multi-region `[data-doc-region]` bounding-box cropper, theme-aware Top-Layer
 * (`popover="manual"`) SVG + numbered callout renderer, and Shadow-DOM horizontal
 * overflow verifier for Retina documentation screenshots.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import type { MarkdownScreenshotSpec, ScreenshotTheme } from '../spec/types.js';
import { resolveAnnotations, resolveRegionsClip, type RectBox } from './layout.js';
import { mountTopLayerAnnotations, removeTopLayerAnnotations } from './render-overlay.js';

/** Options controlling how {@link captureDocScreenshot} settles, crops, and renders overlays. */
export interface CaptureDocScreenshotOptions {
  /** Optional callback invoked before measuring bounding boxes and after scrolling targets into view. */
  readonly waitForUiSettled?: () => Promise<void>;
  /** Optional absolute path where an unannotated copy of the screenshot is saved (e.g. for PWA manifests). */
  readonly cleanPwaCopyAbsPath?: string;
  /** Color scheme for the annotation overlay; defaults to `spec.theme ?? 'dark'`. */
  readonly colorScheme?: ScreenshotTheme;
  /** Default crop padding in CSS pixels when `spec.padding` is omitted; defaults to `0`. */
  readonly defaultPadding?: number;
}

/** Options controlling {@link assertNoHorizontalOverflow}. */
export interface HorizontalOverflowOptions {
  /** Allowed pixel tolerance before flagging overflow; defaults to `2`. */
  readonly tolerancePx?: number;
  /** Optional extra CSS selectors (in addition to `dialog[open]` and `.toolbar`) to inspect across Shadow DOMs. */
  readonly extraSelectors?: readonly string[];
}

/**
 * Traverses the document and all open Shadow DOM trees to verify that open dialogs,
 * toolbars, and any configured extra selectors have zero unintended horizontal overflow.
 */
export async function assertNoHorizontalOverflow(
  page: Page,
  specId: string,
  options?: HorizontalOverflowOptions,
): Promise<void> {
  const tolerance = options?.tolerancePx ?? 2;
  const extraSelectors = options?.extraSelectors ?? [];

  const overflows = await page.evaluate(
    ({ tol, extras }) => {
      const found: string[] = [];
      const scan = (root: ParentNode): void => {
        for (const el of Array.from(root.querySelectorAll('*'))) {
          if (el.tagName === 'DIALOG' && el.hasAttribute('open')) {
            const dlg = el as HTMLElement;
            if (dlg.clientWidth > 0 && dlg.scrollWidth > dlg.clientWidth + tol) {
              found.push(
                `dialog[${dlg.getAttribute('data-testid') ?? ''}]: scrollWidth=${dlg.scrollWidth} > clientWidth=${dlg.clientWidth}`,
              );
            }
          }
          if (el.classList.contains('toolbar')) {
            const tb = el as HTMLElement;
            if (tb.clientWidth > 0 && tb.scrollWidth > tb.clientWidth + tol) {
              found.push(`toolbar: scrollWidth=${tb.scrollWidth} > clientWidth=${tb.clientWidth}`);
            }
          }
          for (const selector of extras) {
            if (el.matches(selector)) {
              const node = el as HTMLElement;
              if (node.clientWidth > 0 && node.scrollWidth > node.clientWidth + tol) {
                found.push(
                  `${selector}: scrollWidth=${node.scrollWidth} > clientWidth=${node.clientWidth}`,
                );
              }
            }
          }
          if (el.shadowRoot) scan(el.shadowRoot);
        }
      };
      scan(document);
      return found;
    },
    { tol: tolerance, extras: extraSelectors },
  );

  if (overflows.length > 0) {
    throw new Error(
      `Horizontal overflow detected in screenshot "${specId}": ${overflows.join('; ')}`,
    );
  }
}

/**
 * Captures a cropped and optionally annotated Retina documentation screenshot for `spec`,
 * with optional unannotated PWA copy output before mounting Top-Layer callouts.
 */
export async function captureDocScreenshot(
  page: Page,
  spec: MarkdownScreenshotSpec,
  options?: CaptureDocScreenshotOptions,
): Promise<void> {
  fs.mkdirSync(path.dirname(spec.outputAbsPath), { recursive: true });
  if (options?.waitForUiSettled) {
    await options.waitForUiSettled();
  }

  const viewport = page.viewportSize() ?? spec.viewport;
  const clip = await resolveRegionsClip(
    page,
    spec,
    viewport,
    options?.defaultPadding ?? 0,
    options?.waitForUiSettled,
  );
  const bounds: RectBox = clip ?? {
    x: 0,
    y: 0,
    width: viewport.width,
    height: viewport.height,
  };

  if (options?.cleanPwaCopyAbsPath) {
    fs.mkdirSync(path.dirname(options.cleanPwaCopyAbsPath), { recursive: true });
    await page.screenshot({
      path: options.cleanPwaCopyAbsPath,
      ...(clip ? { clip } : {}),
    });
  }

  const hasAnnotations = spec.annotations.length > 0;
  if (hasAnnotations) {
    const resolved = await resolveAnnotations(page, spec, bounds, options?.waitForUiSettled);
    const scheme: ScreenshotTheme = options?.colorScheme ?? spec.theme ?? 'dark';
    await mountTopLayerAnnotations(page, resolved, bounds, viewport, scheme);
  }

  try {
    await page.screenshot({
      path: spec.outputAbsPath,
      ...(clip ? { clip } : {}),
    });
  } finally {
    if (hasAnnotations) {
      await removeTopLayerAnnotations(page);
    }
  }
}
