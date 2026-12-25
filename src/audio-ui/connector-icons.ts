// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared physical connector icon resolver and SVG renderers (`stagebus/audio-ui`)
 * covering all built-in `stagebus/interconnect` connector types, WebStagePlot AC
 * receptacles, and graceful fallbacks for custom user-defined connectors.
 */

import { html, nothing, svg, type SVGTemplateResult, type TemplateResult } from 'lit';
import { unsafeSVG } from 'lit/directives/unsafe-svg.js';
import type {
  CableEnd,
  ConnectorGender,
  ConnectorTypeRecord,
  InterconnectSpec,
} from '../interconnect/types.js';
import {
  buildConnectorGlyphInnerMarkup,
  type ConnectorIconArchetype,
} from './connector-icon-glyphs.js';

export type { ConnectorIconArchetype } from './connector-icon-glyphs.js';
export {
  renderInterconnectDiagram,
  sbusInterconnectDiagramCss,
  type InterconnectDiagramOptions,
} from './interconnect-diagram.js';
export {
  renderInterconnectThumbnailMarkup,
  renderInterconnectThumbnailSvg,
  type InterconnectThumbnailOptions,
} from './interconnect-thumbnail.js';

/** Options for resolving or rendering a physical connector icon. */
export interface ConnectorIconOptions {
  /** Rendered square width/height in pixels (defaults to `24`). */
  readonly size?: number;
  /** Optional explicit connector gender (inferred from ID suffix when omitted). */
  readonly gender?: ConnectorGender;
  /** Optional connector family name used for custom-connector fallback matching. */
  readonly family?: string;
  /** Force pure `currentColor` monochrome rendering (disables powerCON accent tokens). */
  readonly monochrome?: boolean;
  /** Optional CSS class attribute applied to the root `<svg>` element. */
  readonly className?: string;
}

/** Resolution result describing which archetype and gender will be rendered. */
export interface ResolvedConnectorIcon {
  readonly archetype: ConnectorIconArchetype;
  readonly gender: ConnectorGender;
  /** `true` when matched via an exact or built-in prefix rule; `false` when using family/generic fallback. */
  readonly isSpecificMatch: boolean;
}

const EXACT_ARCHETYPES: Readonly<Record<string, ConnectorIconArchetype>> = {
  'xlr-3m': 'xlr-3',
  'xlr-3f': 'xlr-3',
  'xlr-5m': 'xlr-5',
  'xlr-5f': 'xlr-5',
  'xlr-combo-f': 'xlr-combo',
  'ta3-m': 'ta3',
  'ta3-f': 'ta3',
  'ta4-m': 'ta4',
  'ta4-f': 'ta4',
  'lemo-3-m': 'lemo-3',
  'lemo-3-f': 'lemo-3',
  'trs-6.35-m': 'phone-trs-6.35',
  'trs-6.35-f': 'phone-trs-6.35',
  'ts-6.35-m': 'phone-ts-6.35',
  'ts-6.35-f': 'phone-ts-6.35',
  'trs-3.5-m': 'phone-trs-3.5',
  'trs-3.5-f': 'phone-trs-3.5',
  'trs-3.5-lock-m': 'phone-trs-3.5-lock',
  'trs-3.5-lock-f': 'phone-trs-3.5-lock',
  'rca-m': 'rca',
  'rca-f': 'rca',
  'nl4-m': 'speakon-nl4',
  'nl4-f': 'speakon-nl4',
  'nl2-m': 'speakon-nl2',
  'nl2-f': 'speakon-nl2',
  'ethercon-m': 'ethercon',
  'ethercon-f': 'ethercon',
  'rj45-m': 'rj45',
  'rj45-f': 'rj45',
  'toslink-m': 'toslink',
  'toslink-f': 'toslink',
  'sc-duplex-m': 'sc-duplex',
  'sc-duplex-f': 'sc-duplex',
  'opticalcon-duo-m': 'opticalcon-duo',
  'opticalcon-duo-f': 'opticalcon-duo',
  'bnc-50-m': 'bnc',
  'bnc-50-f': 'bnc',
  'bnc-75-m': 'bnc',
  'bnc-75-f': 'bnc',
  'sma-m': 'sma',
  'sma-f': 'sma',
  'din-5-m': 'din-5',
  'din-5-f': 'din-5',
  'iec-c13-f': 'iec-c13-c14',
  'iec-c14-m': 'iec-c13-c14',
  'nema-5-15-m': 'nema-5-15',
  'nema-5-15-f': 'nema-5-15',
  'nema-5-15-p': 'nema-5-15',
  'nema-5-20-m': 'nema-5-20',
  'nema-5-20-f': 'nema-5-20',
  'nema-l5-20-m': 'nema-l5-20',
  'nema-l5-20-f': 'nema-l5-20',
  'cee-7-3-f': 'schuko',
  'cee-7-7-m': 'schuko',
  'schuko-f': 'schuko',
  'schuko-p': 'schuko',
  'schuko-m': 'schuko',
  'powercon-blue-m': 'powercon-blue',
  'powercon-blue-f': 'powercon-blue',
  'powercon-grey-m': 'powercon-grey',
  'powercon-grey-f': 'powercon-grey',
  'powercon-true1-m': 'powercon-true1',
  'powercon-true1-f': 'powercon-true1',
  'dc-barrel-2.1-m': 'dc-barrel',
  'dc-barrel-2.1-f': 'dc-barrel',
  'dc-barrel-2.1-lock-m': 'dc-barrel-lock',
  'dc-barrel-2.1-lock-f': 'dc-barrel-lock',
  'dc-barrel-2.5-m': 'dc-barrel',
  'dc-barrel-2.5-f': 'dc-barrel',
  'dc-barrel-2.5-lock-m': 'dc-barrel-lock',
  'dc-barrel-2.5-lock-f': 'dc-barrel-lock',
  'hirose-4-m': 'hirose-4',
  'hirose-4-f': 'hirose-4',
  'usb-a-m': 'usb-a',
  'usb-a-f': 'usb-a',
  'usb-b-m': 'usb-b',
  'usb-b-f': 'usb-b',
  'usb-mini-m': 'usb-mini',
  'usb-mini-f': 'usb-mini',
  'usb-micro-m': 'usb-micro',
  'usb-micro-f': 'usb-micro',
  'usb-c-m': 'usb-c',
  'usb-c-f': 'usb-c',
  'hdmi-m': 'hdmi',
  'hdmi-f': 'hdmi',
  'hdmi-mini-m': 'hdmi-mini',
  'hdmi-mini-f': 'hdmi-mini',
  'hdmi-micro-m': 'hdmi-micro',
  'hdmi-micro-f': 'hdmi-micro',
};

const FAMILY_FALLBACKS: Readonly<Record<string, ConnectorIconArchetype>> = {
  xlr: 'xlr-3',
  phone: 'phone-trs-6.35',
  rca: 'rca',
  speakon: 'speakon-nl4',
  network: 'rj45',
  optical: 'toslink',
  coax: 'bnc',
  control: 'din-5',
  'power ac': 'iec-c13-c14',
  'power dc': 'dc-barrel',
  data: 'usb-c',
  video: 'hdmi',
};

function inferGenderFromId(id: string): ConnectorGender {
  const norm = id.trim().toLowerCase();
  if (/(?:-f|3f|5f)$/.test(norm)) return 'female';
  if (/(?:-m|-p|3m|5m)$/.test(norm)) return 'male';
  if (norm === 'iec-c13') return 'female';
  if (norm === 'iec-c14') return 'male';
  return 'female';
}

/** Resolves a connector ID (with optional gender/family) to a visual icon archetype. */
export function resolveConnectorIconArchetype(
  connectorId: string,
  options?: Pick<ConnectorIconOptions, 'gender' | 'family'>,
): ResolvedConnectorIcon {
  const norm = connectorId.trim().toLowerCase();
  const gender = options?.gender ?? inferGenderFromId(norm);

  const exact = EXACT_ARCHETYPES[norm];
  if (exact) {
    return { archetype: exact, gender, isSpecificMatch: true };
  }

  if (norm.startsWith('xlr-combo'))
    return { archetype: 'xlr-combo', gender, isSpecificMatch: true };
  if (norm.startsWith('xlr-5')) return { archetype: 'xlr-5', gender, isSpecificMatch: true };
  if (norm.startsWith('xlr')) return { archetype: 'xlr-3', gender, isSpecificMatch: true };
  if (norm.startsWith('ta4')) return { archetype: 'ta4', gender, isSpecificMatch: true };
  if (norm.startsWith('ta3')) return { archetype: 'ta3', gender, isSpecificMatch: true };
  if (norm.startsWith('lemo')) return { archetype: 'lemo-3', gender, isSpecificMatch: true };
  if (norm.startsWith('trs-3.5-lock'))
    return { archetype: 'phone-trs-3.5-lock', gender, isSpecificMatch: true };
  if (norm.startsWith('trs-3.5'))
    return { archetype: 'phone-trs-3.5', gender, isSpecificMatch: true };
  if (norm.startsWith('ts-6.35'))
    return { archetype: 'phone-ts-6.35', gender, isSpecificMatch: true };
  if (norm.startsWith('trs-6.35'))
    return { archetype: 'phone-trs-6.35', gender, isSpecificMatch: true };
  if (norm.startsWith('bnc')) return { archetype: 'bnc', gender, isSpecificMatch: true };
  if (norm.startsWith('sma')) return { archetype: 'sma', gender, isSpecificMatch: true };
  if (norm.startsWith('dc-barrel') && norm.includes('lock')) {
    return { archetype: 'dc-barrel-lock', gender, isSpecificMatch: true };
  }
  if (norm.startsWith('dc-barrel'))
    return { archetype: 'dc-barrel', gender, isSpecificMatch: true };
  if (norm.startsWith('powercon-true1'))
    return { archetype: 'powercon-true1', gender, isSpecificMatch: true };
  if (norm.startsWith('powercon-grey'))
    return { archetype: 'powercon-grey', gender, isSpecificMatch: true };
  if (norm.startsWith('powercon-blue'))
    return { archetype: 'powercon-blue', gender, isSpecificMatch: true };
  if (norm.startsWith('nema-l5-20'))
    return { archetype: 'nema-l5-20', gender, isSpecificMatch: true };
  if (norm.startsWith('nema-5-20'))
    return { archetype: 'nema-5-20', gender, isSpecificMatch: true };
  if (norm.startsWith('nema-5-15'))
    return { archetype: 'nema-5-15', gender, isSpecificMatch: true };
  if (norm.startsWith('schuko') || norm.startsWith('cee-7')) {
    return { archetype: 'schuko', gender, isSpecificMatch: true };
  }
  if (norm.startsWith('iec-c13') || norm.startsWith('iec-c14')) {
    return { archetype: 'iec-c13-c14', gender, isSpecificMatch: true };
  }

  const familyKey = options?.family?.trim().toLowerCase();
  if (familyKey && FAMILY_FALLBACKS[familyKey]) {
    return { archetype: FAMILY_FALLBACKS[familyKey], gender, isSpecificMatch: false };
  }

  return { archetype: 'generic', gender, isSpecificMatch: false };
}

function escapeXmlAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/**
 * Renders a standalone decorative `<svg>` markup string (`aria-hidden="true"`)
 * for a physical connector ID—useful for HTML/SVG exports and tech packs.
 */
export function renderConnectorIconMarkup(
  connectorId: string,
  options?: ConnectorIconOptions,
): string {
  const size = options?.size ?? 24;
  const resolved = resolveConnectorIconArchetype(connectorId, options);
  const inner = buildConnectorGlyphInnerMarkup(resolved.archetype, {
    gender: resolved.gender,
    monochrome: options?.monochrome ?? false,
  });
  const classAttr = options?.className ? ` class="${escapeXmlAttr(options.className)}"` : '';
  return `<svg${classAttr} width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">${inner}</svg>`;
}

/**
 * Renders a decorative Lit `SVGTemplateResult` (`aria-hidden="true"`) for a physical connector ID.
 */
export function renderConnectorIconSvg(
  connectorId: string,
  options?: ConnectorIconOptions,
): SVGTemplateResult {
  const size = options?.size ?? 24;
  const resolved = resolveConnectorIconArchetype(connectorId, options);
  const inner = buildConnectorGlyphInnerMarkup(resolved.archetype, {
    gender: resolved.gender,
    monochrome: options?.monochrome ?? false,
  });
  const className = options?.className ?? 'sbus-connector-icon';
  return svg`<svg
    class=${className}
    width=${size}
    height=${size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    focusable="false"
  >${unsafeSVG(inner)}</svg>`;
}

/**
 * Renders a compact inline strip of End A ↔ End B connector icons for an `InterconnectSpec`.
 */
export function renderInterconnectIconStrip(
  spec: Pick<InterconnectSpec, 'endA' | 'endB'>,
  connectorTypes: readonly ConnectorTypeRecord[],
  size = 22,
): TemplateResult | typeof nothing {
  const hasA = spec.endA.connectors.length > 0;
  const hasB = spec.endB.connectors.length > 0;
  if (!hasA && !hasB) return nothing;
  const connById = new Map(connectorTypes.map((c) => [c.id, c]));
  const renderEnd = (end: CableEnd) =>
    end.connectors.map((c) => {
      const rec = connById.get(c.connectorType);
      return renderConnectorIconSvg(c.connectorType, {
        size,
        gender: rec?.gender,
        family: rec?.family,
      });
    });
  return html`<span class="sbus-ic-icon-strip" aria-hidden="true"
    >${renderEnd(spec.endA)}${
      hasA && hasB ? html`<span class="sbus-ic-icon-sep">↔</span>` : nothing
    }${renderEnd(spec.endB)}</span
  >`;
}
