// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Shared `<sbus-toast>` top-layer notification banner component. */

import { LitElement, css, html, nothing, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { supportsAriaNotify, type SbusToastVariant } from '../controllers/announce.js';
import { ToastController } from '../controllers/toast-controller.js';
import { sbusControlsCss } from '../styles/controls.css.js';
import { sbusTokensCss } from '../styles/tokens.css.js';
import { getTopOpenModal } from './modal-stack.js';

/**
 * Top-layer non-modal status toast (`popover="manual"`) with `info`/`success`/`error` variants,
 * optional auto-dismiss with hover/focus pause, `document.ariaNotify` + live-region fallback,
 * responsive mobile positioning, `@media print` suppression, and automatic routing into the
 * topmost open `<sbus-modal>` when a modal is active.
 */
export class SbusToast extends LitElement {
  static styles = [
    sbusTokensCss,
    sbusControlsCss,
    css`
      :host {
        position: fixed;
        inset: auto var(--sbus-toast-right, 16px) 14px auto;
        margin: 0;
        padding: 0;
        border: 0;
        background: transparent;
        z-index: 95;
      }

      :host([popover]:is(:popover-open, .\\:popover-open)) {
        display: block;
      }

      @media (max-width: 720px) {
        :host {
          inset: auto auto calc(1rem + env(safe-area-inset-bottom, 0px)) 50%;
          transform: translateX(-50%);
        }
      }

      @media print {
        :host {
          display: none !important;
        }
      }

      .banner {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        max-width: min(440px, calc(100vw - 28px));
        background: var(--_sbus-bg-header);
        border: 1px solid var(--_sbus-accent-bright);
        color: var(--_sbus-text-primary);
        padding: 6px 10px 6px 12px;
        border-radius: var(--_sbus-radius-md, 6px);
        font-size: 11.5px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
      }

      .banner.error {
        border-color: var(--_sbus-danger);
        background: var(--_sbus-danger-bg);
        color: var(--_sbus-danger-text);
      }

      .banner.success {
        border-color: var(--_sbus-success);
        background: var(--_sbus-success-bg);
        color: var(--_sbus-success);
      }

      .dismiss-btn {
        background: transparent;
        border: 1px solid transparent;
        border-radius: var(--_sbus-radius-sm, 4px);
        color: var(--_sbus-text-muted);
        font: inherit;
        font-size: 12px;
        line-height: 1;
        padding: 2px 5px;
        cursor: pointer;
      }

      @media (hover: hover) {
        .dismiss-btn:hover {
          color: var(--_sbus-text-primary);
          border-color: var(--_sbus-border-strong);
        }
      }
    `,
  ];

  @property({ type: String })
  public message = '';

  @property({ type: String })
  public variant: SbusToastVariant = 'info';

  @property({ type: Number })
  public seq = 0;

  @property({ type: Number, attribute: 'duration-ms' })
  public durationMs = 0;

  private readonly toast = new ToastController(this, {
    onAutoDismiss: () => this.handleDismiss(),
  });
  private modalDeferRaf: number | null = null;

  public override connectedCallback(): void {
    super.connectedCallback();
    if (
      !this.hasAttribute('popover') &&
      typeof HTMLElement !== 'undefined' &&
      'popover' in HTMLElement.prototype
    ) {
      this.setAttribute('popover', 'manual');
    }
    this.syncPopoverVisibility(Boolean(this.message));
  }

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.clearModalDeferRaf();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    if (
      changed.has('message') ||
      changed.has('seq') ||
      changed.has('variant') ||
      changed.has('durationMs')
    ) {
      this.clearModalDeferRaf();

      if (!this.message) {
        this.toast.clear();
        return;
      }

      if (getTopOpenModal()) {
        const pendingMsg = this.message;
        const pendingVariant = this.variant;
        const pendingSeq = this.seq;
        const pendingDuration = this.durationMs;
        this.toast.clear();
        const routeToModal = () => {
          this.modalDeferRaf = null;
          if (this.message !== pendingMsg || this.seq !== pendingSeq) return;
          const activeModal = getTopOpenModal();
          if (activeModal) {
            activeModal.showInlineToast(pendingMsg, pendingVariant, pendingDuration);
            this.handleDismiss();
          } else {
            this.syncPopoverVisibility(true);
            this.toast.show(pendingMsg, pendingVariant, pendingDuration);
          }
        };
        if (typeof requestAnimationFrame === 'function') {
          this.modalDeferRaf = requestAnimationFrame(routeToModal);
        } else {
          routeToModal();
        }
        return;
      }

      this.toast.show(this.message, this.variant, this.durationMs);
    }
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (
      changed.has('message') ||
      changed.has('seq') ||
      changed.has('variant') ||
      changed.has('durationMs')
    ) {
      this.syncPopoverVisibility(Boolean(this.message) && this.modalDeferRaf === null);
    }
  }

  private clearModalDeferRaf(): void {
    if (this.modalDeferRaf !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.modalDeferRaf);
      this.modalDeferRaf = null;
    }
  }

  private syncPopoverVisibility(show: boolean): void {
    const host = this as HTMLElement & {
      showPopover?: () => void;
      hidePopover?: () => void;
    };
    if (typeof host.showPopover !== 'function' || !this.isConnected) return;
    try {
      if (show && this.message) {
        host.showPopover();
      } else {
        host.hidePopover?.();
      }
    } catch {
      // Ignore InvalidStateError if already open/closed
    }
  }

  private handleDismiss = (): void => {
    this.clearModalDeferRaf();
    this.toast.clear();
    this.message = '';
    this.syncPopoverVisibility(false);
    this.dispatchEvent(new CustomEvent('dismiss-toast', { bubbles: true, composed: true }));
  };

  protected render() {
    if (!this.message) return nothing;
    const isError = this.variant === 'error';
    const useDomLive = !supportsAriaNotify();
    const visibleText = useDomLive ? this.toast.announcedMessage : this.message;

    return html`
      <div
        class="banner ${this.variant}"
        role="region"
        aria-label="Notifications"
        @mouseenter=${() => this.toast.pause()}
        @mouseleave=${() => this.toast.resume()}
        @focusin=${() => this.toast.pause()}
        @focusout=${() => this.toast.resume()}
      >
        ${
          useDomLive
            ? html`<span
                role=${isError ? 'alert' : 'status'}
                aria-live=${isError ? 'assertive' : 'polite'}
                aria-atomic="true"
                >${visibleText}</span
              >`
            : html`<span>${visibleText}</span>`
        }
        <button
          type="button"
          class="dismiss-btn"
          aria-label="Close notification"
          @click=${this.handleDismiss}
        >
          ×
        </button>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sbus-toast': SbusToast;
  }
}
