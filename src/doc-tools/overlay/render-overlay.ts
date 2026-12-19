// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Theme-aware Top-Layer (`popover="manual"`) SVG highlight box, numbered callout pill,
 * and leader-line DOM renderer for `stagebus/doc-tools` screenshots.
 */

import type { Page } from '@playwright/test';
import type { ScreenshotTheme } from '../spec/types.js';
import { OVERLAY_ID, type RectBox, type ResolvedAnnotationPayload } from './layout.js';

interface OverlayToneStyle {
  readonly stroke: string;
  readonly pillBorder: string;
  readonly glow: string;
  readonly badgeBg: string;
  readonly badgeBorder: string;
}

function buildOverlayPalette(scheme: ScreenshotTheme): Record<string, OverlayToneStyle> {
  if (scheme === 'dark') {
    return {
      accent: {
        stroke: '#38bdf8',
        pillBorder: '#38bdf8',
        glow: 'rgba(56, 189, 248, 0.11)',
        badgeBg: '#0284c7',
        badgeBorder: '#bae6fd',
      },
      ok: {
        stroke: '#34d399',
        pillBorder: '#34d399',
        glow: 'rgba(52, 211, 153, 0.12)',
        badgeBg: '#059669',
        badgeBorder: '#a7f3d0',
      },
      warn: {
        stroke: '#fbbf24',
        pillBorder: '#fbbf24',
        glow: 'rgba(251, 191, 36, 0.13)',
        badgeBg: '#d97706',
        badgeBorder: '#fef3c7',
      },
      danger: {
        stroke: '#fb7185',
        pillBorder: '#fb7185',
        glow: 'rgba(251, 113, 133, 0.13)',
        badgeBg: '#e11d48',
        badgeBorder: '#ffe4e6',
      },
    };
  }
  return {
    accent: {
      stroke: '#0284c7',
      pillBorder: '#38bdf8',
      glow: 'rgba(2, 132, 199, 0.08)',
      badgeBg: '#0284c7',
      badgeBorder: '#bae6fd',
    },
    ok: {
      stroke: '#059669',
      pillBorder: '#34d399',
      glow: 'rgba(5, 150, 105, 0.08)',
      badgeBg: '#059669',
      badgeBorder: '#a7f3d0',
    },
    warn: {
      stroke: '#d97706',
      pillBorder: '#fbbf24',
      glow: 'rgba(217, 119, 6, 0.09)',
      badgeBg: '#d97706',
      badgeBorder: '#fef3c7',
    },
    danger: {
      stroke: '#e11d48',
      pillBorder: '#fb7185',
      glow: 'rgba(225, 29, 72, 0.09)',
      badgeBg: '#e11d48',
      badgeBorder: '#ffe4e6',
    },
  };
}

async function mountOverlayContainer(
  page: Page,
  viewport: { readonly width: number; readonly height: number },
): Promise<void> {
  await page.evaluate(
    ({ overlayId, vp }) => {
      document.getElementById(overlayId)?.remove();

      const host = document.createElement('div');
      host.id = overlayId;
      host.setAttribute('popover', 'manual');
      Object.assign(host.style, {
        position: 'fixed',
        inset: '0',
        width: `${vp.width}px`,
        height: `${vp.height}px`,
        margin: '0',
        padding: '0',
        border: 'none',
        background: 'transparent',
        overflow: 'visible',
        pointerEvents: 'none',
        zIndex: '2147483647',
        fontFamily:
          'ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      });

      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('width', String(vp.width));
      svg.setAttribute('height', String(vp.height));
      svg.setAttribute('viewBox', `0 0 ${vp.width} ${vp.height}`);
      Object.assign(svg.style, {
        position: 'absolute',
        inset: '0',
        overflow: 'visible',
      });
      host.appendChild(svg);

      document.body.appendChild(host);
      if (typeof host.showPopover === 'function') {
        host.showPopover();
      }
    },
    { overlayId: OVERLAY_ID, vp: viewport },
  );
}

async function mountHighlightBoxes(
  page: Page,
  items: readonly ResolvedAnnotationPayload[],
  palette: Record<string, OverlayToneStyle>,
  haloStroke: string,
): Promise<void> {
  await page.evaluate(
    ({ overlayId, list, pal, halo }) => {
      const svg = document.getElementById(overlayId)?.querySelector('svg');
      if (!svg) return;
      const svgNs = 'http://www.w3.org/2000/svg';
      for (const item of list) {
        const theme = pal[item.tone] ?? pal.accent!;
        const { x, y, width, height } = item.box;

        const haloRect = document.createElementNS(svgNs, 'rect');
        haloRect.setAttribute('x', x.toFixed(1));
        haloRect.setAttribute('y', y.toFixed(1));
        haloRect.setAttribute('width', width.toFixed(1));
        haloRect.setAttribute('height', height.toFixed(1));
        haloRect.setAttribute('rx', '6');
        haloRect.setAttribute('fill', 'none');
        haloRect.setAttribute('stroke', halo);
        haloRect.setAttribute('stroke-width', '4.2');
        svg.appendChild(haloRect);

        const rect = document.createElementNS(svgNs, 'rect');
        rect.setAttribute('x', x.toFixed(1));
        rect.setAttribute('y', y.toFixed(1));
        rect.setAttribute('width', width.toFixed(1));
        rect.setAttribute('height', height.toFixed(1));
        rect.setAttribute('rx', '6');
        rect.setAttribute('fill', theme.glow);
        rect.setAttribute('stroke', theme.stroke);
        rect.setAttribute('stroke-width', '2.1');
        svg.appendChild(rect);
      }
    },
    { overlayId: OVERLAY_ID, list: items, pal: palette, halo: haloStroke },
  );
}

async function mountCalloutPillsAndLeaders(
  page: Page,
  items: readonly ResolvedAnnotationPayload[],
  crop: RectBox,
  palette: Record<string, OverlayToneStyle>,
  haloStroke: string,
  pillShadow: string,
): Promise<void> {
  await page.evaluate(
    ({ overlayId, list, bounds, pal, halo, shadow }) => {
      const host = document.getElementById(overlayId);
      const svg = host?.querySelector('svg');
      if (!host || !svg) return;

      const svgNs = 'http://www.w3.org/2000/svg';
      const placedPills: { rect: DOMRect }[] = [];

      for (const item of list) {
        if (item.badge === undefined && !item.label) continue;
        const theme = pal[item.tone] ?? pal.accent!;
        const { x, y, width, height } = item.box;

        const pill = document.createElement('div');
        Object.assign(pill.style, {
          position: 'absolute',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: item.label
            ? item.badge !== undefined
              ? '3px 10px 3px 4px'
              : '3px 10px'
            : '2px',
          borderRadius: '999px',
          background: 'rgba(15, 23, 42, 0.95)',
          border: `1.5px solid ${theme.pillBorder}`,
          boxShadow: shadow,
          color: '#f8fafc',
          fontSize: '11.5px',
          fontWeight: '650',
          lineHeight: '1.2',
          letterSpacing: '0.01em',
          whiteSpace: 'nowrap',
        });

        if (item.badge !== undefined) {
          const badgeEl = document.createElement('span');
          badgeEl.textContent = item.badge;
          Object.assign(badgeEl.style, {
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            minWidth: '18px',
            height: '18px',
            padding: '0 4px',
            borderRadius: '999px',
            background: theme.badgeBg,
            border: `1px solid ${theme.badgeBorder}`,
            color: '#ffffff',
            fontSize: '11px',
            fontWeight: '800',
          });
          pill.appendChild(badgeEl);
        }

        if (item.label) {
          const textEl = document.createElement('span');
          textEl.textContent = item.label;
          pill.appendChild(textEl);
        }

        host.appendChild(pill);
        const m = pill.getBoundingClientRect();
        const gap = 11;
        let px = x + width / 2 - m.width / 2;
        let py = y + height + gap;
        if (item.placement === 'top') {
          py = y - m.height - gap;
        } else if (item.placement === 'left') {
          px = x - m.width - gap;
          py = y + height / 2 - m.height / 2;
        } else if (item.placement === 'right') {
          px = x + width + gap;
          py = y + height / 2 - m.height / 2;
        }
        px += item.offset[0];
        py += item.offset[1];

        const padEdge = 6;
        px = Math.max(
          bounds.x + padEdge,
          Math.min(bounds.x + bounds.width - m.width - padEdge, px),
        );
        py = Math.max(
          bounds.y + padEdge,
          Math.min(bounds.y + bounds.height - m.height - padEdge, py),
        );

        for (const prev of placedPills) {
          const overlapX = px < prev.rect.right + 6 && px + m.width > prev.rect.left - 6;
          const overlapY = py < prev.rect.bottom + 4 && py + m.height > prev.rect.top - 4;
          if (overlapX && overlapY) {
            const candidateDown = prev.rect.bottom + 6;
            py =
              candidateDown + m.height <= bounds.y + bounds.height - padEdge
                ? candidateDown
                : Math.max(bounds.y + padEdge, prev.rect.top - m.height - 6);
          }
        }

        pill.style.left = `${px.toFixed(1)}px`;
        pill.style.top = `${py.toFixed(1)}px`;
        const finalRect = pill.getBoundingClientRect();
        placedPills.push({ rect: finalRect });

        const pillCx = finalRect.left + finalRect.width / 2;
        const pillCy = finalRect.top + finalRect.height / 2;
        const anchorX = Math.max(x, Math.min(x + width, pillCx));
        const anchorY = Math.max(y, Math.min(y + height, pillCy));
        if (Math.hypot(pillCx - anchorX, pillCy - anchorY) > 6) {
          const leaderHalo = document.createElementNS(svgNs, 'line');
          leaderHalo.setAttribute('x1', anchorX.toFixed(1));
          leaderHalo.setAttribute('y1', anchorY.toFixed(1));
          leaderHalo.setAttribute('x2', pillCx.toFixed(1));
          leaderHalo.setAttribute('y2', pillCy.toFixed(1));
          leaderHalo.setAttribute('stroke', halo);
          leaderHalo.setAttribute('stroke-width', '4');
          svg.appendChild(leaderHalo);

          const leader = document.createElementNS(svgNs, 'line');
          leader.setAttribute('x1', anchorX.toFixed(1));
          leader.setAttribute('y1', anchorY.toFixed(1));
          leader.setAttribute('x2', pillCx.toFixed(1));
          leader.setAttribute('y2', pillCy.toFixed(1));
          leader.setAttribute('stroke', theme.stroke);
          leader.setAttribute('stroke-width', '1.9');
          svg.appendChild(leader);
        }
      }
    },
    {
      overlayId: OVERLAY_ID,
      list: items,
      bounds: crop,
      pal: palette,
      halo: haloStroke,
      shadow: pillShadow,
    },
  );
}

/**
 * Mounts the Top-Layer (`popover="manual"`) annotation overlay onto `page` and waits
 * two animation frames for SVG and pill layout to paint.
 */
export async function mountTopLayerAnnotations(
  page: Page,
  annotations: readonly ResolvedAnnotationPayload[],
  bounds: RectBox,
  viewport: { readonly width: number; readonly height: number },
  colorScheme: ScreenshotTheme,
): Promise<void> {
  const haloStroke = colorScheme === 'dark' ? 'rgba(2, 6, 23, 0.9)' : 'rgba(255, 255, 255, 0.94)';
  const palette = buildOverlayPalette(colorScheme);
  const pillShadow =
    colorScheme === 'dark'
      ? '0 6px 18px rgba(0, 0, 0, 0.72)'
      : '0 6px 18px rgba(15, 23, 42, 0.28), 0 0 0 2px rgba(255, 255, 255, 0.85)';

  await mountOverlayContainer(page, viewport);
  await mountHighlightBoxes(page, annotations, palette, haloStroke);
  await mountCalloutPillsAndLeaders(page, annotations, bounds, palette, haloStroke, pillShadow);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

/** Removes the Top-Layer annotation overlay element from `page`, ignoring detached-page errors. */
export async function removeTopLayerAnnotations(page: Page): Promise<void> {
  await page
    .evaluate((overlayId) => {
      document.getElementById(overlayId)?.remove();
    }, OVERLAY_ID)
    .catch(() => {});
}
