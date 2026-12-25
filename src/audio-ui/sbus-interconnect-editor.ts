// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Unified Cable / Snake / Adapter / CAT-Box interconnect editor and read-only
 * visualizer (`<sbus-interconnect-editor>`). Uses a connector-first flow: picking
 * End A mirrors End B automatically and derives sensible default Signal Types,
 * editable in-place via a compact multi-select token combobox alongside Length.
 */

import { LitElement, html, nothing } from 'lit';
import { property } from 'lit/decorators.js';
import {
  getCounterpartConnector,
  getDefaultCableEndsForSignals,
} from '../interconnect/compatibility.js';
import {
  getCompatibleSignalTypesForCableEnds,
  getDefaultSignalsForCableEnds,
} from '../interconnect/connector-signals.js';
import { DEFAULT_SIGNAL_TYPES } from '../interconnect/default-signal-types.js';
import { DEFAULT_CONNECTOR_TYPES } from '../interconnect/defaults.js';
import { deriveInterconnectKindLabel, formatInterconnectSummary } from '../interconnect/matcher.js';
import type {
  CableEnd,
  CableEndForm,
  ConnectorTypeRecord,
  InterconnectSpec,
  InterconnectUnitSystem,
  SignalTypeRecord,
} from '../interconnect/types.js';
import { sbusControlsCss } from '../ui/styles/controls.css.js';
import { sbusPanelsCss } from '../ui/styles/panels.css.js';
import { sbusTokensCss } from '../ui/styles/tokens.css.js';
import { sbusInterconnectEditorCss } from './sbus-interconnect-editor.css.js';
import { renderMidTapsEditor } from './sbus-interconnect-midtaps.js';
import { renderInterconnectIconStrip } from './connector-icons.js';

const EMPTY_INTERCONNECT: InterconnectSpec = {
  signalTypes: [],
  lengthFt: null,
  lengthM: null,
  endA: { form: 'flying', connectors: [] },
  endB: { form: 'flying', connectors: [] },
};

function sameStringList(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((item) => setB.has(item));
}

/**
 * Displays or edits a unified `InterconnectSpec` (`<sbus-interconnect-editor>`).
 *
 * @fires sbus-change - Dispatched when the interconnect specification changes (`{ interconnect: InterconnectSpec }`).
 */
export class SbusInterconnectEditor extends LitElement {
  static styles = [sbusTokensCss, sbusControlsCss, sbusPanelsCss, sbusInterconnectEditorCss];

  @property({ attribute: false })
  public value: InterconnectSpec | undefined = undefined;

  @property({ attribute: false })
  public signalTypes: readonly SignalTypeRecord[] = DEFAULT_SIGNAL_TYPES;

  @property({ attribute: false })
  public connectorTypes: readonly ConnectorTypeRecord[] = DEFAULT_CONNECTOR_TYPES;

  @property({ type: String, attribute: 'unit-system' })
  public unitSystem: InterconnectUnitSystem = 'imperial';

  @property({ type: Boolean })
  public readonly = false;

  /** True once the user manually edits Signal Types so connector tweaks preserve them. */
  private signalsManuallyEdited = false;
  private initializedState = false;

  private get current(): InterconnectSpec {
    return this.value ?? EMPTY_INTERCONNECT;
  }

  protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
    if (!this.initializedState || (changed.has('readonly') && !this.readonly)) {
      const cur = this.current;
      const derived = getDefaultSignalsForCableEnds(cur.endA, cur.endB, this.signalTypes);
      this.signalsManuallyEdited =
        cur.signalTypes.length > 0 && !sameStringList(cur.signalTypes, derived);
      this.initializedState = true;
    } else if (changed.has('value') && !this.value) {
      this.signalsManuallyEdited = false;
    }
  }

  private emitChange(next: InterconnectSpec): void {
    this.dispatchEvent(
      new CustomEvent('sbus-change', {
        detail: { interconnect: next },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private resolveSignalsForEnds(
    nextEndA: CableEnd,
    nextEndB: CableEnd,
    prevSignals: readonly string[],
  ): readonly string[] {
    const hasAny = nextEndA.connectors.length > 0 || nextEndB.connectors.length > 0;
    if (!hasAny) {
      this.signalsManuallyEdited = false;
      return [];
    }
    if (!this.signalsManuallyEdited) {
      return getDefaultSignalsForCableEnds(nextEndA, nextEndB, this.signalTypes);
    }
    const compatIds = new Set(
      getCompatibleSignalTypesForCableEnds(nextEndA, nextEndB, this.signalTypes).map((s) => s.id),
    );
    const survived = prevSignals.filter((id) => compatIds.has(id));
    if (survived.length > 0) return survived;
    this.signalsManuallyEdited = false;
    return getDefaultSignalsForCableEnds(nextEndA, nextEndB, this.signalTypes);
  }

  private commitEnds(nextEndA: CableEnd, nextEndB: CableEnd): void {
    const cur = this.current;
    const nextSignals = this.resolveSignalsForEnds(nextEndA, nextEndB, cur.signalTypes);
    this.emitChange({
      ...cur,
      signalTypes: nextSignals,
      endA: nextEndA,
      endB: nextEndB,
    });
  }

  private handleSignalsChange(nextSignals: readonly string[]): void {
    const cur = this.current;
    const hasEnds = cur.endA.connectors.length > 0 || cur.endB.connectors.length > 0;
    this.signalsManuallyEdited = nextSignals.length > 0;

    if (!hasEnds && nextSignals.length > 0) {
      const [defaultA, defaultB] = getDefaultCableEndsForSignals(nextSignals, this.connectorTypes);
      this.emitChange({
        ...cur,
        signalTypes: nextSignals,
        endA: { ...cur.endA, connectors: [{ connectorType: defaultA, count: 1 }] },
        endB: { ...cur.endB, connectors: [{ connectorType: defaultB, count: 1 }] },
      });
      return;
    }

    this.emitChange({ ...cur, signalTypes: nextSignals });
  }

  private updateEnd(which: 'endA' | 'endB', nextEnd: CableEnd): void {
    const cur = this.current;
    const nextEndA = which === 'endA' ? nextEnd : cur.endA;
    const nextEndB = which === 'endB' ? nextEnd : cur.endB;
    this.commitEnds(nextEndA, nextEndB);
  }

  private handleStarterEndAChange(chosen: string): void {
    if (!chosen) return;
    const cur = this.current;
    const nextEndA: CableEnd = {
      ...cur.endA,
      connectors: [{ connectorType: chosen, count: 1 }],
    };
    const nextEndB: CableEnd =
      cur.endB.connectors.length === 0
        ? {
            ...cur.endB,
            connectors: [
              { connectorType: getCounterpartConnector(chosen, cur.endB.form), count: 1 },
            ],
          }
        : cur.endB;
    this.commitEnds(nextEndA, nextEndB);
  }

  private handleConnectorChange(which: 'endA' | 'endB', idx: number, chosen: string): void {
    const cur = this.current;
    const end = cur[which];
    const prev = end.connectors[idx]?.connectorType;
    const nextConnectors = end.connectors.map((item, i) =>
      i === idx ? { ...item, connectorType: chosen } : item,
    );
    const nextEnd: CableEnd = { ...end, connectors: nextConnectors };

    if (
      which === 'endA' &&
      end.connectors.length === 1 &&
      cur.endB.connectors.length === 1 &&
      prev &&
      cur.endB.connectors[0]!.connectorType === getCounterpartConnector(prev, cur.endB.form)
    ) {
      const mirrored = getCounterpartConnector(chosen, cur.endB.form);
      const nextEndB: CableEnd = {
        ...cur.endB,
        connectors: [{ ...cur.endB.connectors[0]!, connectorType: mirrored }],
      };
      this.commitEnds(nextEnd, nextEndB);
      return;
    }

    this.updateEnd(which, nextEnd);
  }

  private addSmartConnector(which: 'endA' | 'endB'): void {
    const cur = this.current;
    const end = cur[which];
    const other = which === 'endA' ? cur.endB : cur.endA;

    let connectorType = this.connectorTypes[0]?.id ?? 'xlr-3f';
    let count = 1;

    const matchingOther = other.connectors[end.connectors.length];
    if (matchingOther) {
      connectorType = getCounterpartConnector(matchingOther.connectorType, end.form);
      count = matchingOther.count;
    } else if (end.connectors.length === 0 && other.connectors.length > 0) {
      connectorType = getCounterpartConnector(other.connectors[0]!.connectorType, end.form);
      count = other.connectors[0]!.count;
    } else if (end.connectors.length > 0) {
      connectorType = end.connectors[end.connectors.length - 1]!.connectorType;
    }

    this.updateEnd(which, {
      ...end,
      connectors: [...end.connectors, { connectorType, count }],
    });
  }

  private mirrorEndAIntoEndB(): void {
    const cur = this.current;
    const mirrored = cur.endA.connectors.map((c) => ({
      connectorType: getCounterpartConnector(c.connectorType, cur.endB.form),
      count: c.count,
    }));
    this.updateEnd('endB', { ...cur.endB, connectors: mirrored });
  }

  private renderEndHeader(which: 'endA' | 'endB', title: string, end: CableEnd) {
    return html`
      <div class="sbus-ic-end-head">
        <strong class="sbus-ic-end-title">${title}</strong>
        <select
          class="sbus-ic-end-form-select"
          aria-label="${title} termination form"
          .value=${end.form}
          @change=${(e: Event) =>
            this.updateEnd(which, {
              ...end,
              form: (e.target as HTMLSelectElement).value as CableEndForm,
            })}
        >
          <option value="flying" ?selected=${end.form === 'flying'}>
            Cable / Fanout (flying lead)
          </option>
          <option value="chassis" ?selected=${end.form === 'chassis'}>
            Box / Panel (chassis mount)
          </option>
        </select>
      </div>
    `;
  }

  private renderStarterEndA() {
    return html`
      <div class="sbus-ic-starter-row">
        <sbus-connector-picker
          accessible-label="End A connector 1"
          placeholder="Choose End A connector…"
          .allowEmpty=${false}
          .connectorTypes=${this.connectorTypes}
          .value=${''}
          @sbus-change=${(e: CustomEvent<{ value: string | null }>) => {
            e.stopPropagation();
            if (e.detail.value) this.handleStarterEndAChange(e.detail.value);
          }}
        ></sbus-connector-picker>
      </div>
    `;
  }

  private renderEndConnectorList(which: 'endA' | 'endB', title: string, end: CableEnd) {
    return html`
      <div class="sbus-ic-conn-head">
        <span>Connector</span>
        <span>Qty</span>
        <span></span>
      </div>
      ${end.connectors.map(
        (c, idx) => html`
          <div class="sbus-ic-conn-row">
            <sbus-connector-picker
              accessible-label="${title} connector ${idx + 1}"
              .allowEmpty=${false}
              .connectorTypes=${this.connectorTypes}
              .value=${c.connectorType}
              @sbus-change=${(e: CustomEvent<{ value: string | null }>) => {
                e.stopPropagation();
                const chosen = e.detail.value ?? c.connectorType;
                this.handleConnectorChange(which, idx, chosen);
              }}
            ></sbus-connector-picker>
            <input
              class="sbus-ic-tabular"
              type="number"
              min="1"
              aria-label="${title} connector ${idx + 1} count"
              .value=${String(c.count)}
              @input=${(e: Event) => {
                const rawStr = (e.target as HTMLInputElement).value.trim();
                if (!rawStr) return;
                const parsed = Number(rawStr);
                if (!Number.isFinite(parsed)) return;
                const cnt = Math.max(1, Math.trunc(parsed));
                const next = end.connectors.map((item, i) =>
                  i === idx ? { ...item, count: cnt } : item,
                );
                this.updateEnd(which, { ...end, connectors: next });
              }}
            />
            <button
              type="button"
              class="sbus-btn sbus-btn-xs"
              aria-label="Remove connector"
              @click=${() =>
                this.updateEnd(which, {
                  ...end,
                  connectors: end.connectors.filter((_, i) => i !== idx),
                })}
            >
              ✕
            </button>
          </div>
        `,
      )}
    `;
  }

  private renderEndEditor(which: 'endA' | 'endB', title: string) {
    const cur = this.current;
    const end = cur[which];
    const isStarterA = which === 'endA' && end.connectors.length === 0;
    const canMirror =
      which === 'endB' && cur.endA.connectors.length > 0 && cur.endB.connectors.length === 0;

    return html`
      <div class="sbus-ic-end-card">
        ${this.renderEndHeader(which, title, end)}
        ${
          isStarterA
            ? this.renderStarterEndA()
            : end.connectors.length > 0
              ? this.renderEndConnectorList(which, title, end)
              : html`
                  <div class="sbus-ic-end-empty-hint">
                    ${
                      cur.endA.connectors.length === 0
                        ? 'Auto-fills when End A is chosen, or add manually.'
                        : 'No connectors on End B.'
                    }
                  </div>
                `
        }
        ${
          !isStarterA
            ? html`
                <div class="sbus-ic-end-actions">
                  <button
                    type="button"
                    class="sbus-btn sbus-btn-xs"
                    @click=${() => this.addSmartConnector(which)}
                  >
                    + Add Connector
                  </button>
                  ${
                    canMirror
                      ? html`<button
                          type="button"
                          class="sbus-btn sbus-btn-xs"
                          @click=${() => this.mirrorEndAIntoEndB()}
                        >
                          Mirror End A
                        </button>`
                      : nothing
                  }
                </div>
              `
            : nothing
        }
      </div>
    `;
  }

  private handleLengthInput(cur: InterconnectSpec, rawValue: string): void {
    const raw = rawValue.trim();
    if (raw === '') {
      this.emitChange({ ...cur, lengthFt: null, lengthM: null });
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    const v = Math.max(0, parsed);
    const isMetric = this.unitSystem === 'metric';
    const lengthFt = isMetric ? Math.round((v / 0.3048) * 100) / 100 : v;
    const lengthM = isMetric ? v : Math.round(v * 0.3048 * 100) / 100;
    this.emitChange({ ...cur, lengthFt, lengthM });
  }

  private renderLengthControl(cur: InterconnectSpec) {
    const isMetric = this.unitSystem === 'metric';
    const primaryVal = isMetric ? cur.lengthM : cur.lengthFt;
    const altVal = isMetric ? cur.lengthFt : cur.lengthM;
    const secondaryHint = altVal != null ? `≈ ${altVal} ${isMetric ? 'ft' : 'm'}` : '';

    return html`
      <div class="sbus-ic-len-field">
        <label for="sbus-ic-len">
          Length
          (${isMetric ? 'm' : 'ft'})${secondaryHint ? html` <span class="sbus-ic-hint-inline">(${secondaryHint})</span>` : nothing}
        </label>
        <div class="sbus-ic-len-controls">
          <input
            id="sbus-ic-len"
            class="sbus-ic-tabular sbus-ic-len-input"
            type="number"
            min="0"
            step="any"
            title="Use 0 for adapters or stage boxes without a cable lead"
            placeholder="0 = adapter"
            .value=${primaryVal === null ? '' : String(primaryVal)}
            @input=${(e: Event) =>
              this.handleLengthInput(cur, (e.target as HTMLInputElement).value)}
          />
          <label class="sbus-ic-coiled-toggle">
            <input
              type="checkbox"
              .checked=${Boolean(cur.coiled)}
              @change=${(e: Event) =>
                this.emitChange({
                  ...cur,
                  coiled: (e.target as HTMLInputElement).checked || undefined,
                })}
            />
            Coiled cable
          </label>
        </div>
      </div>
    `;
  }

  private renderReadonlyView(cur: InterconnectSpec, kindLabel: string, summary: string) {
    const sigById = new Map(this.signalTypes.map((s) => [s.id, s.label]));
    return html`
      <div class="sbus-ic-diagram">
        <span class="sbus-badge sbus-ic-badge-accent">${kindLabel}</span>
        ${renderInterconnectIconStrip(cur, this.connectorTypes)}
        <strong class="sbus-ic-summary-readonly">${summary}</strong>
        ${cur.signalTypes.map(
          (id) => html`<span class="sbus-badge">${sigById.get(id) ?? id}</span>`,
        )}
      </div>
      ${renderMidTapsEditor({
        midTaps: cur.midTaps ?? [],
        connectorTypes: this.connectorTypes,
        unitSystem: this.unitSystem,
        readonly: true,
        onChange: () => {},
      })}
    `;
  }

  protected override render() {
    const cur = this.current;
    const kindLabel = deriveInterconnectKindLabel(cur);
    const hasAnyConnector = cur.endA.connectors.length > 0 || cur.endB.connectors.length > 0;
    const summary = formatInterconnectSummary(cur, this.connectorTypes);

    if (this.readonly) {
      return this.renderReadonlyView(cur, kindLabel, summary);
    }

    const compatibleSignals = getCompatibleSignalTypesForCableEnds(
      cur.endA,
      cur.endB,
      this.signalTypes,
      { alwaysIncludeIds: cur.signalTypes },
    );

    return html`
      <div class="sbus-ic-wrap">
        <div class="sbus-ic-diagram">
          <span class="sbus-badge sbus-ic-badge-accent">${kindLabel}</span>
          ${
            hasAnyConnector
              ? html`<span class="sbus-ic-summary">${summary}</span>`
              : html`<span class="sbus-ic-diagram-muted">
                  Choose End A connector below — End B and signal types auto-fill.
                </span>`
          }
        </div>

        <div class="sbus-ic-ends-grid">
          ${this.renderEndEditor('endA', 'End A')} ${this.renderEndEditor('endB', 'End B')}
        </div>

        <div class="sbus-ic-meta-row">
          <sbus-signal-multi-picker
            label="Signal Types"
            placeholder=${hasAnyConnector ? 'Select signal type…' : 'Auto-fills from connectors…'}
            .signalTypes=${compatibleSignals}
            .allSignalTypes=${this.signalTypes}
            .value=${cur.signalTypes}
            @sbus-change=${(e: CustomEvent<{ value: readonly string[] }>) => {
              e.stopPropagation();
              this.handleSignalsChange(e.detail.value);
            }}
          ></sbus-signal-multi-picker>

          ${this.renderLengthControl(cur)}
        </div>
        ${
          cur.signalTypes.includes('power-ac') || (cur.midTaps?.length ?? 0) > 0
            ? renderMidTapsEditor({
                midTaps: cur.midTaps ?? [],
                connectorTypes: this.connectorTypes,
                unitSystem: this.unitSystem,
                readonly: false,
                onChange: (nextTaps) =>
                  this.emitChange({
                    ...cur,
                    midTaps: nextTaps.length > 0 ? nextTaps : undefined,
                  }),
              })
            : nothing
        }
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sbus-interconnect-editor': SbusInterconnectEditor;
  }
}
