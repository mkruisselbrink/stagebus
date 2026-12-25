// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure SVG schematic thumbnail renderer for `InterconnectSpec` cables, snakes,
 * adapters, and multi-tap stringers (`stagebus/audio-ui`), sized cleanly for
 * `sm` (38px), `md` (60px), and `lg` (112px) equipment thumbnails.
 */

import { svg, type SVGTemplateResult } from 'lit';
import { unsafeSVG } from 'lit/directives/unsafe-svg.js';
import type {
  CableEnd,
  CableEndConnector,
  ConnectorTypeRecord,
  InterconnectSpec,
  InterconnectUnitSystem,
} from '../interconnect/types.js';
import { buildConnectorGlyphInnerMarkup } from './connector-icon-glyphs.js';
import { resolveConnectorIconArchetype } from './connector-icons.js';

/** Options for rendering a physical interconnect thumbnail SVG. */
export interface InterconnectThumbnailOptions {
  /** Square width/height in pixels (`38` = sm, `60` = md, `112` = lg; defaults to `60`). */
  readonly size?: number;
  /** Unit system for optional length captions on `md`/`lg` thumbnails. */
  readonly unitSystem?: InterconnectUnitSystem;
  /** Force pure `currentColor` monochrome rendering. */
  readonly monochrome?: boolean;
  /** Optional CSS class on the root `<svg>`. */
  readonly className?: string;
}

function orderedConnectors(end: CableEnd): readonly CableEndConnector[] {
  return [...end.connectors].sort((a, b) => b.count - a.count);
}

function renderPlacedGlyph(
  connectorId: string,
  connById: ReadonlyMap<string, ConnectorTypeRecord>,
  x: number,
  y: number,
  targetSize: number,
  monochrome: boolean,
): string {
  const rec = connById.get(connectorId);
  const resolved = resolveConnectorIconArchetype(connectorId, {
    gender: rec?.gender,
    family: rec?.family,
  });
  const inner = buildConnectorGlyphInnerMarkup(resolved.archetype, {
    gender: resolved.gender,
    monochrome,
  });
  const scale = (targetSize / 24).toFixed(4);
  return `<g transform="translate(${x} ${y}) scale(${scale})">${inner}</g>`;
}

function formatThumbCaption(
  spec: InterconnectSpec,
  unitSystem: InterconnectUnitSystem,
  compact: boolean,
): string {
  const isAdapter = spec.lengthFt === 0 || spec.lengthM === 0;
  if (isAdapter) return 'Adapter';
  const lenVal = unitSystem === 'metric' ? spec.lengthM : spec.lengthFt;
  const unit = unitSystem === 'metric' ? 'm' : 'ft';
  const lenText = lenVal != null ? `${lenVal} ${unit}` : '';
  if (compact) return lenText;
  const parts: string[] = [];
  if (lenText) parts.push(lenText);
  if (spec.coiled) parts.push('coiled');
  if (spec.midTaps && spec.midTaps.length > 0) {
    parts.push(`${spec.midTaps.length} ${spec.midTaps.length === 1 ? 'tap' : 'taps'}`);
  }
  return parts.join(' · ');
}

function buildConnectorLine(
  x1: number,
  x2: number,
  y: number,
  spec: InterconnectSpec,
  strokeWidth: number,
): string {
  const isAdapter = spec.lengthFt === 0 || spec.lengthM === 0;
  if (isAdapter) {
    const mid = (x1 + x2) / 2;
    return `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" opacity="0.55" /><circle cx="${mid}" cy="${y}" r="${strokeWidth}" fill="currentColor" opacity="0.65" />`;
  }
  if (spec.coiled) {
    const span = x2 - x1;
    const step = span / 4;
    const amp = strokeWidth * 2.1;
    return `<path d="M${x1} ${y} Q${x1 + step * 0.5} ${y - amp} ${x1 + step} ${y} T${x1 + step * 2} ${y} T${x1 + step * 3} ${y} T${x2} ${y}" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" opacity="0.6" />`;
  }
  const baseLine = `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" opacity="0.55" />`;
  if (spec.midTaps && spec.midTaps.length > 0) {
    const mid = (x1 + x2) / 2;
    return `${baseLine}<line x1="${mid}" y1="${y}" x2="${mid}" y2="${y + strokeWidth * 3}" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" opacity="0.55" /><circle cx="${mid}" cy="${y + strokeWidth * 3.4}" r="${strokeWidth * 0.9}" fill="currentColor" opacity="0.65" />`;
  }
  return baseLine;
}

function buildSmallLayout(
  spec: InterconnectSpec,
  connById: ReadonlyMap<string, ConnectorTypeRecord>,
  monochrome: boolean,
): string {
  const aList = orderedConnectors(spec.endA);
  const bList = orderedConnectors(spec.endB);
  const a0 = aList[0]?.connectorType;
  const b0 = bList[0]?.connectorType;

  if (a0 && !b0) {
    return renderPlacedGlyph(a0, connById, 6, 6, 28, monochrome);
  }
  if (!a0 && b0) {
    return renderPlacedGlyph(b0, connById, 6, 6, 28, monochrome);
  }
  if (!a0 || !b0) return '';

  const recA = connById.get(a0);
  const recB = connById.get(b0);
  const archA = resolveConnectorIconArchetype(a0, { gender: recA?.gender, family: recA?.family });
  const archB = resolveConnectorIconArchetype(b0, { gender: recB?.gender, family: recB?.family });

  const parts: string[] = [];
  if (archA.archetype === archB.archetype) {
    parts.push(renderPlacedGlyph(a0, connById, 6, 6, 28, monochrome));
  } else {
    parts.push(
      renderPlacedGlyph(a0, connById, 1, 1, 21, monochrome),
      renderPlacedGlyph(b0, connById, 18, 18, 21, monochrome),
    );
  }
  if (aList.length > 1 || bList.length > 1) {
    parts.push('<circle cx="34" cy="6" r="2.2" fill="currentColor" opacity="0.55" />');
  }
  return parts.join('');
}

function buildMediumLayout(
  spec: InterconnectSpec,
  connById: ReadonlyMap<string, ConnectorTypeRecord>,
  monochrome: boolean,
): string {
  const aList = orderedConnectors(spec.endA);
  const bList = orderedConnectors(spec.endB);
  const a0 = aList[0]?.connectorType;
  const b0 = bList[0]?.connectorType;

  const parts: string[] = [];
  if (a0 && b0) {
    parts.push(
      renderPlacedGlyph(a0, connById, 2, 2, 30, monochrome),
      renderPlacedGlyph(b0, connById, 28, 28, 30, monochrome),
    );
  } else if (a0 || b0) {
    parts.push(renderPlacedGlyph((a0 ?? b0)!, connById, 11, 11, 38, monochrome));
  }
  if (aList.length > 1 || bList.length > 1) {
    parts.push(
      '<text x="52" y="13" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700" opacity="0.6">+</text>',
    );
  }
  return parts.join('');
}

function buildLargeEnd(
  list: readonly CableEndConnector[],
  connById: ReadonlyMap<string, ConnectorTypeRecord>,
  x: number,
  yCenter: number,
  monochrome: boolean,
): string {
  if (list.length === 0) return '';
  if (list.length === 1) {
    return renderPlacedGlyph(list[0]!.connectorType, connById, x, yCenter - 17, 34, monochrome);
  }
  return [
    renderPlacedGlyph(list[0]!.connectorType, connById, x + 5, yCenter - 26, 24, monochrome),
    renderPlacedGlyph(list[1]!.connectorType, connById, x + 5, yCenter + 2, 24, monochrome),
  ].join('');
}

function buildLargeLayout(
  spec: InterconnectSpec,
  connById: ReadonlyMap<string, ConnectorTypeRecord>,
  unitSystem: InterconnectUnitSystem,
  monochrome: boolean,
): string {
  const aList = orderedConnectors(spec.endA);
  const bList = orderedConnectors(spec.endB);
  const caption = formatThumbCaption(spec, unitSystem, false);
  const yCenter = caption ? 48 : 56;

  const parts: string[] = [];
  if (aList.length > 0 && bList.length > 0) {
    parts.push(
      buildLargeEnd(aList, connById, 8, yCenter, monochrome),
      buildConnectorLine(44, 68, yCenter, spec, 2.2),
      buildLargeEnd(bList, connById, 70, yCenter, monochrome),
    );
  } else if (aList.length > 0 || bList.length > 0) {
    const solo = aList.length > 0 ? aList : bList;
    parts.push(buildLargeEnd(solo, connById, 39, yCenter, monochrome));
  }

  if (caption) {
    parts.push(
      `<text x="56" y="97" text-anchor="middle" fill="currentColor" font-size="11" font-weight="600" font-family="system-ui, -apple-system, sans-serif" opacity="0.7">${caption}</text>`,
    );
  }
  return parts.join('');
}

function buildThumbnailParts(
  spec: InterconnectSpec,
  connectorTypes: readonly ConnectorTypeRecord[],
  options?: InterconnectThumbnailOptions,
): { readonly size: number; readonly viewBox: string; readonly inner: string } {
  const size = options?.size ?? 60;
  const unitSystem = options?.unitSystem ?? 'imperial';
  const monochrome = options?.monochrome ?? false;
  const connById = new Map(connectorTypes.map((c) => [c.id, c]));

  if (size <= 44) {
    return { size, viewBox: '0 0 40 40', inner: buildSmallLayout(spec, connById, monochrome) };
  }
  if (size <= 80) {
    return {
      size,
      viewBox: '0 0 60 60',
      inner: buildMediumLayout(spec, connById, monochrome),
    };
  }
  return {
    size,
    viewBox: '0 0 112 112',
    inner: buildLargeLayout(spec, connById, unitSystem, monochrome),
  };
}

/**
 * Renders a standalone decorative `<svg>` markup string depicting an `InterconnectSpec`
 * (End A ↔ End B connectors, cable/coiled/adapter/tap cue, and optional length caption).
 */
export function renderInterconnectThumbnailMarkup(
  spec: InterconnectSpec,
  connectorTypes: readonly ConnectorTypeRecord[],
  options?: InterconnectThumbnailOptions,
): string {
  const { size, viewBox, inner } = buildThumbnailParts(spec, connectorTypes, options);
  const classAttr = options?.className ? ` class="${options.className}"` : '';
  return `<svg${classAttr} width="${size}" height="${size}" viewBox="${viewBox}" fill="none" aria-hidden="true" focusable="false">${inner}</svg>`;
}

/**
 * Renders a Lit `SVGTemplateResult` schematic thumbnail for an `InterconnectSpec`.
 */
export function renderInterconnectThumbnailSvg(
  spec: InterconnectSpec,
  connectorTypes: readonly ConnectorTypeRecord[],
  options?: InterconnectThumbnailOptions,
): SVGTemplateResult {
  const { size, viewBox, inner } = buildThumbnailParts(spec, connectorTypes, options);
  const className = options?.className ?? 'sbus-interconnect-thumb';
  return svg`<svg
    class=${className}
    width=${size}
    height=${size}
    viewBox=${viewBox}
    fill="none"
    aria-hidden="true"
    focusable="false"
  >${unsafeSVG(inner)}</svg>`;
}
