// Copyright (C) 2026 WebSoundTools Contributors
// SPDX-License-Identifier: MIT

/** Shared `<sbus-toast>` top-layer notification banner component. */

import { LitElement, css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { sbusControlsCss } from '../styles/controls.css.js';
import { sbusTokensCss } from '../styles/tokens.css.js';
import { getTopOpenModal, type SbusToastVariant } from './sbus-modal.js';

@customElement('sbus-toast')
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

  @state()
  private announcedMessage = '';

  private dismissTimer: ReturnType<typeof setTimeout> | null = null;
  private announceRaf: number | null = null;
  private modalDeferRaf: number | null = null;
  private paused = false;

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
    this.clearTimer();
    this.clearAnnounceRaf();
    this.clearModalDeferRaf();
    this.paused = false;
  }

  private supportsAriaNotify(): boolean {
    if (typeof document === 'undefined') return false;
    const doc = document as Document & {
      ariaNotify?: (text: string, opts?: { priority?: 'high' | 'normal' }) => void;
    };
    return typeof doc.ariaNotify === 'function';
  }

  protected updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (
      changed.has('message') ||
      changed.has('seq') ||
      changed.has('variant') ||
      changed.has('durationMs')
    ) {
      this.clearTimer();
      this.clearAnnounceRaf();
      this.clearModalDeferRaf();

      if (!this.message) {
        this.announcedMessage = '';
        this.paused = false;
        this.syncPopoverVisibility(false);
        return;
      }

      const openModal = getTopOpenModal();
      if (openModal) {
        const pendingMsg = this.message;
        const pendingVariant = this.variant;
        const pendingSeq = this.seq;
        const pendingDuration = this.durationMs;
        this.syncPopoverVisibility(false);
        const routeToModal = () => {
          this.modalDeferRaf = null;
          if (this.message !== pendingMsg || this.seq !== pendingSeq) return;
          const activeModal = getTopOpenModal();
          if (activeModal) {
            activeModal.showInlineToast(pendingMsg, pendingVariant, pendingDuration);
            this.handleDismiss();
          } else {
            this.syncPopoverVisibility(true);
            this.announceMessage();
            this.scheduleDismiss();
          }
        };
        if (typeof requestAnimationFrame === 'function') {
          this.modalDeferRaf = requestAnimationFrame(routeToModal);
        } else {
          routeToModal();
        }
        return;
      }

      this.syncPopoverVisibility(true);
      this.announceMessage();
      this.scheduleDismiss();
    }
  }

  private clearTimer(): void {
    if (this.dismissTimer !== null) {
      clearTimeout(this.dismissTimer);
      this.dismissTimer = null;
    }
  }

  private clearAnnounceRaf(): void {
    if (this.announceRaf !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.announceRaf);
      this.announceRaf = null;
    }
  }

  private clearModalDeferRaf(): void {
    if (this.modalDeferRaf !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.modalDeferRaf);
      this.modalDeferRaf = null;
    }
  }

  private scheduleDismiss(): void {
    this.clearTimer();
    if (!this.message || this.paused || this.durationMs <= 0) return;
    this.dismissTimer = setTimeout(() => {
      this.handleDismiss();
    }, this.durationMs);
  }

  private announceMessage(): void {
    const doc =
      typeof document !== 'undefined'
        ? (document as Document & {
            ariaNotify?: (text: string, opts?: { priority?: 'high' | 'normal' }) => void;
          })
        : null;
    if (doc && typeof doc.ariaNotify === 'function') {
      this.announcedMessage = this.message;
      doc.ariaNotify(this.message, { priority: this.variant === 'error' ? 'high' : 'normal' });
      return;
    }
    const nextMsg = this.message;
    if (typeof requestAnimationFrame === 'function') {
      this.announcedMessage = '';
      this.announceRaf = requestAnimationFrame(() => {
        this.announceRaf = null;
        if (this.message === nextMsg) {
          this.announcedMessage = nextMsg;
        }
      });
    } else {
      this.announcedMessage = nextMsg;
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
    this.clearTimer();
    this.clearAnnounceRaf();
    this.clearModalDeferRaf();
    this.paused = false;
    this.message = '';
    this.announcedMessage = '';
    this.syncPopoverVisibility(false);
    this.dispatchEvent(new CustomEvent('dismiss-toast', { bubbles: true, composed: true }));
  };

  protected render() {
    if (!this.message) return nothing;
    const isError = this.variant === 'error';
    const useDomLive = !this.supportsAriaNotify();
    const visibleText = useDomLive ? this.announcedMessage : this.message;

    return html`
      <div
        class="banner ${this.variant}"
        role="region"
        aria-label="Notifications"
        @mouseenter=${() => {
          this.paused = true;
          this.clearTimer();
        }}
        @mouseleave=${() => {
          this.paused = false;
          this.scheduleDismiss();
        }}
        @focusin=${() => {
          this.paused = true;
          this.clearTimer();
        }}
        @focusout=${() => {
          this.paused = false;
          this.scheduleDismiss();
        }}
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
