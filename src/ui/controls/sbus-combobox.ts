// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Single-control ARIA 1.2 searchable combobox base class (`SbusComboboxBase`)
 * using a top-layer `popover="manual"` listbox positioned relative to the input
 * (never clipped by modal `overflow-y: auto`), supporting keyboard navigation,
 * grouped options, clear action, and optional `creatable` items.
 */

import { LitElement, html, nothing } from 'lit';
import { property, state } from 'lit/decorators.js';
import { sbusControlsCss } from '../styles/controls.css.js';
import { sbusTokensCss } from '../styles/tokens.css.js';
import { filterComboboxOptions, type ComboboxOption } from './combobox-filter.js';
import { ComboboxListboxController } from './combobox-listbox-controller.js';
import { sbusComboboxCss } from './sbus-combobox.css.js';

export { filterComboboxOptions, type ComboboxOption };

/**
 * Reusable single-control searchable selector base class extended by domain pickers.
 *
 * @fires sbus-change - Dispatched when an option is selected or cleared (`{ value: string | null }`).
 * @fires sbus-create - Dispatched when a creatable query is submitted (`{ name: string }`).
 */
export abstract class SbusComboboxBase extends LitElement {
  static styles = [sbusTokensCss, sbusControlsCss, sbusComboboxCss];

  @property({ type: String })
  public label = '';

  @property({ type: String, attribute: 'accessible-label' })
  public accessibleLabel = '';

  @property({ type: String })
  public value = '';

  @property({ type: String })
  public placeholder = 'Search or select…';

  @property({ type: Boolean, attribute: 'allow-empty' })
  public allowEmpty = true;

  @property({ type: String, attribute: 'empty-label' })
  public emptyLabel = '— None —';

  @property({ type: Boolean })
  public disabled = false;

  @property({ type: Boolean, reflect: true })
  public compact = false;

  @property({ type: Boolean })
  public creatable = false;

  @property({ type: String, attribute: 'create-prefix' })
  public createPrefix = 'Create';

  @property({ type: String, attribute: 'input-test-id' })
  public inputTestId = '';

  @property({ type: String, attribute: 'option-test-id-prefix' })
  public optionTestIdPrefix = '';

  @property({ type: Boolean, attribute: 'commit-on-dismiss' })
  public commitOnDismiss = false;

  @state()
  protected query = '';

  @state()
  protected editingText = false;

  private suppressFocusOpen = false;

  private readonly listbox = new ComboboxListboxController(this, {
    getAnchorSelector: () => '.sbus-combo-input',
    getListboxSelector: () => '.sbus-combo-listbox',
    getOptionIdPrefix: () => 'sbus-combo-opt-',
    getMinWidth: (rect) => Math.max(rect.width, this.compact ? 270 : 200),
    onOutsidePointerDown: () => this.dismissDropdown(),
  });

  protected get open(): boolean {
    return this.listbox.open;
  }

  protected get activeIndex(): number {
    return this.listbox.activeIndex;
  }

  /** Subclasses implement this to supply the available combobox options. */
  protected abstract getOptions(): readonly ComboboxOption[];

  private formatOption(o: ComboboxOption): string {
    return o.sublabel ? `${o.label} (${o.sublabel})` : o.label;
  }

  /** Formats the inline create option label when `creatable` is enabled. */
  protected formatCreateLabel(query: string): string {
    return `${this.createPrefix} "${query}"`;
  }

  /** Focuses the combobox input without forcing the dropdown open unless `options.open` is `true`. */
  public focusInput(options?: { readonly open?: boolean }): void {
    const inp = this.renderRoot.querySelector<HTMLInputElement>('#sbus-combo-input');
    if (!inp) return;
    if (!options?.open) {
      this.suppressFocusOpen = true;
    }
    inp.focus();
    if (options?.open && !this.open) {
      this.openDropdown();
    }
  }

  /** Returns the options matching the current search query. */
  protected getFilteredOptions(): readonly ComboboxOption[] {
    const all = this.getOptions();
    if (!this.editingText) return all;
    return filterComboboxOptions(all, this.query);
  }

  protected override updated(changed: Map<PropertyKey, unknown>): void {
    super.updated(changed);
    if (this.open) this.listbox.positionListbox();
  }

  protected openDropdown(): void {
    if (this.disabled) return;
    this.listbox.openDropdown();
  }

  protected closeDropdown(): void {
    if (!this.open && !this.editingText) return;
    this.editingText = false;
    this.query = '';
    this.listbox.closeDropdown();
  }

  private selectValue(next: string): void {
    this.value = next;
    this.closeDropdown();
    this.dispatchEvent(
      new CustomEvent('sbus-change', {
        detail: { value: next || null },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private shouldShowEmptyOption(): boolean {
    return this.allowEmpty && !(this.editingText && this.query.trim().length > 0);
  }

  private shouldShowCreateOption(all: readonly ComboboxOption[]): string | null {
    if (!this.creatable || !this.editingText) return null;
    const trimmed = this.query.trim();
    if (!trimmed) return null;
    const lower = trimmed.toLowerCase();
    const exactMatch = all.some((o) => o.label.toLowerCase() === lower);
    return exactMatch ? null : trimmed;
  }

  private emitCreate(name: string): void {
    this.closeDropdown();
    this.dispatchEvent(
      new CustomEvent('sbus-create', {
        detail: { name },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private commitActiveSelection(): boolean {
    const all = this.getOptions();
    const filtered = this.getFilteredOptions();
    const showEmpty = this.shouldShowEmptyOption();
    const createQuery = this.shouldShowCreateOption(all);
    const createIdx = filtered.length + (showEmpty ? 1 : 0);

    if (showEmpty && this.activeIndex === 0) {
      this.selectValue('');
      return true;
    }
    if (createQuery && this.activeIndex === createIdx) {
      this.emitCreate(createQuery);
      return true;
    }
    const opt = filtered[showEmpty ? this.activeIndex - 1 : this.activeIndex];
    if (opt) {
      this.selectValue(opt.id);
      return true;
    }
    return false;
  }

  private dismissDropdown(): void {
    if (this.commitOnDismiss && (this.editingText || this.listbox.hasNavigated)) {
      if (this.commitActiveSelection()) {
        return;
      }
    }
    this.closeDropdown();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const all = this.getOptions();
    const filtered = this.getFilteredOptions();
    const showEmpty = this.shouldShowEmptyOption();
    const createQuery = this.shouldShowCreateOption(all);
    const total = filtered.length + (showEmpty ? 1 : 0) + (createQuery ? 1 : 0);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!this.open) this.openDropdown();
      else this.listbox.moveActive(1, total);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!this.open) this.openDropdown();
      else this.listbox.moveActive(-1, total);
    } else if (e.key === 'Enter' && this.open) {
      if (e.isComposing || e.keyCode === 229) {
        return;
      }
      e.preventDefault();
      this.commitActiveSelection();
    } else if (e.key === 'Escape' && this.open) {
      e.preventDefault();
      e.stopPropagation();
      this.closeDropdown();
    } else if (e.key === 'Tab') {
      this.dismissDropdown();
    }
  }

  protected override render() {
    const all = this.getOptions();
    const selected = all.find((o) => o.id === this.value);
    const displayValue = this.editingText ? this.query : selected ? selected.label : '';
    const fullTitle = selected ? this.formatOption(selected) : '';
    const filtered = this.getFilteredOptions();
    const listId = 'sbus-combo-listbox';
    const hasClear = Boolean(this.allowEmpty && this.value && !this.disabled);
    const showEmpty = this.shouldShowEmptyOption();
    const createQuery = this.shouldShowCreateOption(all);
    const createIdx = filtered.length + (showEmpty ? 1 : 0);
    const totalOpts = createIdx + (createQuery ? 1 : 0);
    const activeDescendant =
      this.open && totalOpts > 0 && this.activeIndex >= 0 && this.activeIndex < totalOpts
        ? `sbus-combo-opt-${this.activeIndex}`
        : '';

    return html`
      <div class="sbus-combo-field">
        ${
          this.label
            ? html`<label class="sbus-combo-label" for="sbus-combo-input">${this.label}</label>`
            : nothing
        }
        <div class="sbus-combo-control">
          <input
            id="sbus-combo-input"
            class="sbus-combo-input ${hasClear ? 'has-clear' : ''}"
            type="text"
            role="combobox"
            autocomplete="off"
            data-testid=${this.inputTestId || nothing}
            data-selected-id=${this.value || ''}
            aria-label=${this.label || this.accessibleLabel || this.placeholder}
            aria-autocomplete="list"
            aria-expanded=${this.open ? 'true' : 'false'}
            aria-controls=${listId}
            aria-activedescendant=${activeDescendant}
            title=${fullTitle}
            placeholder=${this.placeholder}
            ?disabled=${this.disabled}
            .value=${displayValue}
            @focus=${(e: FocusEvent) => {
              this.editingText = false;
              this.query = '';
              if (this.suppressFocusOpen) {
                this.suppressFocusOpen = false;
                return;
              }
              this.openDropdown();
              const inp = e.target as HTMLInputElement;
              if (typeof requestAnimationFrame === 'function') {
                requestAnimationFrame(() => {
                  if (document.activeElement === this || this.shadowRoot?.activeElement === inp) {
                    inp.select();
                  }
                });
              }
            }}
            @click=${() => {
              if (!this.open && !this.disabled) this.openDropdown();
            }}
            @input=${(e: Event) => {
              this.editingText = true;
              this.query = (e.target as HTMLInputElement).value;
              this.listbox.setActiveIndex(0);
              if (!this.open) this.openDropdown();
              else this.listbox.positionListbox();
            }}
            @blur=${(e: FocusEvent) => {
              if (!this.open) return;
              const nextTarget = e.relatedTarget as Node | null;
              if (
                nextTarget &&
                (this.contains(nextTarget) || this.shadowRoot?.contains(nextTarget))
              ) {
                return;
              }
              this.dismissDropdown();
            }}
            @keydown=${this.handleKeyDown}
          />
          <div class="sbus-combo-actions">
            ${
              hasClear
                ? html`<button
                    type="button"
                    class="sbus-combo-icon-btn sbus-combo-clear-btn"
                    aria-label="Clear selection"
                    @mousedown=${(e: Event) => e.preventDefault()}
                    @click=${() => {
                      this.selectValue('');
                      const inp =
                        this.renderRoot.querySelector<HTMLInputElement>('#sbus-combo-input');
                      if (inp && this.shadowRoot?.activeElement !== inp) {
                        this.suppressFocusOpen = true;
                        inp.focus();
                      }
                    }}
                  >
                    ✕
                  </button>`
                : nothing
            }
            <button
              type="button"
              class="sbus-combo-icon-btn"
              tabindex="-1"
              aria-label="Toggle options"
              ?disabled=${this.disabled}
              @mousedown=${(e: Event) => e.preventDefault()}
              @click=${() => {
                if (this.open) this.closeDropdown();
                else {
                  this.renderRoot.querySelector<HTMLInputElement>('#sbus-combo-input')?.focus();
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
          id=${listId}
          popover="manual"
          role="listbox"
          class="sbus-combo-listbox ${this.open ? 'open' : ''}"
          aria-label=${this.label || this.accessibleLabel || 'Options'}
        >
          ${
            this.open
              ? html`
                  ${
                    showEmpty
                      ? html`<div
                          id="sbus-combo-opt-0"
                          role="option"
                          class="sbus-combo-option ${this.activeIndex === 0 ? 'active' : ''}"
                          aria-selected=${!this.value ? 'true' : 'false'}
                          @mousedown=${(e: MouseEvent) => {
                            if (e.button !== 0) return;
                            e.preventDefault();
                            this.selectValue('');
                          }}
                        >
                          <span>${this.emptyLabel}</span>
                        </div>`
                      : nothing
                  }
                  ${filtered.map((o, idx) => {
                    const optionIdx = showEmpty ? idx + 1 : idx;
                    const prevGroup = idx > 0 ? filtered[idx - 1]?.group : undefined;
                    const showGroup = Boolean(o.group && o.group !== prevGroup);
                    return html`
                      ${
                        showGroup
                          ? html`<div class="sbus-combo-group" role="presentation">${o.group}</div>`
                          : nothing
                      }
                      <div
                        id="sbus-combo-opt-${optionIdx}"
                        role="option"
                        class="sbus-combo-option ${this.activeIndex === optionIdx ? 'active' : ''}"
                        data-testid=${
                          this.optionTestIdPrefix ? `${this.optionTestIdPrefix}-${o.id}` : nothing
                        }
                        aria-selected=${o.id === this.value ? 'true' : 'false'}
                        @mousedown=${(e: MouseEvent) => {
                          if (e.button !== 0) return;
                          e.preventDefault();
                          this.selectValue(o.id);
                        }}
                      >
                        <span>${o.label}</span>
                        ${
                          o.sublabel
                            ? html`<span class="sbus-combo-sub">${o.sublabel}</span>`
                            : nothing
                        }
                      </div>
                    `;
                  })}
                  ${
                    createQuery
                      ? html`<div
                          id="sbus-combo-opt-${createIdx}"
                          role="option"
                          class="sbus-combo-option sbus-combo-create ${
                            this.activeIndex === createIdx ? 'active' : ''
                          }"
                          aria-selected="false"
                          @mousedown=${(e: MouseEvent) => {
                            if (e.button !== 0) return;
                            e.preventDefault();
                            this.emitCreate(createQuery);
                          }}
                        >
                          <span>+ ${this.formatCreateLabel(createQuery)}</span>
                        </div>`
                      : nothing
                  }
                  ${
                    filtered.length === 0 && !createQuery
                      ? html`<div class="sbus-combo-empty" role="option" aria-disabled="true">
                          No matching options
                        </div>`
                      : nothing
                  }
                `
              : nothing
          }
        </div>
      </div>
    `;
  }
}
