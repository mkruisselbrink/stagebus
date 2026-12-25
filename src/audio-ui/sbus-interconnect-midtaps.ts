// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render helper for optional intermediate cable taps (`midTaps`)
 * on multi-tap stage stringers inside `<sbus-interconnect-editor>`.
 */

import { html, nothing, type TemplateResult } from 'lit';
import type {
  CableMidTap,
  ConnectorTypeRecord,
  InterconnectUnitSystem,
} from '../interconnect/types.js';
import { renderConnectorIconSvg } from './connector-icons.js';

/** Props accepted by {@link renderMidTapsEditor}. */
export interface MidTapsEditorProps {
  readonly midTaps: readonly CableMidTap[];
  readonly connectorTypes: readonly ConnectorTypeRecord[];
  readonly unitSystem?: InterconnectUnitSystem;
  readonly readonly: boolean;
  readonly onChange: (next: readonly CableMidTap[]) => void;
}

function renderReadonlyMidTaps(
  midTaps: readonly CableMidTap[],
  connById: ReadonlyMap<string, ConnectorTypeRecord>,
  unitLabel: string,
  toDisplay: (ft: number) => number,
): TemplateResult | typeof nothing {
  if (midTaps.length === 0) return nothing;
  return html`
    <div class="sbus-ic-taps-readonly">
      <strong>Mid-cable taps:</strong>
      ${midTaps.map(
        (t, tapIdx) => html`
          ${tapIdx > 0 ? ' · ' : ''}@ ${toDisplay(t.offsetFt)} ${unitLabel} (
          ${t.connectors.map((c, cIdx) => {
            const rec = connById.get(c.connectorType);
            return html`${cIdx > 0 ? ' + ' : ''}<span class="sbus-ic-tap-conn"
                >${renderConnectorIconSvg(c.connectorType, {
                  size: 16,
                  gender: rec?.gender,
                  family: rec?.family,
                })}${c.count}×
                ${rec?.label ?? c.connectorType}</span
              >`;
          })})
        `,
      )}
    </div>
  `;
}

function renderMidTapRow(
  tap: CableMidTap,
  idx: number,
  midTaps: readonly CableMidTap[],
  options: readonly ConnectorTypeRecord[],
  isMetric: boolean,
  toDisplay: (ft: number) => number,
  fromDisplay: (val: number) => number,
  onChange: (next: readonly CableMidTap[]) => void,
): TemplateResult {
  const conn = tap.connectors[0] ?? { connectorType: 'nema-5-15-f', count: 1 };
  return html`
    <div class="sbus-ic-tap-row">
      <input
        class="sbus-ic-tabular sbus-ic-tap-offset"
        type="number"
        min="0.1"
        step="any"
        aria-label="Tap offset in ${isMetric ? 'meters' : 'feet'}"
        .value=${String(toDisplay(tap.offsetFt))}
        @input=${(e: Event) => {
          const rawStr = (e.target as HTMLInputElement).value.trim();
          if (!rawStr) return;
          const parsed = Number(rawStr);
          if (!Number.isFinite(parsed)) return;
          const v = Math.max(0.5, fromDisplay(Math.max(0.1, parsed)));
          onChange(midTaps.map((t, i) => (i === idx ? { ...t, offsetFt: v } : t)));
        }}
      />
      <input
        class="sbus-ic-tabular sbus-ic-tap-qty"
        type="number"
        min="1"
        max="16"
        aria-label="Outlets at tap"
        .value=${String(conn.count)}
        @input=${(e: Event) => {
          const rawStr = (e.target as HTMLInputElement).value.trim();
          if (!rawStr) return;
          const parsed = Number(rawStr);
          if (!Number.isFinite(parsed)) return;
          const cnt = Math.max(1, Math.trunc(parsed));
          onChange(
            midTaps.map((t, i) =>
              i === idx
                ? { ...t, connectors: [{ connectorType: conn.connectorType, count: cnt }] }
                : t,
            ),
          );
        }}
      />
      <select
        class="sbus-ic-tap-select"
        aria-label="Tap connector type"
        .value=${conn.connectorType}
        @change=${(e: Event) => {
          const ct = (e.target as HTMLSelectElement).value;
          onChange(
            midTaps.map((t, i) =>
              i === idx ? { ...t, connectors: [{ connectorType: ct, count: conn.count }] } : t,
            ),
          );
        }}
      >
        ${options.map(
          (c) =>
            html`<option value=${c.id} ?selected=${c.id === conn.connectorType}>
              ${c.label}
            </option>`,
        )}
      </select>
      <button
        type="button"
        class="sbus-btn sbus-btn-xs"
        aria-label="Remove mid-cable tap"
        @click=${() => onChange(midTaps.filter((_, i) => i !== idx))}
      >
        ✕
      </button>
    </div>
  `;
}

/** Renders optional mid-cable taps (hidden behind "+ Add Mid-Cable Tap" when empty). */
export function renderMidTapsEditor(props: MidTapsEditorProps): TemplateResult | typeof nothing {
  const { midTaps, connectorTypes, readonly, onChange } = props;
  const isMetric = props.unitSystem === 'metric';
  const unitLabel = isMetric ? 'm' : 'ft';
  const toDisplay = (ft: number): number => (isMetric ? Math.round(ft * 0.3048 * 100) / 100 : ft);
  const fromDisplay = (v: number): number => (isMetric ? Math.round((v / 0.3048) * 100) / 100 : v);
  const connById = new Map(connectorTypes.map((c) => [c.id, c]));
  const acConnectors = connectorTypes.filter((c) => c.family === 'Power AC');
  const options = acConnectors.length > 0 ? acConnectors : connectorTypes;

  if (readonly) {
    return renderReadonlyMidTaps(midTaps, connById, unitLabel, toDisplay);
  }

  return html`
    <div class="sbus-ic-taps-section">
      <div class="sbus-ic-taps-head">
        <span class="sbus-ic-taps-title">
          Mid-Cable Taps ${midTaps.length > 0 ? `(${midTaps.length})` : '(multi-tap stringers)'}
        </span>
        <button
          type="button"
          class="sbus-btn sbus-btn-xs"
          @click=${() => {
            const lastOffset = midTaps.length > 0 ? midTaps[midTaps.length - 1]!.offsetFt : 0;
            onChange([
              ...midTaps,
              {
                offsetFt: lastOffset + 10,
                connectors: [{ connectorType: 'nema-5-15-f', count: 1 }],
              },
            ]);
          }}
        >
          + Add Mid-Cable Tap
        </button>
      </div>
      ${
        midTaps.length > 0
          ? html`
              <div class="sbus-ic-taps-list">
                <div class="sbus-ic-taps-colhead">
                  <span class="sbus-ic-tap-offset">Offset (${unitLabel})</span>
                  <span class="sbus-ic-tap-qty">Qty</span>
                  <span class="sbus-ic-tap-conn-label">Connector</span>
                  <span class="sbus-ic-tap-spacer"></span>
                </div>
                ${midTaps.map((tap, idx) =>
                  renderMidTapRow(
                    tap,
                    idx,
                    midTaps,
                    options,
                    isMetric,
                    toDisplay,
                    fromDisplay,
                    onChange,
                  ),
                )}
              </div>
            `
          : nothing
      }
    </div>
  `;
}
