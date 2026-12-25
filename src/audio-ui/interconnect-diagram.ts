// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Compact single-line visual interconnect schematic (`renderInterconnectDiagram`)
 * and companion stylesheet (`sbusInterconnectDiagramCss`) shared across
 * `<sbus-interconnect-editor>` and catalog tables.
 */

import { css, html, nothing, svg, type TemplateResult } from 'lit';
import { formatInterconnectSummary } from '../interconnect/matcher.js';
import type {
  CableEnd,
  ConnectorTypeRecord,
  InterconnectSpec,
  InterconnectUnitSystem,
} from '../interconnect/types.js';
import { renderConnectorIconSvg } from './connector-icons.js';

/** Options for {@link renderInterconnectDiagram}. */
export interface InterconnectDiagramOptions {
  /** Connector icon size in pixels (defaults to `20`). */
  readonly size?: number;
  /** Unit system for the cable length label (defaults to `'imperial'`). */
  readonly unitSystem?: InterconnectUnitSystem;
  /** Force pure `currentColor` monochrome rendering. */
  readonly monochrome?: boolean;
}

/** Shared CSS for {@link renderInterconnectDiagram} inline schematics. */
export const sbusInterconnectDiagramCss = css`
  .sbus-ic-inline {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-wrap: nowrap;
    white-space: nowrap;
    color: var(--_sbus-text-primary, currentColor);
  }

  .sbus-ic-inline-end {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .sbus-ic-inline-end.is-chassis {
    padding: 2px 6px;
    border: 1px solid var(--_sbus-border-strong, currentColor);
    border-radius: var(--_sbus-radius-sm, 4px);
    background: var(--sbus-editor-surface, transparent);
  }

  .sbus-ic-inline-conn {
    display: inline-flex;
    align-items: center;
    gap: 2px;
  }

  .sbus-ic-inline-conn > svg {
    flex-shrink: 0;
  }

  .sbus-ic-inline-qty {
    font-size: 0.78em;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: var(--_sbus-text-muted, currentColor);
  }

  .sbus-ic-inline-mid {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--_sbus-text-muted, currentColor);
    font-size: 0.8em;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .sbus-ic-inline-line {
    display: inline-block;
    width: 14px;
    height: 1.5px;
    background: currentColor;
    opacity: 0.55;
    border-radius: 1px;
  }

  .sbus-ic-inline-wave {
    flex-shrink: 0;
    opacity: 0.65;
  }
`;

function formatMiddleLabel(
  spec: InterconnectSpec,
  unitSystem: InterconnectUnitSystem,
): string | null {
  if (spec.lengthFt === 0 || spec.lengthM === 0) return null;
  const val = unitSystem === 'metric' ? spec.lengthM : spec.lengthFt;
  const unit = unitSystem === 'metric' ? 'm' : 'ft';
  const parts: string[] = [];
  if (val != null) parts.push(`${val} ${unit}`);
  if (spec.midTaps && spec.midTaps.length > 0) {
    parts.push(`${spec.midTaps.length} ${spec.midTaps.length === 1 ? 'tap' : 'taps'}`);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

function renderWireSegment(coiled: boolean) {
  if (!coiled) return html`<span class="sbus-ic-inline-line" aria-hidden="true"></span>`;
  return svg`<svg
    class="sbus-ic-inline-wave"
    width="16"
    height="10"
    viewBox="0 0 16 10"
    fill="none"
    aria-hidden="true"
    focusable="false"
  >
    <path
      d="M1 5 Q3 1 5 5 T9 5 T13 5 T15 5"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
    />
  </svg>`;
}

function renderEnd(
  end: CableEnd,
  connById: ReadonlyMap<string, ConnectorTypeRecord>,
  size: number,
  monochrome: boolean,
): TemplateResult | typeof nothing {
  if (end.connectors.length === 0) return nothing;
  return html`<span class="sbus-ic-inline-end ${end.form === 'chassis' ? 'is-chassis' : ''}"
    >${end.connectors.map((c) => {
      const rec = connById.get(c.connectorType);
      const label = rec?.label ?? c.connectorType;
      const tip = c.count > 1 ? `${c.count}× ${label}` : label;
      return html`<span class="sbus-ic-inline-conn" title=${tip}
        >${c.count > 1 ? html`<span class="sbus-ic-inline-qty">${c.count}×</span>` : nothing}${renderConnectorIconSvg(
          c.connectorType,
          {
            size,
            gender: rec?.gender,
            family: rec?.family,
            monochrome,
          },
        )}</span
      >`;
    })}</span
  >`;
}

/**
 * Renders a compact single-line visual interconnect schematic (`[End A] — 25 ft — [End B]`)
 * with full human-readable `formatInterconnectSummary` preserved in `title` and `aria-label`.
 */
export function renderInterconnectDiagram(
  spec: InterconnectSpec,
  connectorTypes: readonly ConnectorTypeRecord[],
  options?: InterconnectDiagramOptions,
): TemplateResult | typeof nothing {
  const hasA = spec.endA.connectors.length > 0;
  const hasB = spec.endB.connectors.length > 0;
  if (!hasA && !hasB) return nothing;

  const size = options?.size ?? 20;
  const unitSystem = options?.unitSystem ?? 'imperial';
  const monochrome = options?.monochrome ?? false;
  const connById = new Map(connectorTypes.map((c) => [c.id, c]));
  const summary = formatInterconnectSummary(spec, connectorTypes);
  const isAdapter = spec.lengthFt === 0 || spec.lengthM === 0;
  const midLabel = formatMiddleLabel(spec, unitSystem);
  const coiled = Boolean(spec.coiled);

  return html`<span class="sbus-ic-inline" title=${summary} aria-label=${summary}
    >${renderEnd(spec.endA, connById, size, monochrome)}${
      hasA && hasB
        ? isAdapter
          ? html`<span class="sbus-ic-inline-mid" aria-hidden="true">↔</span>`
          : html`<span class="sbus-ic-inline-mid" aria-hidden="true"
              >${renderWireSegment(coiled)}${
                midLabel ? html`<span>${midLabel}</span>` : nothing
              }${renderWireSegment(coiled)}</span
            >`
        : nothing
    }${renderEnd(spec.endB, connById, size, monochrome)}</span
  >`;
}
