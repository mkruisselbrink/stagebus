// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable `<sbus-entity-tree>` Lit custom element for selectable, toggleable
 * source and measurement entity lists.
 */

import { LitElement, css, html, nothing, type TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import { sbusControlsCss } from '../styles/controls.css.js';
import { sbusPanelsCss } from '../styles/panels.css.js';
import { sbusTokensCss } from '../styles/tokens.css.js';

/** Display model for an entity row's inline checkbox or button toggle control. */
export interface EntityTreeToggleModel {
  readonly kind: 'checkbox' | 'button';
  readonly active: boolean;
  readonly activeLabel?: string;
  readonly inactiveLabel?: string;
  readonly dangerWhenInactive?: boolean;
  readonly ariaLabel?: string;
}

/** Display descriptor for a single row rendered inside `<sbus-entity-tree>`. */
export interface EntityTreeItem {
  readonly id: string;
  readonly title: string;
  readonly selected: boolean;
  readonly color?: string;
  readonly badge?: string;
  readonly testId?: string;
  readonly toggle?: EntityTreeToggleModel;
}

/** Section descriptor when rendering multiple grouped lists in `<sbus-entity-tree>`. */
export interface EntityTreeSectionModel {
  readonly id?: string;
  readonly title?: string;
  readonly listTestId?: string;
  readonly items: readonly EntityTreeItem[];
}

/** Detail payload emitted by `<sbus-entity-tree>` on `entity-select`. */
export interface EntitySelectEventDetail {
  readonly id: string;
  readonly sectionId?: string;
}

/** Detail payload emitted by `<sbus-entity-tree>` on `entity-toggle`. */
export interface EntityToggleEventDetail {
  readonly id: string;
  readonly active: boolean;
  readonly sectionId?: string;
}

/**
 * Lit custom element rendering one or more selectable, toggleable entity lists.
 *
 * @fires entity-select - Dispatched when an entity row is selected (`EntitySelectEventDetail`).
 * @fires entity-toggle - Dispatched when an entity row toggle changes (`EntityToggleEventDetail`).
 */
export class SbusEntityTree extends LitElement {
  static styles = [
    sbusTokensCss,
    sbusControlsCss,
    sbusPanelsCss,
    css`
      .sbus-tree-header[hidden] {
        display: none;
      }

      .sbus-tree-actions,
      ::slotted([slot='header-actions']) {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-wrap: wrap;
      }
    `,
  ];

  @property({ type: String, attribute: 'section-title' })
  public sectionTitle = '';

  @property({ type: String, attribute: 'section-id' })
  public sectionId = '';

  @property({ type: String, attribute: 'list-test-id' })
  public listTestId = '';

  @property({ attribute: false })
  public items: readonly EntityTreeItem[] = [];

  @property({ attribute: false })
  public sections: readonly EntityTreeSectionModel[] = [];

  @state()
  private hasHeaderActions = false;

  private handleHeaderActionsSlotChange = (ev: Event): void => {
    const slot = ev.currentTarget as HTMLSlotElement;
    this.hasHeaderActions = slot.assignedNodes({ flatten: true }).length > 0;
  };

  private emitSelect(id: string, sectionId?: string): void {
    const detail: EntitySelectEventDetail = sectionId ? { id, sectionId } : { id };
    this.dispatchEvent(
      new CustomEvent<EntitySelectEventDetail>('entity-select', {
        detail,
        bubbles: true,
        composed: true,
      }),
    );
  }

  private emitToggle(id: string, active: boolean, sectionId?: string): void {
    const detail: EntityToggleEventDetail = sectionId ? { id, active, sectionId } : { id, active };
    this.dispatchEvent(
      new CustomEvent<EntityToggleEventDetail>('entity-toggle', {
        detail,
        bubbles: true,
        composed: true,
      }),
    );
  }

  private renderRows(
    items: readonly EntityTreeItem[],
    listTestId: string | undefined,
    sectionId: string | undefined,
  ): TemplateResult {
    return html`
      <div class="sbus-tree-list" data-testid=${listTestId || nothing}>
        ${items.map((item) => {
          const toggleLabel = item.toggle?.active
            ? (item.toggle.activeLabel ?? 'On')
            : (item.toggle?.inactiveLabel ?? 'Off');

          return html`
            <div
              class="sbus-tree-row"
              data-testid=${item.testId ?? nothing}
              data-selected=${String(item.selected)}
              @click=${(ev: MouseEvent) => {
                if (ev.target === ev.currentTarget) this.emitSelect(item.id, sectionId);
              }}
            >
              ${
                item.toggle?.kind === 'checkbox'
                  ? html`
                      <input
                        type="checkbox"
                        name="tree-toggle-${item.id}"
                        aria-label=${item.toggle.ariaLabel ?? `Toggle ${item.title}`}
                        .checked=${item.toggle.active}
                        @click=${(ev: Event) => ev.stopPropagation()}
                        @change=${(ev: Event) =>
                          this.emitToggle(
                            item.id,
                            (ev.target as HTMLInputElement).checked,
                            sectionId,
                          )}
                      />
                    `
                  : nothing
              }

              <button
                type="button"
                class="sbus-tree-row-select"
                aria-pressed=${String(item.selected)}
                @click=${() => this.emitSelect(item.id, sectionId)}
              >
                ${
                  item.color
                    ? html`<span
                        class="sbus-swatch"
                        aria-hidden="true"
                        style="background:${item.color}"
                      ></span>`
                    : nothing
                }
                <span class="sbus-tree-row-title">${item.title}</span>
                ${item.badge ? html`<span class="sbus-badge">${item.badge}</span>` : nothing}
              </button>

              ${
                item.toggle?.kind === 'button'
                  ? html`
                      <button
                        type="button"
                        class="sbus-btn sbus-btn-xs sbus-tree-toggle-btn ${
                          !item.toggle.active && item.toggle.dangerWhenInactive
                            ? 'sbus-btn-danger'
                            : ''
                        }"
                        aria-pressed=${String(item.toggle.active)}
                        aria-label=${item.toggle.ariaLabel ?? nothing}
                        @click=${(ev: Event) => {
                          ev.stopPropagation();
                          this.emitToggle(item.id, !item.toggle!.active, sectionId);
                        }}
                      >
                        ${toggleLabel}${
                          item.toggle.ariaLabel
                            ? nothing
                            : html`<span class="sbus-sr-only"> (${item.title})</span>`
                        }
                      </button>
                    `
                  : nothing
              }
            </div>
          `;
        })}
      </div>
    `;
  }

  protected render() {
    if (this.sections.length > 0) {
      return html`
        ${this.sections.map(
          (section) => html`
            <div class="sbus-tree-section">
              ${
                section.title
                  ? html`<div class="sbus-tree-header"><span>${section.title}</span></div>`
                  : nothing
              }
              ${this.renderRows(section.items, section.listTestId, section.id)}
            </div>
          `,
        )}
      `;
    }

    const sectionId = this.sectionId || undefined;
    return html`
      <div class="sbus-tree-section">
        <div class="sbus-tree-header" ?hidden=${!this.sectionTitle && !this.hasHeaderActions}>
          <span>${this.sectionTitle}</span>
          <div class="sbus-tree-actions">
            <slot name="header-actions" @slotchange=${this.handleHeaderActionsSlotChange}></slot>
          </div>
        </div>
        ${this.renderRows(this.items, this.listTestId || undefined, sectionId)}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sbus-entity-tree': SbusEntityTree;
  }
}
