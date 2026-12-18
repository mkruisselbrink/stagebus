// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable Top-Layer `<dialog>` confirmation and text-prompt component (`<sbus-confirm-dialog>`)
 * built on `<sbus-modal>`.
 *
 * Supports both declarative template binding (`open`, `modalTitle`, `message`, `confirmLabel`,
 * `cancelLabel`, `tone`, `danger`, emitting `sbus-confirm` / `sbus-cancel`) and non-blocking
 * Promise helpers (`requestConfirmDialog`, `requestPromptDialog`).
 */

import { LitElement, css, html, nothing, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { sbusControlsCss } from '../styles/controls.css.js';
import { sbusTokensCss } from '../styles/tokens.css.js';

/** Visual intent tone applied to the primary confirm button. */
export type ConfirmDialogTone = 'primary' | 'warning' | 'danger';

/** Options for opening a non-blocking confirmation dialog via `requestConfirmDialog`. */
export interface ConfirmDialogOptions {
  readonly title: string;
  readonly message: string;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  readonly tone?: ConfirmDialogTone;
}

/** Options for opening a non-blocking text-prompt dialog via `requestPromptDialog`. */
export interface PromptDialogOptions {
  readonly title: string;
  readonly message: string;
  readonly defaultValue?: string;
  readonly placeholder?: string;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
}

type PendingDialog =
  | {
      readonly kind: 'confirm';
      readonly opts: ConfirmDialogOptions;
      readonly resolve: (ok: boolean) => void;
    }
  | {
      readonly kind: 'prompt';
      readonly opts: PromptDialogOptions;
      readonly resolve: (value: string | null) => void;
    };

let activeHost: SbusConfirmDialog | null = null;

/** Opens the active `<sbus-confirm-dialog>` host in confirm mode and resolves with the user's choice. */
export async function requestConfirmDialog(opts: ConfirmDialogOptions): Promise<boolean> {
  if (typeof customElements !== 'undefined' && !customElements.get('sbus-confirm-dialog')) {
    try {
      await import('../../define/sbus-confirm-dialog.js');
    } catch (err) {
      console.warn(
        '[sbus-confirm-dialog] Failed to load confirm dialog module; failing closed.',
        err,
      );
      return false;
    }
  }
  if (!activeHost) {
    console.warn(
      '[sbus-confirm-dialog] No <sbus-confirm-dialog> host mounted; failing closed with false.',
    );
    return false;
  }
  return activeHost.openConfirm(opts);
}

/** Opens the active `<sbus-confirm-dialog>` host in prompt mode and resolves with the entered text or `null`. */
export async function requestPromptDialog(opts: PromptDialogOptions): Promise<string | null> {
  if (typeof customElements !== 'undefined' && !customElements.get('sbus-confirm-dialog')) {
    try {
      await import('../../define/sbus-confirm-dialog.js');
    } catch (err) {
      console.warn(
        '[sbus-confirm-dialog] Failed to load confirm dialog module; failing closed.',
        err,
      );
      return null;
    }
  }
  if (!activeHost) {
    console.warn(
      '[sbus-confirm-dialog] No <sbus-confirm-dialog> host mounted; failing closed with null.',
    );
    return null;
  }
  return activeHost.openPrompt(opts);
}

/**
 * Non-blocking Top-Layer `<dialog>` confirmation and text-prompt component
 * (`<sbus-confirm-dialog>`) built on `<sbus-modal>`.
 *
 * Focuses the Cancel button by default when `tone === 'danger'` (or `danger === true`) to guard
 * against accidental confirmation of destructive actions.
 */
export class SbusConfirmDialog extends LitElement {
  static styles = [
    sbusTokensCss,
    sbusControlsCss,
    css`
      .dialog-form {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      .dialog-message {
        margin: 0;
        font-size: 12.5px;
        line-height: 1.5;
        color: var(--_sbus-text-secondary);
      }

      .dialog-input {
        width: 100%;
        padding: 6px 8px;
        border-radius: var(--_sbus-radius-sm, 4px);
        border: 1px solid var(--_sbus-border-strong);
        background: var(--_sbus-bg-input);
        color: var(--_sbus-text-primary);
        font-size: 12.5px;
        box-sizing: border-box;
      }

      .dialog-input:focus {
        outline: none;
        border-color: var(--_sbus-accent-bright);
      }

      .dialog-actions {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
        margin-top: 2px;
      }
    `,
  ];

  @property({ type: Boolean })
  public open = false;

  @property({ type: String })
  public modalTitle = 'Confirm Action';

  @property({ type: String })
  public message = 'Are you sure?';

  @property({ type: String, attribute: 'confirm-label' })
  public confirmLabel = 'Confirm';

  @property({ type: String, attribute: 'cancel-label' })
  public cancelLabel = 'Cancel';

  @property({ type: String })
  public tone: ConfirmDialogTone = 'primary';

  @property({ type: Boolean })
  public danger = false;

  @property({ type: String })
  public maxWidth = '420px';

  @property({ type: String })
  public dialogTestId = 'sbus-confirm-dialog';

  @state()
  private pending: PendingDialog | null = null;

  @state()
  private inputValue = '';

  public override connectedCallback(): void {
    super.connectedCallback();
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    activeHost = this;
  }

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    if (activeHost === this) activeHost = null;
    this.cancelPending();
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (changed.has('open') && this.open && !this.pending) {
      this.scheduleFocusInitialControl();
    }
  }

  /** Opens this dialog in Promise-based confirmation mode and resolves with `true` or `false`. */
  public openConfirm(opts: ConfirmDialogOptions): Promise<boolean> {
    this.cancelPending();
    return new Promise<boolean>((resolve) => {
      this.pending = { kind: 'confirm', opts, resolve };
      void this.updateComplete.then(() => this.scheduleFocusInitialControl());
    });
  }

  /** Opens this dialog in Promise-based text-prompt mode and resolves with the entered string or `null`. */
  public openPrompt(opts: PromptDialogOptions): Promise<string | null> {
    this.cancelPending();
    this.inputValue = opts.defaultValue ?? '';
    return new Promise<string | null>((resolve) => {
      this.pending = { kind: 'prompt', opts, resolve };
      void this.updateComplete.then(() => this.scheduleFocusInitialControl());
    });
  }

  private scheduleFocusInitialControl(): void {
    const modal = this.renderRoot.querySelector('sbus-modal');
    const ready = modal?.updateComplete ?? Promise.resolve(true);
    void ready.then(() => this.focusInitialControl());
  }

  private getEffectiveTone(): ConfirmDialogTone {
    if (this.pending) {
      return this.pending.kind === 'confirm' ? (this.pending.opts.tone ?? 'warning') : 'primary';
    }
    return this.danger ? 'danger' : this.tone;
  }

  private focusInitialControl(): void {
    if (this.pending?.kind === 'prompt') {
      const input = this.renderRoot.querySelector<HTMLInputElement>('.dialog-input');
      input?.focus();
      input?.select();
      return;
    }
    if (!this.pending && !this.open) return;
    const selector =
      this.getEffectiveTone() === 'danger'
        ? '[data-testid="confirm-cancel-btn"]'
        : '[data-testid="confirm-ok-btn"]';
    this.renderRoot.querySelector<HTMLButtonElement>(selector)?.focus();
  }

  private cancelPending(): void {
    const current = this.pending;
    if (!current) return;
    this.pending = null;
    if (current.kind === 'confirm') {
      current.resolve(false);
    } else {
      current.resolve(null);
    }
  }

  private handleCancel(): void {
    if (this.pending) {
      this.cancelPending();
      return;
    }
    if (this.open) {
      this.open = false;
      this.dispatchEvent(new CustomEvent('sbus-cancel', { bubbles: true, composed: true }));
    }
  }

  private handleAccept(): void {
    const current = this.pending;
    if (current) {
      this.pending = null;
      if (current.kind === 'confirm') {
        current.resolve(true);
      } else {
        current.resolve(this.inputValue);
      }
      return;
    }
    if (this.open) {
      this.open = false;
      this.dispatchEvent(new CustomEvent('sbus-confirm', { bubbles: true, composed: true }));
    }
  }

  protected render() {
    const p = this.pending;
    const isOpen = p !== null || this.open;
    const isPrompt = p?.kind === 'prompt';
    const title = p ? p.opts.title : this.modalTitle;
    const message = p ? p.opts.message : this.message;
    const cancelLabel = p ? (p.opts.cancelLabel ?? 'Cancel') : this.cancelLabel;
    const confirmLabel = p
      ? (p.opts.confirmLabel ?? (isPrompt ? 'Save' : 'Confirm'))
      : this.confirmLabel;
    const tone = this.getEffectiveTone();
    const confirmClass =
      tone === 'danger'
        ? 'sbus-btn sbus-btn-danger'
        : tone === 'warning'
          ? 'sbus-btn sbus-btn-warning'
          : 'sbus-btn sbus-btn-primary';

    return html`
      <sbus-modal
        ?open=${isOpen}
        modalTitle=${title}
        maxWidth=${this.maxWidth}
        dialogTestId=${this.dialogTestId}
        @close-modal=${() => this.handleCancel()}
      >
        ${
          isOpen
            ? html`
                <form
                  class="dialog-form"
                  @submit=${(ev: Event) => {
                    ev.preventDefault();
                    this.handleAccept();
                  }}
                >
                  <p class="dialog-message">${message}</p>
                  ${
                    isPrompt
                      ? html`
                          <input
                            type="text"
                            class="dialog-input"
                            autocomplete="off"
                            data-testid="prompt-value-input"
                            placeholder=${p.opts.placeholder ?? ''}
                            .value=${this.inputValue}
                            @input=${(e: Event) => {
                              this.inputValue = (e.currentTarget as HTMLInputElement).value;
                            }}
                          />
                        `
                      : nothing
                  }
                  <div class="dialog-actions">
                    <button
                      type="button"
                      class="sbus-btn"
                      data-testid="confirm-cancel-btn"
                      @click=${() => this.handleCancel()}
                    >
                      ${cancelLabel}
                    </button>
                    <button type="submit" class=${confirmClass} data-testid="confirm-ok-btn">
                      ${confirmLabel}
                    </button>
                  </div>
                </form>
              `
            : nothing
        }
      </sbus-modal>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sbus-confirm-dialog': SbusConfirmDialog;
  }
}
