// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Region bounding-box crop calculation and annotation target layout resolution
 * for `stagebus/doc-tools` Top-Layer documentation screenshot overlays.
 */

import path from 'node:path';
import type { Page } from '@playwright/test';
import type {
  AnnotationPlacement,
  AnnotationTone,
  MarkdownScreenshotSpec,
  ScreenshotPadding,
} from '../spec/types.js';

/** Axis-aligned rectangle in CSS pixel coordinates. */
export interface RectBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Normalized per-side crop padding in CSS pixels. */
export interface ResolvedPadding {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

/** Resolved annotation highlight geometry and styling payload sent to the browser overlay. */
export interface ResolvedAnnotationPayload {
  readonly badge?: string;
  readonly label?: string;
  readonly placement: AnnotationPlacement;
  readonly tone: AnnotationTone;
  readonly offset: readonly [number, number];
  readonly box: RectBox;
}

/** DOM element ID used for the Top-Layer (`popover="manual"`) annotation overlay host. */
export const OVERLAY_ID = '__sbus-doc-annotations';

/** Normalizes uniform or partial per-side {@link ScreenshotPadding} into four explicit sides. */
export function normalizePadding(
  padding: ScreenshotPadding | undefined,
  defaultPad: number,
): ResolvedPadding {
  if (padding === undefined) {
    return { top: defaultPad, right: defaultPad, bottom: defaultPad, left: defaultPad };
  }
  if (typeof padding === 'number') {
    return { top: padding, right: padding, bottom: padding, left: padding };
  }
  return {
    top: padding.top ?? defaultPad,
    right: padding.right ?? defaultPad,
    bottom: padding.bottom ?? defaultPad,
    left: padding.left ?? defaultPad,
  };
}

/**
 * Computes the union bounding box across all `[data-doc-region]` elements listed in `spec.regions`,
 * padded and clamped to `viewport`, or `null` when no crop is required.
 */
export async function resolveRegionsClip(
  page: Page,
  spec: MarkdownScreenshotSpec,
  viewport: { readonly width: number; readonly height: number },
  defaultPadding: number,
  waitForUiSettled?: () => Promise<void>,
): Promise<RectBox | null> {
  if (!spec.regions || spec.regions.length === 0) {
    return null;
  }

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const region of spec.regions) {
    const loc = page.locator(`[data-doc-region="${region}"]`).first();
    let box = await loc.boundingBox();
    if (
      !box ||
      box.y < 0 ||
      box.y + box.height > viewport.height + 2 ||
      box.x < 0 ||
      box.x + box.width > viewport.width + 2
    ) {
      await loc.scrollIntoViewIfNeeded().catch(() => {});
      if (waitForUiSettled) await waitForUiSettled();
      box = await loc.boundingBox();
    }
    if (!box || box.width <= 0 || box.height <= 0) {
      throw new Error(
        `Screenshot "${path.basename(spec.outputAbsPath)}" (${spec.id}): [data-doc-region="${region}"] is not visible`,
      );
    }
    minX = Math.min(minX, box.x);
    minY = Math.min(minY, box.y);
    maxX = Math.max(maxX, box.x + box.width);
    maxY = Math.max(maxY, box.y + box.height);
  }

  const pad = normalizePadding(spec.padding, defaultPadding);
  const x0 = Math.max(0, Math.floor(minX - pad.left));
  const y0 = Math.max(0, Math.floor(minY - pad.top));
  const x1 = Math.min(viewport.width, Math.ceil(maxX + pad.right));
  const y1 = Math.min(viewport.height, Math.ceil(maxY + pad.bottom));
  const width = Math.max(1, Math.min(viewport.width - x0, x1 - x0));
  const height = Math.max(1, Math.min(viewport.height - y0, y1 - y0));

  if (x0 === 0 && y0 === 0 && width === viewport.width && height === viewport.height) {
    return null;
  }

  return { x: x0, y: y0, width, height };
}

/**
 * Resolves DOM bounding boxes (and optional normalized `subbox` slices) for each annotation
 * declared in `spec.annotations`, clamped within `bounds`.
 */
export async function resolveAnnotations(
  page: Page,
  spec: MarkdownScreenshotSpec,
  bounds: RectBox,
  waitForUiSettled?: () => Promise<void>,
): Promise<ResolvedAnnotationPayload[]> {
  const out: ResolvedAnnotationPayload[] = [];

  for (const ann of spec.annotations) {
    const baseLocator = ann.testid ? page.getByTestId(ann.testid) : page.locator(ann.target ?? '');
    const loc = baseLocator.nth(ann.nth ?? 0);
    let rawBox = await loc.boundingBox();
    if (!rawBox || rawBox.y < bounds.y || rawBox.y + rawBox.height > bounds.y + bounds.height + 2) {
      await loc.scrollIntoViewIfNeeded().catch(() => {});
      if (waitForUiSettled) await waitForUiSettled();
      rawBox = await loc.boundingBox();
    }
    if (!rawBox || rawBox.width <= 0 || rawBox.height <= 0) {
      const desc = ann.testid ? `testid="${ann.testid}"` : `target="${ann.target ?? ''}"`;
      throw new Error(
        `Screenshot "${path.basename(spec.outputAbsPath)}" (${spec.id}): annotation ${desc} is not visible`,
      );
    }

    let baseBox = rawBox;
    if (ann.subbox) {
      const [nx, ny, nw, nh] = ann.subbox;
      baseBox = {
        x: rawBox.x + rawBox.width * nx,
        y: rawBox.y + rawBox.height * ny,
        width: rawBox.width * nw,
        height: rawBox.height * nh,
      };
    }

    const hp = ann.highlightPadding ?? 3;
    const x0 = Math.max(bounds.x + 2, baseBox.x - hp);
    const y0 = Math.max(bounds.y + 2, baseBox.y - hp);
    const x1 = Math.min(bounds.x + bounds.width - 2, baseBox.x + baseBox.width + hp);
    const y1 = Math.min(bounds.y + bounds.height - 2, baseBox.y + baseBox.height + hp);

    out.push({
      badge: ann.badge !== undefined ? String(ann.badge) : undefined,
      label: ann.label,
      placement: ann.placement ?? 'bottom',
      tone: ann.tone ?? 'accent',
      offset: ann.offset ?? [0, 0],
      box: {
        x: x0,
        y: y0,
        width: Math.max(6, x1 - x0),
        height: Math.max(6, y1 - y0),
      },
    });
  }

  return out;
}
