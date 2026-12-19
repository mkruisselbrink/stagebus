// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { Window } from 'happy-dom';
import { describe, expect, it, vi } from 'vitest';
import type { MarkdownScreenshotSpec } from '../spec/types.js';
import { assertNoHorizontalOverflow, captureDocScreenshot } from './annotation-overlay.js';
import {
  OVERLAY_ID,
  normalizePadding,
  resolveAnnotations,
  resolveRegionsClip,
  type RectBox,
} from './layout.js';
import { mountTopLayerAnnotations, removeTopLayerAnnotations } from './render-overlay.js';

interface MockLocatorSpec {
  readonly boxes: Array<RectBox | null>;
  readonly onScroll?: () => void;
}

function makeSpec(overrides: Partial<MarkdownScreenshotSpec> = {}): MarkdownScreenshotSpec {
  return {
    id: 'test-shot',
    viewport: { width: 1280, height: 800, touch: false },
    steps: [],
    annotations: [],
    imageRelPath: './images/test-shot.png',
    outputAbsPath: '/tmp/nonexistent/test-shot.png',
    sourceMarkdownPath: '/tmp/nonexistent/guide.md',
    ...overrides,
  };
}

function createMockLocator(spec: MockLocatorSpec) {
  let idx = 0;
  const loc = {
    first: () => loc,
    nth: (_n: number) => loc,
    boundingBox: vi.fn(async () => {
      const box = spec.boxes[Math.min(idx, spec.boxes.length - 1)] ?? null;
      idx += 1;
      return box;
    }),
    scrollIntoViewIfNeeded: vi.fn(async () => {
      spec.onScroll?.();
    }),
  };
  return loc;
}

function withHappyDomGlobals<T>(
  fn: (win: Window) => Promise<T>,
  pillSize: { readonly width: number; readonly height: number } = { width: 88, height: 24 },
): Promise<T> {
  const win = new Window({ url: 'http://localhost/' });
  const prevDoc = globalThis.document;
  const prevRaf = globalThis.requestAnimationFrame;

  // Provide layout metrics for dynamically mounted pills so collision & leader-line math run deterministically.
  const proto = win.HTMLElement.prototype as unknown as {
    getBoundingClientRect: () => DOMRect;
  };
  proto.getBoundingClientRect = function (this: HTMLElement): DOMRect {
    const left = Number.parseFloat(this.style.left || '0') || 0;
    const top = Number.parseFloat(this.style.top || '0') || 0;
    return {
      x: left,
      y: top,
      left,
      top,
      width: pillSize.width,
      height: pillSize.height,
      right: left + pillSize.width,
      bottom: top + pillSize.height,
      toJSON: () => ({}),
    } as DOMRect;
  };

  Object.assign(globalThis, {
    document: win.document,
    requestAnimationFrame: (cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    },
  });

  return fn(win).finally(() => {
    Object.assign(globalThis, {
      document: prevDoc,
      requestAnimationFrame: prevRaf,
    });
    void win.close();
  });
}

describe('annotation-overlay & layout', () => {
  it('normalizePadding handles undefined, numeric, and partial side objects', () => {
    expect(normalizePadding(undefined, 12)).toEqual({ top: 12, right: 12, bottom: 12, left: 12 });
    expect(normalizePadding(8, 12)).toEqual({ top: 8, right: 8, bottom: 8, left: 8 });
    expect(normalizePadding({ top: 4, right: 16 }, 10)).toEqual({
      top: 4,
      right: 16,
      bottom: 10,
      left: 10,
    });
  });

  it('resolveRegionsClip computes padded union bounds, scrolls offscreen regions, and clamps to viewport', async () => {
    const spec = makeSpec({
      regions: ['sidebar', 'main'],
      padding: { top: 10, left: 20, right: 15, bottom: 25 },
    });
    const waitSettled = vi.fn(async () => {});
    const locMap: Record<string, ReturnType<typeof createMockLocator>> = {
      '[data-doc-region="sidebar"]': createMockLocator({
        boxes: [{ x: 10, y: 20, width: 100, height: 200 }],
      }),
      '[data-doc-region="main"]': createMockLocator({
        // Initially below viewport -> triggers scrollIntoViewIfNeeded + waitForUiSettled
        boxes: [
          { x: 120, y: 900, width: 300, height: 200 },
          { x: 120, y: 150, width: 300, height: 200 },
        ],
      }),
    };
    const mockPage = {
      locator: vi.fn((sel: string) => locMap[sel]),
    } as unknown as Page;

    const clip = await resolveRegionsClip(
      mockPage,
      spec,
      { width: 1000, height: 600 },
      0,
      waitSettled,
    );
    expect(waitSettled).toHaveBeenCalledTimes(1);
    expect(clip).toEqual({ x: 0, y: 10, width: 435, height: 365 });

    // Full-viewport union returns null (no crop needed)
    const fullPage = {
      locator: vi.fn(() =>
        createMockLocator({ boxes: [{ x: 0, y: 0, width: 1000, height: 600 }] }),
      ),
    } as unknown as Page;
    expect(
      await resolveRegionsClip(
        fullPage,
        makeSpec({ regions: ['full'] }),
        { width: 1000, height: 600 },
        0,
      ),
    ).toBeNull();

    // Missing or zero-size region throws
    const missingPage = {
      locator: vi.fn(() => createMockLocator({ boxes: [null, null] })),
    } as unknown as Page;
    await expect(
      resolveRegionsClip(
        missingPage,
        makeSpec({ id: 'bad-shot', regions: ['missing'] }),
        { width: 1000, height: 600 },
        0,
      ),
    ).rejects.toThrow(/\[data-doc-region="missing"\] is not visible/);
  });

  it('resolveAnnotations resolves testid/target, subbox slices, edge clamping, and visibility errors', async () => {
    const testidLoc = createMockLocator({
      boxes: [{ x: 100, y: 100, width: 200, height: 100 }],
    });
    const targetLoc = createMockLocator({
      boxes: [{ x: 2, y: 2, width: 2, height: 2 }],
    });
    const mockPage = {
      getByTestId: vi.fn(() => testidLoc),
      locator: vi.fn(() => targetLoc),
    } as unknown as Page;

    const bounds: RectBox = { x: 10, y: 10, width: 500, height: 400 };
    const spec = makeSpec({
      annotations: [
        {
          badge: 1,
          testid: 'chart',
          nth: 2,
          subbox: [0.25, 0.5, 0.5, 0.25],
          label: 'Peak',
          placement: 'top',
          tone: 'warn',
          offset: [6, -4],
          highlightPadding: 5,
        },
        {
          target: '.tiny',
          highlightPadding: 0,
        },
      ],
    });

    const resolved = await resolveAnnotations(mockPage, spec, bounds);
    expect(resolved).toEqual([
      {
        badge: '1',
        label: 'Peak',
        placement: 'top',
        tone: 'warn',
        offset: [6, -4],
        box: { x: 145, y: 145, width: 110, height: 35 },
      },
      {
        badge: undefined,
        label: undefined,
        placement: 'bottom',
        tone: 'accent',
        offset: [0, 0],
        // Clamped inward by 2px from bounds edge and forced to min 6x6
        box: { x: 12, y: 12, width: 6, height: 6 },
      },
    ]);

    const hiddenPage = {
      getByTestId: vi.fn(() => createMockLocator({ boxes: [null, null] })),
    } as unknown as Page;
    await expect(
      resolveAnnotations(hiddenPage, makeSpec({ annotations: [{ testid: 'gone' }] }), bounds),
    ).rejects.toThrow(/annotation testid="gone" is not visible/);
  });

  it('mountTopLayerAnnotations renders SVG boxes, leader lines, avoids pill collisions, and removes overlay', async () => {
    await withHappyDomGlobals(async (win) => {
      const mockPage = {
        evaluate: vi.fn(async (fn: (arg: unknown) => unknown, arg?: unknown) => fn(arg)),
      } as unknown as Page;

      const showPopoverSpy = vi.fn();
      const origCreateElement = win.document.createElement.bind(win.document);
      vi.spyOn(win.document, 'createElement').mockImplementation((tagName: string) => {
        const el = origCreateElement(tagName) as HTMLElement & { showPopover?: () => void };
        if (tagName === 'div') {
          el.showPopover = showPopoverSpy;
        }
        return el;
      });

      const bounds: RectBox = { x: 0, y: 0, width: 600, height: 400 };
      const viewport = { width: 600, height: 400 };
      // Two closely placed boxes whose default 'bottom' pills collide and trigger vertical nudge
      await mountTopLayerAnnotations(
        mockPage,
        [
          {
            badge: '1',
            label: 'First Control',
            placement: 'bottom',
            tone: 'accent',
            offset: [0, 0],
            box: { x: 100, y: 100, width: 80, height: 30 },
          },
          {
            badge: '2',
            label: 'Second Control',
            placement: 'bottom',
            tone: 'ok',
            offset: [0, 0],
            box: { x: 110, y: 105, width: 80, height: 30 },
          },
          {
            // Highlight-only annotation (no badge or label) skips pill creation
            placement: 'right',
            tone: 'danger',
            offset: [0, 0],
            box: { x: 300, y: 50, width: 40, height: 40 },
          },
        ],
        bounds,
        viewport,
        'light',
      );

      const host = win.document.getElementById(OVERLAY_ID);
      expect(host).not.toBeNull();
      expect(host?.getAttribute('popover')).toBe('manual');
      expect(showPopoverSpy).toHaveBeenCalledTimes(1);

      const svg = host?.querySelector('svg');
      expect(svg?.getAttribute('viewBox')).toBe('0 0 600 400');
      // 3 annotations -> 6 rects (halo + colored box each) + leader lines (halo + colored line for each pill)
      expect(svg?.querySelectorAll('rect')).toHaveLength(6);
      expect(svg?.querySelectorAll('line').length).toBeGreaterThanOrEqual(4);

      const pills = Array.from(host?.children ?? []).filter((el) => el.tagName === 'DIV');
      expect(pills).toHaveLength(2);
      const top1 = Number.parseFloat((pills[0] as HTMLElement).style.top);
      const top2 = Number.parseFloat((pills[1] as HTMLElement).style.top);
      // Second pill must be displaced below first pill to avoid collision
      expect(top2).toBeGreaterThan(top1 + 24);

      await removeTopLayerAnnotations(mockPage);
      expect(win.document.getElementById(OVERLAY_ID)).toBeNull();

      // Detached-page evaluation errors are swallowed by removeTopLayerAnnotations
      const failingPage = {
        evaluate: vi.fn(async () => {
          throw new Error('Target page, context or browser has been closed');
        }),
      } as unknown as Page;
      await expect(removeTopLayerAnnotations(failingPage)).resolves.toBeUndefined();
    });
  });

  it('captureDocScreenshot captures clean PWA copy before annotations and always cleans up overlay', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbus-overlay-cap-'));
    try {
      const outputAbsPath = path.join(tmpDir, 'out', 'shot.png');
      const cleanPwaCopyAbsPath = path.join(tmpDir, 'pwa', 'clean.png');
      const callOrder: string[] = [];

      const mockPage = {
        viewportSize: vi.fn(() => ({ width: 800, height: 600 })),
        locator: vi.fn(() =>
          createMockLocator({ boxes: [{ x: 20, y: 30, width: 200, height: 100 }] }),
        ),
        getByTestId: vi.fn(() =>
          createMockLocator({ boxes: [{ x: 40, y: 50, width: 60, height: 24 }] }),
        ),
        evaluate: vi.fn(async (_fn: unknown, arg: unknown) => {
          if (arg === OVERLAY_ID) {
            callOrder.push('removeOverlay');
          } else if (callOrder[callOrder.length - 1] !== 'mountOverlay') {
            callOrder.push('mountOverlay');
          }
        }),
        screenshot: vi.fn(async (opts: { path: string }) => {
          callOrder.push(`screenshot:${path.basename(opts.path)}`);
        }),
      } as unknown as Page;

      const spec = makeSpec({
        regions: ['card'],
        padding: 10,
        theme: 'light',
        outputAbsPath,
        annotations: [{ badge: 1, testid: 'btn' }],
      });

      await captureDocScreenshot(mockPage, spec, {
        cleanPwaCopyAbsPath,
        waitForUiSettled: async () => {
          callOrder.push('settled');
        },
      });

      expect(fs.existsSync(path.dirname(outputAbsPath))).toBe(true);
      expect(fs.existsSync(path.dirname(cleanPwaCopyAbsPath))).toBe(true);
      expect(callOrder).toEqual([
        'settled',
        'screenshot:clean.png',
        'mountOverlay',
        'screenshot:shot.png',
        'removeOverlay',
      ]);

      // Even if final annotated screenshot fails, overlay cleanup still runs in finally
      const failOrder: string[] = [];
      const failingPage = {
        ...mockPage,
        evaluate: vi.fn(async (_fn: unknown, arg: unknown) => {
          if (arg === OVERLAY_ID) {
            failOrder.push('removeOverlay');
          } else if (failOrder[failOrder.length - 1] !== 'mountOverlay') {
            failOrder.push('mountOverlay');
          }
        }),
        screenshot: vi.fn(async () => {
          failOrder.push('screenshot-fail');
          throw new Error('disk full');
        }),
      } as unknown as Page;

      await expect(captureDocScreenshot(failingPage, spec)).rejects.toThrow('disk full');
      expect(failOrder).toEqual(['mountOverlay', 'screenshot-fail', 'removeOverlay']);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('assertNoHorizontalOverflow inspects dialogs, toolbars, and extraSelectors inside Shadow DOMs', async () => {
    await withHappyDomGlobals(async (win) => {
      const dlg = win.document.createElement('dialog');
      dlg.setAttribute('open', '');
      dlg.setAttribute('data-testid', 'settings-dlg');
      Object.defineProperty(dlg, 'clientWidth', { value: 300 });
      Object.defineProperty(dlg, 'scrollWidth', { value: 302 }); // within default tolerance=2
      win.document.body.appendChild(dlg);

      const host = win.document.createElement('div');
      const shadow = host.attachShadow({ mode: 'open' });
      const toolbar = win.document.createElement('div');
      toolbar.className = 'toolbar';
      Object.defineProperty(toolbar, 'clientWidth', { value: 200 });
      Object.defineProperty(toolbar, 'scrollWidth', { value: 201 });
      const panel = win.document.createElement('section');
      panel.className = 'inspector-panel';
      Object.defineProperty(panel, 'clientWidth', { value: 250 });
      Object.defineProperty(panel, 'scrollWidth', { value: 280 });
      shadow.append(toolbar, panel);
      win.document.body.appendChild(host);

      const mockPage = {
        evaluate: vi.fn(async (fn: (arg: unknown) => unknown, arg: unknown) => fn(arg)),
      } as unknown as Page;

      // Without extraSelectors, dialog (diff=2 <= 2) and toolbar (diff=1 <= 2) pass
      await expect(assertNoHorizontalOverflow(mockPage, 'overview')).resolves.toBeUndefined();

      // Including extraSelectors catches Shadow DOM .inspector-panel overflow
      await expect(
        assertNoHorizontalOverflow(mockPage, 'overview', {
          extraSelectors: ['.inspector-panel'],
        }),
      ).rejects.toThrow(
        /Horizontal overflow detected in screenshot "overview": \.inspector-panel: scrollWidth=280 > clientWidth=250/,
      );
    });
  });
});
