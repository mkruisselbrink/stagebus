// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable Physical I/O Port list & compact inline editor (`<sbus-port-list-editor>`).
 * Stays collapsed until `+ Add Port` or `Edit` is clicked, uses a connector-first
 * flow (picking a Connector auto-populates sensible Signal Types editable in a
 * compact token combobox), and supports numbered channel banks (`Qty > 1` + `Start #`).
 */

import { LitElement, html, nothing } from 'lit';
import { property, state } from 'lit/decorators.js';
import {
  getCompatibleSignalTypesForConnector,
  getDefaultSignalsForPortConnector,
} from '../interconnect/connector-signals.js';
import { DEFAULT_SIGNAL_TYPES } from '../interconnect/default-signal-types.js';
import { DEFAULT_CONNECTOR_TYPES } from '../interconnect/defaults.js';
import { expandPortNames, formatPortLabel, getPortSignals } from '../interconnect/ports.js';
import type { ConnectorTypeRecord, ModelPort, SignalTypeRecord } from '../interconnect/types.js';
import { sbusControlsCss } from '../ui/styles/controls.css.js';
import { sbusPanelsCss } from '../ui/styles/panels.css.js';
import { sbusTokensCss } from '../ui/styles/tokens.css.js';
import { sbusPortListEditorCss } from './sbus-port-list-editor.css.js';
import { renderConnectorIconSvg } from './connector-icons.js';

type EditorMode =
  | { readonly kind: 'closed' }
  | { readonly kind: 'add' }
  | { readonly kind: 'edit'; readonly index: number };

function sameStringList(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((item) => setB.has(item));
}

/**
 * Displays and edits a list of `ModelPort` hardware jacks (`<sbus-port-list-editor>`).
 *
 * @fires sbus-ports-change - Dispatched when ports are added, edited, or removed (`{ ports: readonly ModelPort[] }`).
 */
export class SbusPortListEditor extends LitElement {
  static styles = [sbusTokensCss, sbusControlsCss, sbusPanelsCss, sbusPortListEditorCss];

  @property({ attribute: false })
  public ports: readonly ModelPort[] = [];

  @property({ attribute: false })
  public signalTypes: readonly SignalTypeRecord[] = DEFAULT_SIGNAL_TYPES;

  @property({ attribute: false })
  public connectorTypes: readonly ConnectorTypeRecord[] = DEFAULT_CONNECTOR_TYPES;

  @property({ type: Boolean })
  public editing = false;

  @property({ type: String, attribute: 'empty-text' })
  public emptyText = 'No physical ports declared yet.';

  @state()
  private editorMode: EditorMode = { kind: 'closed' };

  @state()
  private draftDir: 'in' | 'out' | 'bidirectional' = 'in';

  @state()
  private draftConn = '';

  @state()
  private draftSignals: readonly string[] = [];

  @state()
  private draftCount = 1;

  @state()
  private draftLabel = '';

  @state()
  private draftStartNumber = 1;

  private signalsManuallyEdited = false;

  protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
    if (changed.has('editing') && !this.editing && this.editorMode.kind !== 'closed') {
      this.editorMode = { kind: 'closed' };
    }
  }

  private emitPorts(ports: readonly ModelPort[]): void {
    this.dispatchEvent(
      new CustomEvent('sbus-ports-change', {
        detail: { ports },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private openAdd(): void {
    this.editorMode = { kind: 'add' };
    this.draftDir = 'in';
    this.draftConn = '';
    this.draftSignals = [];
    this.signalsManuallyEdited = false;
    this.draftCount = 1;
    this.draftLabel = '';
    this.draftStartNumber = 1;
  }

  private openEdit(index: number): void {
    const p = this.ports[index];
    if (!p) return;
    const sigs = getPortSignals(p);
    const defaults = getDefaultSignalsForPortConnector(p.connector, this.signalTypes);
    this.editorMode = { kind: 'edit', index };
    this.draftDir = p.direction;
    this.draftConn = p.connector;
    this.draftSignals = sigs;
    this.signalsManuallyEdited = sigs.length > 0 && !sameStringList(sigs, defaults);
    this.draftCount = Math.max(1, Math.trunc(p.count));
    this.draftLabel = p.label ?? '';
    this.draftStartNumber = Math.max(1, Math.trunc(p.startNumber ?? 1));
  }

  private closeEditor(): void {
    this.editorMode = { kind: 'closed' };
  }

  private handleConnectorChange(nextConn: string): void {
    if (!nextConn) {
      this.draftConn = '';
      this.draftSignals = [];
      this.signalsManuallyEdited = false;
      return;
    }
    this.draftConn = nextConn;
    if (!this.signalsManuallyEdited) {
      this.draftSignals = getDefaultSignalsForPortConnector(nextConn, this.signalTypes);
      return;
    }
    const compatIds = new Set(
      getCompatibleSignalTypesForConnector(nextConn, this.signalTypes).map((s) => s.id),
    );
    const survived = this.draftSignals.filter((id) => compatIds.has(id));
    if (survived.length > 0) {
      this.draftSignals = survived;
    } else {
      this.draftSignals = getDefaultSignalsForPortConnector(nextConn, this.signalTypes);
      this.signalsManuallyEdited = false;
    }
  }

  private handleSignalsChange(nextSignals: readonly string[]): void {
    this.draftSignals = nextSignals;
    this.signalsManuallyEdited = true;
  }

  private handleRemovePort(index: number): void {
    const next = this.ports.filter((_, i) => i !== index);
    if (this.editorMode.kind === 'edit') {
      if (this.editorMode.index === index) {
        this.editorMode = { kind: 'closed' };
      } else if (this.editorMode.index > index) {
        this.editorMode = { kind: 'edit', index: this.editorMode.index - 1 };
      }
    }
    this.emitPorts(next);
  }

  private handleCommitPort(keepAdding = false): void {
    if (!this.draftConn || this.draftSignals.length === 0) return;
    const trimmedLabel = this.draftLabel.trim();
    const count = Math.max(1, Math.trunc(this.draftCount));
    const startNumber = Math.max(1, Math.trunc(this.draftStartNumber));
    const existing =
      this.editorMode.kind === 'edit' ? this.ports[this.editorMode.index] : undefined;
    const port: ModelPort = {
      ...(existing?.id !== undefined ? { id: existing.id } : {}),
      direction: this.draftDir,
      connector: this.draftConn,
      signal: this.draftSignals[0]!,
      ...(this.draftSignals.length > 1 ? { signals: [...this.draftSignals] } : {}),
      count,
      ...(existing?.phantomPowerRequired !== undefined
        ? { phantomPowerRequired: existing.phantomPowerRequired }
        : {}),
      ...(trimmedLabel ? { label: trimmedLabel } : {}),
      ...(count > 1 && trimmedLabel && startNumber > 1 ? { startNumber } : {}),
    };
    if (this.editorMode.kind === 'edit') {
      const idx = this.editorMode.index;
      this.emitPorts(this.ports.map((item, i) => (i === idx ? port : item)));
      this.editorMode = { kind: 'closed' };
    } else {
      this.emitPorts([...this.ports, port]);
      if (keepAdding) {
        this.draftLabel = '';
        this.draftCount = 1;
        this.draftStartNumber = 1;
      } else {
        this.editorMode = { kind: 'closed' };
      }
    }
  }

  private renderSecondaryPortRow(showBankStart: boolean) {
    return html`
      <div class="sbus-port-row-secondary ${showBankStart ? 'has-start' : ''}">
        <div class="sbus-port-field">
          <label for="sbus-port-qty">Qty</label>
          <input
            id="sbus-port-qty"
            name="portQty"
            class="sbus-port-tabular"
            type="number"
            min="1"
            .value=${String(this.draftCount)}
            @input=${(e: Event) => {
              const parsed = Number((e.target as HTMLInputElement).value);
              if (Number.isFinite(parsed)) {
                this.draftCount = Math.max(1, Math.trunc(parsed) || 1);
              }
            }}
          />
        </div>
        ${
          showBankStart
            ? html`
                <div class="sbus-port-field">
                  <label for="sbus-port-start">Start #</label>
                  <input
                    id="sbus-port-start"
                    name="portStartNumber"
                    class="sbus-port-tabular"
                    type="number"
                    min="1"
                    .value=${String(this.draftStartNumber)}
                    @input=${(e: Event) => {
                      const parsed = Number((e.target as HTMLInputElement).value);
                      if (Number.isFinite(parsed)) {
                        this.draftStartNumber = Math.max(1, Math.trunc(parsed) || 1);
                      }
                    }}
                  />
                </div>
              `
            : nothing
        }
        <div class="sbus-port-field sbus-port-name-field">
          <label for="sbus-port-label">
            ${showBankStart ? 'Port Name / Prefix (optional)' : 'Port Name (optional)'}
          </label>
          <input
            id="sbus-port-label"
            name="portLabel"
            type="text"
            placeholder=${showBankStart ? 'e.g. Aux, Mic In' : 'e.g. Mic Out, Main L'}
            .value=${this.draftLabel}
            @input=${(e: Event) => {
              this.draftLabel = (e.target as HTMLInputElement).value;
            }}
          />
        </div>
      </div>
    `;
  }

  private renderInlineEditor() {
    const isEdit = this.editorMode.kind === 'edit';
    const compatibleSignals = this.draftConn
      ? getCompatibleSignalTypesForConnector(this.draftConn, this.signalTypes, {
          alwaysIncludeIds: this.draftSignals,
        })
      : [];
    const showBankStart = this.draftCount > 1;
    const trimmedLabel = this.draftLabel.trim();
    const bankPreview =
      showBankStart && trimmedLabel
        ? (() => {
            const names = expandPortNames({
              count: this.draftCount,
              label: trimmedLabel,
              startNumber: this.draftStartNumber,
            });
            return names.length <= 4
              ? names.join(', ')
              : `${names[0]}, ${names[1]}, …, ${names[names.length - 1]}`;
          })()
        : '';

    return html`
      <div
        class="sbus-port-editor"
        @keydown=${(e: KeyboardEvent) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            this.closeEditor();
          } else if (
            e.key === 'Enter' &&
            (e.target as HTMLElement | null)?.tagName === 'INPUT' &&
            this.draftConn &&
            this.draftSignals.length > 0
          ) {
            e.preventDefault();
            e.stopPropagation();
            this.handleCommitPort(false);
          }
        }}
      >
        <div class="sbus-port-row-primary">
          <div class="sbus-port-field">
            <label for="sbus-port-dir">Direction</label>
            <select
              id="sbus-port-dir"
              name="portDirection"
              .value=${this.draftDir}
              @change=${(e: Event) => {
                this.draftDir = (e.target as HTMLSelectElement).value as
                  'in' | 'out' | 'bidirectional';
              }}
            >
              <option value="in" ?selected=${this.draftDir === 'in'}>Input</option>
              <option value="out" ?selected=${this.draftDir === 'out'}>Output</option>
              <option value="bidirectional" ?selected=${this.draftDir === 'bidirectional'}>
                Bidirectional
              </option>
            </select>
          </div>
          <sbus-connector-picker
            label="Connector"
            placeholder="Select connector…"
            .allowEmpty=${false}
            .connectorTypes=${this.connectorTypes}
            .value=${this.draftConn}
            @sbus-change=${(e: CustomEvent<{ value: string | null }>) => {
              e.stopPropagation();
              this.handleConnectorChange(e.detail.value ?? '');
            }}
          ></sbus-connector-picker>
          <sbus-signal-multi-picker
            label="Signal Types"
            placeholder=${this.draftConn ? 'Select signal type…' : 'Pick connector first…'}
            ?disabled=${!this.draftConn}
            .signalTypes=${compatibleSignals}
            .allSignalTypes=${this.signalTypes}
            .value=${this.draftSignals}
            @sbus-change=${(e: CustomEvent<{ value: readonly string[] }>) => {
              e.stopPropagation();
              this.handleSignalsChange(e.detail.value);
            }}
          ></sbus-signal-multi-picker>
        </div>

        ${this.renderSecondaryPortRow(showBankStart)}
        ${
          bankPreview
            ? html`<div class="sbus-port-bank-preview">Channels: ${bankPreview}</div>`
            : nothing
        }

        <div class="sbus-port-footer">
          <span class="sbus-port-caption">${isEdit ? 'Edit Port' : 'New Port'}</span>
          <div class="sbus-port-actions">
            <button type="button" class="sbus-btn sbus-btn-xs" @click=${() => this.closeEditor()}>
              Cancel
            </button>
            ${
              !isEdit
                ? html`<button
                    type="button"
                    class="sbus-btn sbus-btn-xs"
                    ?disabled=${!this.draftConn || this.draftSignals.length === 0}
                    @click=${() => this.handleCommitPort(true)}
                  >
                    Add &amp; Next
                  </button>`
                : nothing
            }
            <button
              type="button"
              class="sbus-btn sbus-btn-primary sbus-btn-xs"
              ?disabled=${!this.draftConn || this.draftSignals.length === 0}
              @click=${() => this.handleCommitPort(false)}
            >
              ${isEdit ? 'Save Port' : 'Add Port'}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  protected override render() {
    const connById = new Map(this.connectorTypes.map((c) => [c.id, c]));
    const sigById = new Map(this.signalTypes.map((s) => [s.id, s.label]));

    return html`
      <div class="sbus-port-stack">
        ${this.ports.map((p, idx) => {
          if (this.editing && this.editorMode.kind === 'edit' && this.editorMode.index === idx) {
            return this.renderInlineEditor();
          }
          const sigLabels = getPortSignals(p)
            .map((id) => sigById.get(id) ?? id)
            .join(', ');
          const connRec = connById.get(p.connector);
          const connLabel = connRec?.label ?? p.connector;
          const displayLabel = formatPortLabel(p);
          return html`
            <div class="sbus-port-row">
              <span class="sbus-port-row-main">
                <span class="sbus-badge">
                  ${
                    p.direction === 'in'
                      ? 'Input'
                      : p.direction === 'out'
                        ? 'Output'
                        : 'Bidirectional'
                  }
                </span>
                <strong class="sbus-port-tabular">×${p.count}</strong>
                ${displayLabel ? html`<strong>${displayLabel}</strong><span>·</span>` : nothing}
                <span class="sbus-port-conn">
                  ${renderConnectorIconSvg(p.connector, {
                    size: 22,
                    gender: connRec?.gender,
                    family: connRec?.family,
                  })}
                  <span>${connLabel}</span>
                </span>
                <span class="sbus-port-signals">· ${sigLabels}</span>
              </span>
              ${
                this.editing
                  ? html`
                      <span class="sbus-port-row-actions">
                        <button
                          type="button"
                          class="sbus-btn sbus-btn-xs"
                          aria-label="Edit ${displayLabel ?? connLabel} port"
                          @click=${() => this.openEdit(idx)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          class="sbus-btn sbus-btn-xs"
                          aria-label="Remove ${displayLabel ?? connLabel} port"
                          @click=${() => this.handleRemovePort(idx)}
                        >
                          ✕
                        </button>
                      </span>
                    `
                  : nothing
              }
            </div>
          `;
        })}
        ${
          this.ports.length === 0 && this.editorMode.kind !== 'add'
            ? html`<div class="sbus-port-empty">${this.emptyText}</div>`
            : nothing
        }
        ${this.editing && this.editorMode.kind === 'add' ? this.renderInlineEditor() : nothing}
        ${
          this.editing && this.editorMode.kind !== 'add'
            ? html`
                <div class="sbus-port-add-row">
                  <button type="button" class="sbus-btn sbus-btn-xs" @click=${() => this.openAdd()}>
                    + Add Port
                  </button>
                </div>
              `
            : nothing
        }
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sbus-port-list-editor': SbusPortListEditor;
  }
}
