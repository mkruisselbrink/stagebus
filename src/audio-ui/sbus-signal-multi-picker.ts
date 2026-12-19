// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable compact single-row multi-select Signal Type token combobox
 * (`<sbus-signal-multi-picker>`) using a top-layer `popover="manual"` grouped
 * listbox with inline removable tokens and keyboard navigation.
 */

import { html, nothing } from 'lit';
import { property } from 'lit/decorators.js';
import { DEFAULT_SIGNAL_TYPES } from '../interconnect/default-signal-types.js';
import type { SignalTypeRecord } from '../interconnect/types.js';
import { sbusComboboxCss } from '../ui/controls/sbus-combobox.css.js';
import { SbusMultiComboboxBase } from '../ui/controls/sbus-multi-combobox.js';
import { sbusControlsCss } from '../ui/styles/controls.css.js';
import { sbusTokensCss } from '../ui/styles/tokens.css.js';
import { sbusSignalMultiPickerCss } from './sbus-signal-multi-picker.css.js';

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
 * Multi-select searchable Signal Type token combobox (`<sbus-signal-multi-picker>`).
 *
 * @fires sbus-change - Dispatched when selected signal type IDs change (`{ value: readonly string[] }`).
 */
export class SbusSignalMultiPicker extends SbusMultiComboboxBase<SignalTypeRecord> {
  static styles = [sbusTokensCss, sbusControlsCss, sbusComboboxCss, sbusSignalMultiPickerCss];

  @property({ type: String })
  public label = 'Signal Types';

  @property({ type: String, attribute: 'accessible-label' })
  public accessibleLabel = '';

  @property({ type: String })
  public placeholder = 'Select signal type…';

  @property({ type: String, attribute: 'add-placeholder' })
  public addPlaceholder = 'Add…';

  @property({ attribute: false })
  public signalTypes: readonly SignalTypeRecord[] = DEFAULT_SIGNAL_TYPES;

  @property({ attribute: false })
  public allSignalTypes?: readonly SignalTypeRecord[];

  protected override anchorSelector = '.sbus-token-box';
  protected override listboxSelector = '.sbus-combo-listbox';
  protected override optionIdPrefix = 'sbus-sig-opt-';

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

  protected override getGroupName(rec: SignalTypeRecord): string {
    return rec.groupName;
  }

  protected override getCandidates(): readonly SignalTypeRecord[] {
    const q = this.searchQuery.trim().toLowerCase();
    const filtered = this.signalTypes.filter((st) => {
      if (this.value.includes(st.id)) return false;
      if (!q) return true;
      return (
        st.label.toLowerCase().includes(q) ||
        st.groupName.toLowerCase().includes(q) ||
        st.id.toLowerCase().includes(q) ||
        st.notes.toLowerCase().includes(q)
      );
    });
    return clusterByGroup(filtered, (st) => this.getGroupName(st));
  }

  private addId(id: string): void {
    if (this.disabled || !id || this.value.includes(id)) return;
    const next = [...this.value, id];
    this.searchQuery = '';
    this.activeIndex = 0;
    this.emitValue(next);
    const remaining = this.signalTypes.filter((st) => !next.includes(st.id));
    if (remaining.length === 0) {
      this.closeDropdown();
    }
  }

  private removeId(id: string): void {
    if (this.disabled) return;
    const next = this.value.filter((x) => x !== id);
    this.activeIndex = 0;
    this.emitValue(next);
  }

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (this.disabled) return;
    this.handleComboboxKeyDown(e, {
      onAdd: (activeIndex) => {
        const target = this.getCandidates()[activeIndex];
        if (target) this.addId(target.id);
      },
      onBackspaceRemove: () => {
        const last = this.value[this.value.length - 1];
        if (last) this.removeId(last);
      },
    });
  };

  private renderListboxOptions() {
    const groups = this.getGroupedCandidates();
    let flatIdx = 0;

    return html`
      ${groups.map(({ group, items }, grpIdx) => {
        const renderedItems = items.map((rec) => {
          const idx = flatIdx++;
          return html`
            <div
              id="sbus-sig-opt-${idx}"
              role="option"
              class="sbus-combo-option ${this.activeIndex === idx ? 'active' : ''}"
              aria-selected="false"
              @mousedown=${(e: MouseEvent) => {
                if (e.button !== 0) return;
                e.preventDefault();
                this.addId(rec.id);
              }}
            >
              <span>${rec.label}</span>
            </div>
          `;
        });
        if (groups.length <= 1) return renderedItems;
        return html`
          <div role="group" aria-labelledby="sbus-sig-grp-${grpIdx}">
            <div id="sbus-sig-grp-${grpIdx}" class="sbus-combo-group" role="presentation">
              ${group}
            </div>
            ${renderedItems}
          </div>
        `;
      })}
      ${
        flatIdx === 0
          ? html`<div class="sbus-combo-empty" role="option" aria-disabled="true">
              ${
                this.searchQuery.trim()
                  ? 'No matching signal types'
                  : 'All compatible signal types selected'
              }
            </div>`
          : nothing
      }
    `;
  }

  protected override render() {
    const lookupSource = this.allSignalTypes ?? this.signalTypes;
    const labelById = new Map<string, string>();
    for (const st of lookupSource) labelById.set(st.id, st.label);
    for (const st of this.signalTypes) labelById.set(st.id, st.label);

    const candidates = this.getCandidates();
    const unselectedTotal = this.signalTypes.filter((st) => !this.value.includes(st.id)).length;
    const inputPlaceholder =
      this.value.length === 0
        ? this.placeholder
        : !this.disabled && unselectedTotal > 0
          ? this.addPlaceholder
          : '';
    const isMinimalInput =
      this.value.length > 0 && unselectedTotal === 0 && this.searchQuery.length === 0;
    const controlLabel = this.label || this.accessibleLabel || 'Signal Types';
    const activeDescendant =
      this.open &&
      candidates.length > 0 &&
      this.activeIndex >= 0 &&
      this.activeIndex < candidates.length
        ? `sbus-sig-opt-${this.activeIndex}`
        : '';

    return html`
      <div class="sbus-sig-field">
        ${
          this.label
            ? html`<label class="sbus-combo-label" for="sbus-sig-token-input">${this.label}</label>`
            : nothing
        }
        <div
          class="sbus-token-box ${this.disabled ? 'disabled' : ''}"
          @click=${() => {
            if (this.disabled) return;
            this.renderRoot.querySelector<HTMLInputElement>('#sbus-sig-token-input')?.focus();
            if (!this.open) this.openDropdown();
          }}
        >
          ${this.value.map((id) => {
            const text = labelById.get(id) ?? id;
            return html`
              <span class="sbus-token">
                <span class="sbus-token-label" title=${text}>${text}</span>
                ${
                  !this.disabled
                    ? html`
                        <button
                          type="button"
                          class="sbus-token-remove"
                          aria-label="Remove ${text}"
                          @mousedown=${(e: Event) => e.preventDefault()}
                          @click=${(e: Event) => {
                            e.stopPropagation();
                            this.removeId(id);
                          }}
                        >
                          ×
                        </button>
                      `
                    : nothing
                }
              </span>
            `;
          })}
          <input
            id="sbus-sig-token-input"
            class="sbus-token-input ${isMinimalInput ? 'minimal' : ''}"
            type="text"
            role="combobox"
            autocomplete="off"
            aria-label=${controlLabel}
            aria-autocomplete="list"
            aria-expanded=${this.open ? 'true' : 'false'}
            aria-controls="sbus-sig-token-listbox"
            aria-activedescendant=${activeDescendant}
            placeholder=${inputPlaceholder}
            ?disabled=${this.disabled}
            .value=${this.searchQuery}
            @focus=${() => {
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
              aria-label="Toggle ${controlLabel}"
              ?disabled=${this.disabled}
              @mousedown=${(e: Event) => e.preventDefault()}
              @click=${(e: Event) => {
                e.stopPropagation();
                if (this.disabled) return;
                if (this.open) this.closeDropdown();
                else {
                  this.renderRoot.querySelector<HTMLInputElement>('#sbus-sig-token-input')?.focus();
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
          id="sbus-sig-token-listbox"
          popover="manual"
          role="listbox"
          aria-multiselectable="true"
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
    'sbus-signal-multi-picker': SbusSignalMultiPicker;
  }
}
