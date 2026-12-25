// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable Top-Layer `<dialog>` session conflict resolution modal (`<sbus-session-conflict-dialog>`)
 * built on `<sbus-modal>` for duplicate tab locks, duplicate file opens, and external disk edits.
 */

import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import type { ConflictPromptState, SessionPayload } from '../../session/session-types.js';
import { sbusControlsCss } from '../styles/controls.css.js';
import { sbusTokensCss } from '../styles/tokens.css.js';

/** User resolution action emitted by `<sbus-session-conflict-dialog>`. */
export type SessionConflictAction =
  | 'open_as_copy'
  | 'view_read_only'
  | 'take_over'
  | 'reload_from_disk'
  | 'overwrite_disk'
  | 'save_as_copy'
  | 'back_to_start'
  | 'dismiss';

/** Detail payload emitted with the `sbus-conflict-resolve` custom event. */
export interface SessionConflictResolveDetail {
  readonly action: SessionConflictAction;
}

/**
 * Modal dialog prompting the user to resolve a multi-tab lock (`tab_lock`), duplicate file
 * handle (`same_file`), or external disk modification (`external_disk_change`) conflict.
 *
 * Focuses the safe non-destructive action (`Cancel` on external disk changes, `View Read-Only`
 * on lock/same-file conflicts) by default and exposes `slot="extra-actions"` after the
 * left-aligned cancel/back button for domain-specific extensions (e.g. a diff/merge viewer).
 *
 * @fires sbus-conflict-resolve
 */
export class SbusSessionConflictDialog extends LitElement {
  public static override styles = [
    sbusTokensCss,
    sbusControlsCss,
    css`
      :host {
        display: contents;
        font-family: var(--_sbus-font-sans);
      }

      .sbus-conflict-body {
        display: flex;
        flex-direction: column;
        gap: 12px;
        font-size: 13px;
        line-height: 1.5;
      }

      .sbus-conflict-body > p {
        margin: 0;
      }

      .sbus-conflict-file {
        padding: 8px 10px;
        border-radius: var(--_sbus-radius-md);
        background: var(--_sbus-bg-card);
        border: 1px solid var(--_sbus-border-subtle);
        font-family: var(--_sbus-font-mono);
        font-size: 12px;
      }

      .sbus-conflict-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
        width: 100%;
      }

      .sbus-conflict-btn-left {
        margin-inline-end: auto;
      }

      .sbus-conflict-hint {
        margin: 0;
        font-size: 12.5px;
        color: var(--_sbus-text-secondary);
      }

      .sbus-conflict-btn {
        min-height: 40px;
        padding: 6px 12px;
        font-size: 12.5px;
      }

      .sbus-btn.sbus-conflict-caution {
        background: transparent;
        border-color: var(--_sbus-warning);
        color: var(--_sbus-warning);
        font-weight: 600;
      }

      @media (hover: hover) {
        .sbus-btn.sbus-conflict-caution:hover:not(:disabled) {
          background: var(--_sbus-warning-bg);
        }
      }

      .sbus-btn.sbus-conflict-primary {
        font-weight: 700;
      }

      @media (pointer: coarse) {
        .sbus-conflict-btn {
          min-height: 44px;
          min-width: 44px;
        }
      }
    `,
  ];

  @property({ type: Boolean })
  public open = false;

  @property({ attribute: false })
  public conflict: ConflictPromptState<unknown, SessionPayload> | null = null;

  @property({ type: String, attribute: 'entity-label' })
  public entityLabel = 'document';

  @property({ type: String })
  public maxWidth = '560px';

  @property({ type: String })
  public dialogTestId = 'sbus-session-conflict-dialog';

  private emitResolution(action: SessionConflictAction): void {
    this.dispatchEvent(
      new CustomEvent<SessionConflictResolveDetail>('sbus-conflict-resolve', {
        detail: { action },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private getDialogTitle(): string {
    switch (this.conflict?.reason) {
      case 'tab_lock':
        return 'Document Already Open in Another Tab';
      case 'same_file':
        return 'File Already Open in This Session';
      case 'external_disk_change':
        return 'File Changed on Disk';
      default:
        return 'Session Conflict';
    }
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if ((changed.has('open') || changed.has('conflict')) && this.open && this.conflict) {
      this.scheduleFocusInitialControl();
    }
  }

  private scheduleFocusInitialControl(): void {
    const modal = this.renderRoot.querySelector('sbus-modal');
    const ready = modal?.updateComplete ?? Promise.resolve(true);
    void ready.then(() => this.focusInitialControl());
  }

  private focusInitialControl(): void {
    if (!this.open || !this.conflict) return;
    const target =
      this.renderRoot.querySelector<HTMLButtonElement>('[autofocus]') ??
      this.renderRoot.querySelector<HTMLButtonElement>('.sbus-btn-primary');
    target?.focus();
  }

  private handleModalClose(): void {
    if (this.conflict?.reason === 'external_disk_change') {
      this.emitResolution('dismiss');
    } else if (this.conflict?.reason === 'tab_lock') {
      this.emitResolution('view_read_only');
    } else {
      this.emitResolution('back_to_start');
    }
  }

  private renderFooterActions(): TemplateResult {
    const reason = this.conflict?.reason;
    if (reason === 'external_disk_change') {
      return html`
        <div slot="footer" class="sbus-conflict-actions">
          <button
            type="button"
            class="sbus-btn sbus-conflict-btn sbus-conflict-btn-left"
            data-action="dismiss"
            autofocus
            @click=${() => this.emitResolution('dismiss')}
          >
            Cancel
          </button>
          <slot name="extra-actions"></slot>
          <button
            type="button"
            class="sbus-btn sbus-conflict-btn"
            data-action="save_as_copy"
            @click=${() => this.emitResolution('save_as_copy')}
          >
            Save As Copy…
          </button>
          <button
            type="button"
            class="sbus-btn sbus-conflict-btn"
            data-action="reload_from_disk"
            @click=${() => this.emitResolution('reload_from_disk')}
          >
            Reload from Disk
          </button>
          <button
            type="button"
            class="sbus-btn sbus-btn-danger sbus-conflict-btn"
            data-action="overwrite_disk"
            @click=${() => this.emitResolution('overwrite_disk')}
          >
            Overwrite Disk
          </button>
        </div>
      `;
    }

    if (reason === 'same_file') {
      return html`
        <div slot="footer" class="sbus-conflict-actions">
          <button
            type="button"
            class="sbus-btn sbus-conflict-btn sbus-conflict-btn-left"
            data-action="back_to_start"
            @click=${() => this.emitResolution('back_to_start')}
          >
            Back to Start
          </button>
          <slot name="extra-actions"></slot>
          <button
            type="button"
            class="sbus-btn sbus-conflict-btn"
            data-action="reload_from_disk"
            @click=${() => this.emitResolution('reload_from_disk')}
          >
            Reload from Disk
          </button>
          <button
            type="button"
            class="sbus-btn sbus-conflict-btn"
            data-action="open_as_copy"
            @click=${() => this.emitResolution('open_as_copy')}
          >
            Open as Copy
          </button>
          <button
            type="button"
            class="sbus-btn sbus-btn-primary sbus-conflict-btn sbus-conflict-primary"
            data-action="view_read_only"
            autofocus
            @click=${() => this.emitResolution('view_read_only')}
          >
            View Read-Only
          </button>
        </div>
      `;
    }

    return html`
      <div slot="footer" class="sbus-conflict-actions">
        <button
          type="button"
          class="sbus-btn sbus-conflict-btn sbus-conflict-btn-left"
          data-action="back_to_start"
          @click=${() => this.emitResolution('back_to_start')}
        >
          Back to Start
        </button>
        <slot name="extra-actions"></slot>
        <button
          type="button"
          class="sbus-btn sbus-conflict-btn"
          data-action="open_as_copy"
          @click=${() => this.emitResolution('open_as_copy')}
        >
          Open as Copy
        </button>
        <button
          type="button"
          class="sbus-btn sbus-conflict-btn sbus-conflict-caution"
          data-action="take_over"
          @click=${() => this.emitResolution('take_over')}
        >
          Take Over Here
        </button>
        <button
          type="button"
          class="sbus-btn sbus-btn-primary sbus-conflict-btn sbus-conflict-primary"
          data-action="view_read_only"
          autofocus
          @click=${() => this.emitResolution('view_read_only')}
        >
          View Read-Only
        </button>
      </div>
    `;
  }

  protected override render(): TemplateResult {
    const isOpen = this.open && this.conflict !== null;
    const label = this.entityLabel.trim() || 'document';
    return html`
      <sbus-modal
        ?open=${isOpen}
        .modalTitle=${this.getDialogTitle()}
        maxWidth=${this.maxWidth}
        .focusFirstField=${true}
        ?lightDismiss=${false}
        closedBy="none"
        dialogTestId=${this.dialogTestId}
        @close-modal=${() => this.handleModalClose()}
      >
        ${
          this.conflict
            ? html`
                <div class="sbus-conflict-body">
                  <p>${this.conflict.message}</p>
                  ${
                    this.conflict.reason === 'tab_lock'
                      ? html`<p class="sbus-conflict-hint">
                          <strong>View Read-Only</strong> lets you inspect the ${label}, print, or
                          Save As without affecting the other tab.
                          <strong>Take Over Here</strong> saves the other tab's latest edits before
                          switching it to Read-Only, or choose <strong>Open as Copy</strong> for an
                          independent draft.
                        </p>`
                      : nothing
                  }
                  ${
                    this.conflict.fileName
                      ? html`<div class="sbus-conflict-file">File: ${this.conflict.fileName}</div>`
                      : nothing
                  }
                </div>
                ${this.renderFooterActions()}
              `
            : nothing
        }
      </sbus-modal>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sbus-session-conflict-dialog': SbusSessionConflictDialog;
  }
}
