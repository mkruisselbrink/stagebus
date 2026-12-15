// Copyright (C) 2026 WebSoundTools Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable entity tree section renderer and `<sbus-entity-tree>` Lit component for
 * selectable, toggleable source and measurement lists.
 */

import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { sbusControlsCss } from '../styles/controls.css.js';
import { sbusPanelsCss } from '../styles/panels.css.js';
import { sbusTokensCss } from '../styles/tokens.css.js';

/** Configuration for an entity row's inline checkbox or button toggle control. */
export interface EntityTreeToggleConfig {
  readonly kind: 'checkbox' | 'button';
  readonly active: boolean;
  readonly activeLabel?: string;
  readonly inactiveLabel?: string;
  readonly dangerWhenInactive?: boolean;
  readonly ariaLabel?: string;
  readonly onToggle: (nextActive: boolean) => void;
}

/** Display and interaction descriptor for a single row in `renderEntityTreeSection`. */
export interface EntityTreeRowItem {
  readonly id: string;
  readonly title: string;
  readonly selected: boolean;
  readonly color?: string;
  readonly badge?: string;
  readonly testId?: string;
  readonly toggle?: EntityTreeToggleConfig;
  readonly onSelect: () => void;
}

/** Props for rendering a titled section of selectable entity rows. */
export interface EntityTreeSectionProps {
  readonly title?: string;
  readonly headerActions?: TemplateResult | typeof nothing;
  readonly listTestId?: string;
  readonly items: readonly EntityTreeRowItem[];
}

/** Renders a titled section header and selectable list of entity rows. */
export function renderEntityTreeSection(props: EntityTreeSectionProps): TemplateResult {
  return html`
    <div class="sbus-tree-section">
      ${
        props.title || props.headerActions
          ? html`
              <div class="sbus-tree-header">
                <span>${props.title ?? ''}</span>
                ${
                  props.headerActions
                    ? html`<div class="sbus-tree-actions">${props.headerActions}</div>`
                    : nothing
                }
              </div>
            `
          : nothing
      }

      <div class="sbus-tree-list" data-testid=${props.listTestId ?? nothing}>
        ${props.items.map((item) => {
          const toggleLabel = item.toggle?.active
            ? (item.toggle.activeLabel ?? 'On')
            : (item.toggle?.inactiveLabel ?? 'Off');

          return html`
            <div
              class="sbus-tree-row"
              data-testid=${item.testId ?? nothing}
              data-selected=${String(item.selected)}
              @click=${(ev: MouseEvent) => {
                if (ev.target === ev.currentTarget) item.onSelect();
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
                          item.toggle?.onToggle((ev.target as HTMLInputElement).checked)}
                      />
                    `
                  : nothing
              }

              <button
                type="button"
                class="sbus-tree-row-select"
                aria-pressed=${String(item.selected)}
                @click=${item.onSelect}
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
                          item.toggle?.onToggle(!item.toggle.active);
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
    </div>
  `;
}

@customElement('sbus-entity-tree')
/** Lit custom element rendering one or more `EntityTreeSectionProps` lists. */
export class SbusEntityTree extends LitElement {
  static styles = [sbusTokensCss, sbusControlsCss, sbusPanelsCss];

  @property({ attribute: false })
  public sections: readonly EntityTreeSectionProps[] = [];

  protected render() {
    return html`${this.sections.map((s) => renderEntityTreeSection(s))}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sbus-entity-tree': SbusEntityTree;
  }
}
