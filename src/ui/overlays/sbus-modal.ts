// Copyright (C) 2026 WebSoundTools Contributors
// SPDX-License-Identifier: MIT

/** Shared `<sbus-modal>` top-layer `<dialog>` wrapper component with inline toast routing. */

import { LitElement, css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { sbusControlsCss } from '../styles/controls.css.js';
import { sbusTokensCss } from '../styles/tokens.css.js';

/** Visual severity variant shared by `<sbus-toast>` and `<sbus-modal>` inline toasts. */
export type SbusToastVariant = 'info' | 'success' | 'error';

/** Stack of currently open `<sbus-modal>` instances so toasts render inside the topmost `<dialog>`. */
const openModalStack: SbusModal[] = [];

let nextModalTitleId = 0;

/** Valid values for the native `<dialog closedby>` attribute. */
export type SbusModalClosedBy = 'any' | 'closerequest' | 'none';

/** Returns the topmost currently open `<sbus-modal>` instance, if any. */
export function getTopOpenModal(): SbusModal | null {
  for (let i = openModalStack.length - 1; i >= 0; i--) {
    const modal = openModalStack[i];
    if (modal?.isConnected && modal.open) return modal;
  }
  return null;
}

function isPointerOutsideDialogBox(ev: PointerEvent, dialog: HTMLDialogElement): boolean {
  const rect = dialog.getBoundingClientRect();
  return (
    ev.clientX < rect.left ||
    ev.clientX > rect.right ||
    ev.clientY < rect.top ||
    ev.clientY > rect.bottom
  );
}

@customElement('sbus-modal')
/**
 * Native `<dialog>` modal overlay promoted to the browser Top Layer via `.showModal()`.
 *
 * Provides native background `inert` behavior, focus containment, `Esc` / back-gesture
 * dismissal, automatic focus restoration to the invoker, configurable `closedby` light dismiss
 * with a coordinate-bounds `pointerdown` / `pointerup` fallback, `<slot name="footer">`, and
 * an inline toast container so notifications stay visible and non-inert inside the open dialog.
 */
export class SbusModal extends LitElement {
  static styles = [
    sbusTokensCss,
    sbusControlsCss,
    css`
      dialog {
        width: min(var(--sbus-modal-max-width, 580px), 96vw);
        max-height: 88vh;
        max-height: 88dvh;
        margin: auto;
        padding: 0;
        background: var(--_sbus-bg-panel);
        border: 1px solid var(--_sbus-border-strong);
        border-radius: var(--_sbus-radius-lg, 8px);
        overflow: hidden;
        color: var(--_sbus-text-primary);
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.7);
        font-size: 12px;
      }

      dialog[open] {
        display: flex;
        flex-direction: column;
      }

      dialog:modal {
        overscroll-behavior: contain;
      }

      dialog::backdrop {
        overflow: hidden;
        overscroll-behavior: contain;
        background: rgba(3, 6, 12, 0.78);
      }

      .head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 10px 14px;
        background: var(--_sbus-bg-header);
        border-bottom: 1px solid var(--_sbus-border-subtle);
      }

      .head-title {
        margin: 0;
        font-weight: 700;
        font-size: 13px;
      }

      .modal-toast-region {
        padding: 0 14px;
      }

      .modal-toast {
        margin-top: 10px;
        padding: 6px 10px;
        border-radius: var(--_sbus-radius-md, 6px);
        border: 1px solid var(--_sbus-accent-bright);
        background: var(--_sbus-bg-header);
        color: var(--_sbus-text-primary);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 11.5px;
      }

      .modal-toast.error {
        border-color: var(--_sbus-danger);
        background: var(--_sbus-danger-bg);
        color: var(--_sbus-danger-text);
      }

      .modal-toast.success {
        border-color: var(--_sbus-success);
        background: var(--_sbus-success-bg);
        color: var(--_sbus-success);
      }

      .body {
        padding: 12px 14px;
        overflow-y: auto;
        flex: 1;
      }

      .footer {
        display: flex;
        justify-content: flex-end;
        align-items: center;
        gap: 8px;
        padding: 10px 14px;
        background: var(--_sbus-bg-header);
        border-top: 1px solid var(--_sbus-border-subtle);
      }

      .footer[hidden] {
        display: none;
      }

      ::slotted([slot='footer']) {
        display: flex;
        justify-content: flex-end;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
    `,
  ];

  @property({ type: Boolean })
  public open = false;

  @property({ type: String })
  public modalTitle = '';

  @property({ type: String })
  public maxWidth = '580px';

  @property({ type: Boolean })
  public lightDismiss = true;

  @property({ type: String })
  public closedBy?: SbusModalClosedBy;

  @property({ type: Boolean, attribute: 'focus-first-field' })
  public focusFirstField = false;

  @property({ type: String })
  public dialogTestId = '';

  @property({ type: String })
  public docRegion = '';

  @property({ type: String })
  public closeButtonTestId = '';

  @state()
  private hasFooter = false;

  @state()
  private inlineToastMsg = '';

  @state()
  private inlineToastVariant: SbusToastVariant = 'info';

  @state()
  private inlineAnnouncedMsg = '';

  private readonly titleId = `sbus-modal-title-${++nextModalTitleId}`;
  private pressedOutside = false;
  private inlineTimer: ReturnType<typeof setTimeout> | null = null;
  private inlineAnnounceRaf: number | null = null;
  private inlinePaused = false;
  private inlineDurationMs = 0;

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeFromOpenStack();
    this.clearInlineToast();
  }

  private get dialogEl(): HTMLDialogElement | null {
    return this.renderRoot.querySelector('dialog');
  }

  private pushToOpenStack(): void {
    this.removeFromOpenStack();
    openModalStack.push(this);
  }

  private removeFromOpenStack(): void {
    const idx = openModalStack.indexOf(this);
    if (idx !== -1) openModalStack.splice(idx, 1);
  }

  private supportsAriaNotify(): boolean {
    if (typeof document === 'undefined') return false;
    const doc = document as Document & {
      ariaNotify?: (text: string, opts?: { priority?: 'high' | 'normal' }) => void;
    };
    return typeof doc.ariaNotify === 'function';
  }

  /** Displays a non-inert notification inside this modal's `<dialog>` flat tree. */
  public showInlineToast(
    message: string,
    variant: SbusToastVariant = 'info',
    durationMs = 0,
  ): void {
    this.clearInlineTimers();
    this.inlineToastMsg = message;
    this.inlineToastVariant = variant;
    this.inlineDurationMs = durationMs;
    if (!message) {
      this.inlineAnnouncedMsg = '';
      return;
    }
    const doc =
      typeof document !== 'undefined'
        ? (document as Document & {
            ariaNotify?: (text: string, opts?: { priority?: 'high' | 'normal' }) => void;
          })
        : null;
    if (doc && typeof doc.ariaNotify === 'function') {
      this.inlineAnnouncedMsg = message;
      doc.ariaNotify(message, { priority: variant === 'error' ? 'high' : 'normal' });
    } else if (typeof requestAnimationFrame === 'function') {
      this.inlineAnnouncedMsg = '';
      this.inlineAnnounceRaf = requestAnimationFrame(() => {
        this.inlineAnnounceRaf = null;
        if (this.inlineToastMsg === message) {
          this.inlineAnnouncedMsg = message;
        }
      });
    } else {
      this.inlineAnnouncedMsg = message;
    }
    this.scheduleInlineDismiss();
  }

  /** Clears any active inline toast inside this modal. */
  public clearInlineToast(): void {
    this.clearInlineTimers();
    this.inlineToastMsg = '';
    this.inlineAnnouncedMsg = '';
    this.inlinePaused = false;
    this.inlineDurationMs = 0;
  }

  private clearInlineTimers(): void {
    if (this.inlineTimer !== null) {
      clearTimeout(this.inlineTimer);
      this.inlineTimer = null;
    }
    if (this.inlineAnnounceRaf !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.inlineAnnounceRaf);
      this.inlineAnnounceRaf = null;
    }
  }

  private scheduleInlineDismiss(): void {
    if (this.inlineTimer !== null) {
      clearTimeout(this.inlineTimer);
      this.inlineTimer = null;
    }
    if (!this.inlineToastMsg || this.inlinePaused) return;
    const ms =
      this.inlineDurationMs > 0
        ? this.inlineDurationMs
        : this.inlineToastVariant === 'error'
          ? 8000
          : 4500;
    this.inlineTimer = setTimeout(() => {
      this.clearInlineToast();
    }, ms);
  }

  protected updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (!changed.has('open')) return;
    const dialog = this.dialogEl;
    if (!dialog) return;

    if (this.open) {
      this.clearInlineToast();
      if (!dialog.open && typeof dialog.showModal === 'function') {
        dialog.showModal();
      }
      if (this.focusFirstField) {
        this.focusFirstSlottedField(dialog);
      }
      this.pushToOpenStack();
    } else {
      this.removeFromOpenStack();
      this.clearInlineToast();
      if (dialog.open && typeof dialog.close === 'function') {
        dialog.close();
      }
    }
  }

  private get effectiveClosedBy(): SbusModalClosedBy {
    return this.closedBy ?? (this.lightDismiss ? 'any' : 'closerequest');
  }

  private focusFirstSlottedField(dialog: HTMLDialogElement): void {
    const closeBtn = dialog.querySelector<HTMLButtonElement>('.head .sbus-btn');
    const shadowActive = this.shadowRoot?.activeElement ?? null;
    if (shadowActive && shadowActive !== closeBtn && shadowActive !== dialog) {
      return;
    }

    const defaultSlot = dialog.querySelector<HTMLSlotElement>('.body > slot');
    const assigned = defaultSlot?.assignedElements({ flatten: true }) ?? [];
    const firstField = this.findFirstFocusableField(assigned);
    firstField?.focus();
  }

  private findFirstFocusableField(elements: readonly Element[]): HTMLElement | null {
    const autoSelector = '[autofocus]:not([disabled])';
    for (const el of elements) {
      if (el.matches(autoSelector) && el instanceof HTMLElement) {
        return el;
      }
      const nested = el.querySelector<HTMLElement>(autoSelector);
      if (nested) {
        return nested;
      }
    }

    const fieldSelector =
      'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])';
    for (const el of elements) {
      if (el.matches(fieldSelector) && el instanceof HTMLElement) {
        return el;
      }
      const nested = el.querySelector<HTMLElement>(fieldSelector);
      if (nested) {
        return nested;
      }
    }
    return null;
  }

  private emitClose(): void {
    this.dispatchEvent(new CustomEvent('close-modal', { bubbles: true, composed: true }));
  }

  private requestModalClose(): void {
    const dialog = this.dialogEl;
    if (dialog?.open && typeof dialog.close === 'function') {
      dialog.close();
    } else {
      this.removeFromOpenStack();
      this.clearInlineToast();
      this.emitClose();
    }
  }

  private handleNativeClose = (ev: Event): void => {
    const dialog = ev.currentTarget as HTMLDialogElement;
    dialog.returnValue = '';
    this.removeFromOpenStack();
    this.clearInlineToast();
    if (this.open) {
      this.emitClose();
    }
  };

  private handlePointerDown = (ev: PointerEvent): void => {
    if (
      this.effectiveClosedBy !== 'any' ||
      (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype)
    ) {
      return;
    }
    const dialog = ev.currentTarget as HTMLDialogElement;
    this.pressedOutside = ev.target === dialog && isPointerOutsideDialogBox(ev, dialog);
  };

  private handlePointerUp = (ev: PointerEvent): void => {
    if (
      this.effectiveClosedBy !== 'any' ||
      (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype)
    ) {
      return;
    }
    const dialog = ev.currentTarget as HTMLDialogElement;
    if (this.pressedOutside && ev.target === dialog && isPointerOutsideDialogBox(ev, dialog)) {
      dialog.close();
    }
    this.pressedOutside = false;
  };

  private handleFooterSlotChange = (ev: Event): void => {
    const slot = ev.currentTarget as HTMLSlotElement;
    this.hasFooter = slot.assignedNodes({ flatten: true }).length > 0;
  };

  protected render() {
    const isErr = this.inlineToastVariant === 'error';
    const useDomLive = !this.supportsAriaNotify();
    const visibleToastText = useDomLive ? this.inlineAnnouncedMsg : this.inlineToastMsg;

    return html`
      <dialog
        closedby=${this.effectiveClosedBy}
        aria-labelledby=${this.titleId}
        data-testid=${this.dialogTestId || nothing}
        data-doc-region=${this.docRegion || nothing}
        style="--sbus-modal-max-width:${this.maxWidth}"
        @close=${this.handleNativeClose}
        @pointerdown=${this.handlePointerDown}
        @pointerup=${this.handlePointerUp}
      >
        ${
          this.open
            ? html`
                <div class="head">
                  <h2 id=${this.titleId} class="head-title">${this.modalTitle}</h2>
                  <button
                    type="button"
                    class="sbus-btn"
                    ?autofocus=${!this.focusFirstField}
                    data-testid=${this.closeButtonTestId || nothing}
                    @click=${() => this.requestModalClose()}
                  >
                    Close
                  </button>
                </div>
                <slot name="subheader"></slot>
                ${
                  this.inlineToastMsg
                    ? html`
                        <div class="modal-toast-region" role="region" aria-label="Notifications">
                          <div
                            class="modal-toast ${this.inlineToastVariant}"
                            @mouseenter=${() => {
                              this.inlinePaused = true;
                              if (this.inlineTimer !== null) {
                                clearTimeout(this.inlineTimer);
                                this.inlineTimer = null;
                              }
                            }}
                            @mouseleave=${() => {
                              this.inlinePaused = false;
                              this.scheduleInlineDismiss();
                            }}
                            @focusin=${() => {
                              this.inlinePaused = true;
                              if (this.inlineTimer !== null) {
                                clearTimeout(this.inlineTimer);
                                this.inlineTimer = null;
                              }
                            }}
                            @focusout=${() => {
                              this.inlinePaused = false;
                              this.scheduleInlineDismiss();
                            }}
                          >
                            ${
                              useDomLive
                                ? html`<span
                                    role=${isErr ? 'alert' : 'status'}
                                    aria-live=${isErr ? 'assertive' : 'polite'}
                                    aria-atomic="true"
                                    >${visibleToastText}</span
                                  >`
                                : html`<span>${visibleToastText}</span>`
                            }
                            <button
                              type="button"
                              class="sbus-btn sbus-btn-xs"
                              aria-label="Close notification"
                              @click=${() => this.clearInlineToast()}
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      `
                    : nothing
                }
                <div class="body">
                  <slot></slot>
                </div>
                <div class="footer" ?hidden=${!this.hasFooter}>
                  <slot name="footer" @slotchange=${this.handleFooterSlotChange}></slot>
                </div>
              `
            : nothing
        }
      </dialog>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sbus-modal': SbusModal;
  }
}
