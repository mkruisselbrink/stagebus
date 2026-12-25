// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable single-control searchable multi-select connector picker
 * (`<sbus-connector-multi-picker>`) using a top-layer `popover="manual"` listbox
 * grouped by connector family with removable selected chips.
 */

import { html, nothing } from 'lit';
import { property } from 'lit/decorators.js';
import { DEFAULT_CONNECTOR_TYPES } from '../interconnect/defaults.js';
import type { ConnectorTypeRecord } from '../interconnect/types.js';
import { sbusComboboxCss } from '../ui/controls/sbus-combobox.css.js';
import { SbusMultiComboboxBase } from '../ui/controls/sbus-multi-combobox.js';
import { sbusControlsCss } from '../ui/styles/controls.css.js';
import { sbusTokensCss } from '../ui/styles/tokens.css.js';
import { sbusConnectorMultiPickerCss } from './sbus-connector-multi-picker.css.js';
import { renderConnectorIconSvg } from './connector-icons.js';

function clusterByGroup<T>(items: readonly T[], getGroup: (item: T) => string): readonly T[] {
  const byGroup = new Map<string, T[]>();
  for (const item of items) {
    const group = getGroup(item);
    let bucket = byGroup.get(group);
    if (!bucket) {
      bucket = [];
      byGroup.set(group, bucket);
    }
    bucket.push(item);
  }
  const clustered: T[] = [];
  for (const bucket of byGroup.values()) {
    clustered.push(...bucket);
  }
  return clustered;
}

/**
 * Multi-select connector picker (`<sbus-connector-multi-picker>`).
 *
 * @fires sbus-change - Dispatched when selected connector IDs change (`{ value: readonly string[] }`).
 */
export class SbusConnectorMultiPicker extends SbusMultiComboboxBase<ConnectorTypeRecord> {
  static styles = [sbusTokensCss, sbusControlsCss, sbusComboboxCss, sbusConnectorMultiPickerCss];

  @property({ type: String })
  public label = 'Connectors';

  @property({ type: String, attribute: 'accessible-label' })
  public accessibleLabel = '';

  @property({ attribute: false })
  public connectorTypes: readonly ConnectorTypeRecord[] = DEFAULT_CONNECTOR_TYPES;

  @property({ type: String, attribute: 'exclude-id' })
  public excludeId = '';

  private suppressFocusOpen = false;

  protected override anchorSelector = '.sbus-combo-input';
  protected override listboxSelector = '.sbus-combo-listbox';
  protected override optionIdPrefix = 'sbus-conn-opt-';

  protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
    super.willUpdate(changed);
    if (changed.has('disabled') && this.disabled && this.open) {
      this.closeDropdown();
    }
  }

  protected override openDropdown(): void {
    if (this.disabled) return;
    super.openDropdown();
  }

  protected override getGroupName(rec: ConnectorTypeRecord): string {
    return rec.family;
  }

  protected override getCandidates(): readonly ConnectorTypeRecord[] {
    const q = this.searchQuery.trim().toLowerCase();
    const filtered = this.connectorTypes.filter((c) => {
      if (c.id === this.excludeId || this.value.includes(c.id)) return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.label.toLowerCase().includes(q) ||
        c.family.toLowerCase().includes(q)
      );
    });
    return clusterByGroup(filtered, (c) => this.getGroupName(c));
  }

  private addId(id: string): void {
    if (this.disabled || !id || this.value.includes(id)) return;
    this.searchQuery = '';
    this.activeIndex = 0;
    this.emitValue([...this.value, id]);
  }

  private removeId(id: string, chipIndex?: number): void {
    if (this.disabled) return;
    const next = this.value.filter((x) => x !== id);
    this.emitValue(next);
    if (chipIndex !== undefined) {
      void this.updateComplete.then(() => {
        const buttons =
          this.renderRoot.querySelectorAll<HTMLButtonElement>('.sbus-conn-chip button');
        if (buttons.length > 0) {
          const targetIdx = Math.min(chipIndex, buttons.length - 1);
          buttons[targetIdx]?.focus();
        } else {
          this.suppressFocusOpen = true;
          this.renderRoot.querySelector<HTMLInputElement>('#sbus-conn-combo')?.focus();
        }
      });
    }
  }

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (this.disabled) return;
    this.handleComboboxKeyDown(e, {
      onAdd: (activeIndex) => {
        const target = this.getCandidates()[activeIndex];
        if (target) this.addId(target.id);
      },
    });
  };

  private renderListboxOptions() {
    const groups = this.getGroupedCandidates();
    let flatIdx = 0;

    return html`
      ${groups.map(({ group, items }, grpIdx) => {
        return html`
          <div role="group" aria-labelledby="sbus-conn-fam-${grpIdx}">
            <div id="sbus-conn-fam-${grpIdx}" class="sbus-combo-group" role="presentation">
              ${group}
            </div>
            ${items.map((rec) => {
              const idx = flatIdx++;
              return html`
                <div
                  id="sbus-conn-opt-${idx}"
                  role="option"
                  class="sbus-combo-option ${this.activeIndex === idx ? 'active' : ''}"
                  aria-selected="false"
                  @mousedown=${(e: MouseEvent) => {
                    if (e.button !== 0) return;
                    e.preventDefault();
                    this.addId(rec.id);
                  }}
                >
                  <span class="sbus-combo-opt-main">
                    ${renderConnectorIconSvg(rec.id, {
                      size: 24,
                      gender: rec.gender,
                      family: rec.family,
                    })}
                    <span class="sbus-combo-opt-label">${rec.label}</span>
                  </span>
                  <span class="sbus-combo-sub sbus-conn-mono">${rec.id}</span>
                </div>
              `;
            })}
          </div>
        `;
      })}
      ${
        flatIdx === 0
          ? html`<div class="sbus-combo-empty" role="option" aria-disabled="true">
              No matching connectors
            </div>`
          : nothing
      }
    `;
  }

  protected override render() {
    const byId = new Map(this.connectorTypes.map((c) => [c.id, c]));
    const candidates = this.getCandidates();
    const controlLabel = this.label || this.accessibleLabel || 'Connectors';
    const activeDescendant =
      this.open &&
      candidates.length > 0 &&
      this.activeIndex >= 0 &&
      this.activeIndex < candidates.length
        ? `sbus-conn-opt-${this.activeIndex}`
        : '';

    return html`
      <div class="sbus-conn-wrap">
        ${
          this.label
            ? html`<label class="sbus-combo-label" for="sbus-conn-combo">${this.label}</label>`
            : nothing
        }
        ${
          this.value.length > 0
            ? html`
                <div class="sbus-conn-chips">
                  ${this.value.map((id, chipIdx) => {
                    const rec = byId.get(id);
                    return html`
                      <span class="sbus-conn-chip">
                        ${renderConnectorIconSvg(id, {
                          size: 20,
                          gender: rec?.gender,
                          family: rec?.family,
                        })}
                        <span class="sbus-conn-mono">${rec ? `${rec.label} (${id})` : id}</span>
                        <button
                          type="button"
                          aria-label="Remove ${id}"
                          ?disabled=${this.disabled}
                          @click=${() => this.removeId(id, chipIdx)}
                        >
                          ×
                        </button>
                      </span>
                    `;
                  })}
                </div>
              `
            : html`<span class="sbus-conn-empty">None selected</span>`
        }
        <div class="sbus-combo-control">
          <input
            id="sbus-conn-combo"
            class="sbus-combo-input"
            type="text"
            role="combobox"
            autocomplete="off"
            aria-autocomplete="list"
            aria-expanded=${this.open ? 'true' : 'false'}
            aria-controls="sbus-conn-listbox"
            aria-activedescendant=${activeDescendant}
            aria-label=${this.accessibleLabel || `Add to ${controlLabel}`}
            placeholder="+ Search &amp; add connector…"
            ?disabled=${this.disabled}
            .value=${this.searchQuery}
            @focus=${() => {
              if (this.disabled) return;
              if (this.suppressFocusOpen) {
                this.suppressFocusOpen = false;
                return;
              }
              this.openDropdown();
            }}
            @click=${() => {
              if (!this.disabled && !this.open) this.openDropdown();
            }}
            @input=${(e: Event) => {
              if (this.disabled) return;
              this.searchQuery = (e.target as HTMLInputElement).value;
              this.activeIndex = 0;
              if (!this.open) this.openDropdown();
              else this.positionListbox();
            }}
            @keydown=${this.handleKeyDown}
          />
          <div class="sbus-combo-actions">
            <button
              type="button"
              class="sbus-combo-icon-btn"
              tabindex="-1"
              aria-label="Toggle connectors"
              ?disabled=${this.disabled}
              @mousedown=${(e: Event) => e.preventDefault()}
              @click=${() => {
                if (this.disabled) return;
                if (this.open) this.closeDropdown();
                else {
                  this.renderRoot.querySelector<HTMLInputElement>('#sbus-conn-combo')?.focus();
                  this.openDropdown();
                }
              }}
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 12 12"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M3 4.5L6 7.5L9 4.5" />
              </svg>
            </button>
          </div>
        </div>
        <div
          id="sbus-conn-listbox"
          popover="manual"
          role="listbox"
          class="sbus-combo-listbox ${this.open ? 'open' : ''}"
          aria-label=${controlLabel}
        >
          ${this.open ? this.renderListboxOptions() : nothing}
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sbus-connector-multi-picker': SbusConnectorMultiPicker;
  }
}
