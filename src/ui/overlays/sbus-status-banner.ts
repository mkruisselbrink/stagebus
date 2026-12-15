// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Shared full-width status banner component (`<sbus-status-banner>`) and CSS stylesheet. */

import { LitElement, css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { sbusControlsCss } from '../styles/controls.css.js';
import { sbusTokensCss } from '../styles/tokens.css.js';

/** Visual severity tone for `<sbus-status-banner>`. */
export type StatusBannerTone = 'warning' | 'danger' | 'info';

/** Shared `.sbus-status-banner` styles with tone variants and `@media print` suppression. */
export const sbusStatusBannerCss = css`
  .sbus-status-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 14px;
    border-bottom: 1px solid var(--_sbus-info);
    background: var(--_sbus-info-bg);
    color: var(--_sbus-info);
    font-size: 12px;
    font-weight: 500;
  }

  .sbus-status-banner--warning {
    border-bottom-color: var(--_sbus-warning);
    background: var(--_sbus-warning-bg);
    color: var(--_sbus-warning);
  }

  .sbus-status-banner--danger {
    border-bottom-color: var(--_sbus-danger);
    background: var(--_sbus-danger-bg);
    color: var(--_sbus-danger-text);
  }

  .sbus-status-banner--info {
    border-bottom-color: var(--_sbus-info);
    background: var(--_sbus-info-bg);
    color: var(--_sbus-info);
  }

  .sbus-status-banner-content {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    flex: 1;
  }

  .sbus-status-banner-actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  @media print {
    :host,
    .sbus-status-banner {
      display: none !important;
    }
  }
`;

/**
 * Full-width status/alert banner (`<sbus-status-banner tone="warning|danger|info">`)
 * using `role="alert"` for danger tones and `role="status"` for warning/info tones,
 * with a right-side `actions` slot and automatic `@media print` suppression.
 */
@customElement('sbus-status-banner')
export class SbusStatusBanner extends LitElement {
  static styles = [sbusTokensCss, sbusControlsCss, sbusStatusBannerCss];

  @property({ type: Boolean })
  public open = true;

  @property({ type: String, reflect: true })
  public tone: StatusBannerTone = 'info';

  @property({ type: String })
  public message = '';

  protected render() {
    if (!this.open) return nothing;
    const isDanger = this.tone === 'danger';
    return html`
      <div
        class="sbus-status-banner sbus-status-banner--${this.tone}"
        role=${isDanger ? 'alert' : 'status'}
        aria-live=${isDanger ? 'assertive' : 'polite'}
      >
        <div class="sbus-status-banner-content">
          ${this.message ? html`<span>${this.message}</span>` : nothing}
          <slot></slot>
        </div>
        <div class="sbus-status-banner-actions">
          <slot name="actions"></slot>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sbus-status-banner': SbusStatusBanner;
  }
}
