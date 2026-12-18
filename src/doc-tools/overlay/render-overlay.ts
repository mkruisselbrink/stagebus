// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Theme-aware Top-Layer (`popover="manual"`) SVG highlight box, numbered callout pill,
 * and leader-line DOM renderer for `stagebus/doc-tools` screenshots.
 */

import type { Page } from '@playwright/test';
import type { ScreenshotTheme } from '../spec/types.js';
import { OVERLAY_ID, type RectBox, type ResolvedAnnotationPayload } from './layout.js';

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
  await page.evaluate(
    async ({ overlayId, items, crop, vp, scheme }) => {
      document.getElementById(overlayId)?.remove();

      const haloStroke = scheme === 'dark' ? 'rgba(2, 6, 23, 0.9)' : 'rgba(255, 255, 255, 0.94)';
      const palette: Record<
        string,
        { stroke: string; pillBorder: string; glow: string; badgeBg: string; badgeBorder: string }
      > =
        scheme === 'dark'
          ? {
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
            }
          : {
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

      const svgNs = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNs, 'svg');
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

      const placedPills: { rect: DOMRect }[] = [];

      for (const item of items) {
        const theme = palette[item.tone] ?? palette.accent;
        const { x, y, width, height } = item.box;

        const halo = document.createElementNS(svgNs, 'rect');
        halo.setAttribute('x', x.toFixed(1));
        halo.setAttribute('y', y.toFixed(1));
        halo.setAttribute('width', width.toFixed(1));
        halo.setAttribute('height', height.toFixed(1));
        halo.setAttribute('rx', '6');
        halo.setAttribute('fill', 'none');
        halo.setAttribute('stroke', haloStroke);
        halo.setAttribute('stroke-width', '4.2');
        svg.appendChild(halo);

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

        if (item.badge === undefined && !item.label) {
          continue;
        }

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
          boxShadow:
            scheme === 'dark'
              ? '0 6px 18px rgba(0, 0, 0, 0.72)'
              : '0 6px 18px rgba(15, 23, 42, 0.28), 0 0 0 2px rgba(255, 255, 255, 0.85)',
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
        px = Math.max(crop.x + padEdge, Math.min(crop.x + crop.width - m.width - padEdge, px));
        py = Math.max(crop.y + padEdge, Math.min(crop.y + crop.height - m.height - padEdge, py));

        for (const prev of placedPills) {
          const overlapX = px < prev.rect.right + 6 && px + m.width > prev.rect.left - 6;
          const overlapY = py < prev.rect.bottom + 4 && py + m.height > prev.rect.top - 4;
          if (overlapX && overlapY) {
            const candidateDown = prev.rect.bottom + 6;
            if (candidateDown + m.height <= crop.y + crop.height - padEdge) {
              py = candidateDown;
            } else {
              py = Math.max(crop.y + padEdge, prev.rect.top - m.height - 6);
            }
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
        const dist = Math.hypot(pillCx - anchorX, pillCy - anchorY);

        if (dist > 6) {
          const leaderHalo = document.createElementNS(svgNs, 'line');
          leaderHalo.setAttribute('x1', anchorX.toFixed(1));
          leaderHalo.setAttribute('y1', anchorY.toFixed(1));
          leaderHalo.setAttribute('x2', pillCx.toFixed(1));
          leaderHalo.setAttribute('y2', pillCy.toFixed(1));
          leaderHalo.setAttribute('stroke', haloStroke);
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

      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
    },
    {
      overlayId: OVERLAY_ID,
      items: annotations,
      crop: bounds,
      vp: viewport,
      scheme: colorScheme,
    },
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
