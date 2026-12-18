// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Downscales selected Retina (e.g. 2880×1800) documentation screenshots into crisp
 * 1x PNGs (default 1440×900) for Web App Manifest Richer Install UI carousels.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { Browser } from '@playwright/test';

/** Mapping from a Retina source screenshot to its downscaled PWA manifest filename. */
export interface ManifestScreenshotSource {
  readonly sourceRelPath: string;
  readonly destFileName: string;
  readonly width?: number;
  readonly height?: number;
}

/** Destination directory and list of screenshots to synchronize for a single PWA app. */
export interface ManifestScreenshotGroup {
  readonly outRelDir: string;
  readonly entries: readonly ManifestScreenshotSource[];
}

const DEFAULT_TARGET_WIDTH = 1440;
const DEFAULT_TARGET_HEIGHT = 900;

/**
 * Downscales a group of Retina documentation PNGs into `outRelDir` using high-quality
 * browser canvas resampling, replacing any existing `.png` files in that directory.
 */
export async function writeDownscaledManifestScreenshots(
  browser: Browser,
  repoRoot: string,
  outRelDir: string,
  entries: readonly ManifestScreenshotSource[],
): Promise<void> {
  const outDir = path.join(repoRoot, outRelDir);
  fs.mkdirSync(outDir, { recursive: true });
  for (const existing of fs.readdirSync(outDir)) {
    if (existing.endsWith('.png')) {
      fs.unlinkSync(path.join(outDir, existing));
    }
  }

  const context = await browser.newContext({
    viewport: { width: DEFAULT_TARGET_WIDTH, height: DEFAULT_TARGET_HEIGHT },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  try {
    for (const entry of entries) {
      const srcPath = path.join(repoRoot, entry.sourceRelPath);
      const b64 = fs.readFileSync(srcPath).toString('base64');
      const targetW = entry.width ?? DEFAULT_TARGET_WIDTH;
      const targetH = entry.height ?? DEFAULT_TARGET_HEIGHT;
      const outB64 = await page.evaluate(
        async ({ dataUrl, w, h }) => {
          const img = new Image();
          img.decoding = 'sync';
          await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject(new Error('Failed to decode source PNG'));
            img.src = dataUrl;
          });
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d')!;
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, w, h);
          return canvas.toDataURL('image/png').split(',')[1];
        },
        {
          dataUrl: 'data:image/png;base64,' + b64,
          w: targetW,
          h: targetH,
        },
      );
      fs.writeFileSync(path.join(outDir, entry.destFileName), Buffer.from(outB64, 'base64'));
    }
  } finally {
    await context.close();
  }
}

/**
 * Synchronizes one or more PWA manifest screenshot groups from Retina documentation captures.
 */
export async function syncPwaManifestScreenshots(
  browser: Browser,
  repoRoot: string,
  groups: readonly ManifestScreenshotGroup[],
): Promise<void> {
  for (const group of groups) {
    await writeDownscaledManifestScreenshots(browser, repoRoot, group.outRelDir, group.entries);
  }
}
