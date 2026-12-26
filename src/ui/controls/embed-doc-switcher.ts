// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared Lit template primitive (`stagebus/ui/embed-doc-switcher`) rendering the unified
 * in-embed guest document switcher (`[Active Doc ▾] [+] [⋯]`) for WebStagePlot and WebSpeakerSim.
 */

import { html, nothing, type TemplateResult } from 'lit';
import type { EmbedDocumentActionType, HostDocumentDescriptor } from '../../embed/types.js';
import { renderChevronDownSvg } from '../icons/sbus-icons.js';
import {
  closePopoverById,
  syncAnchoredPopoverToggle,
  toggleAnchoredPopover,
  type PopoverParentRootLike,
} from '../overlays/sbus-popover.js';
import { sbusEmbedDocSwitcherCss } from './embed-doc-switcher.css.js';

export { sbusEmbedDocSwitcherCss };

/** Configuration options for {@link renderSbusEmbedDocSwitcher}. */
export interface SbusEmbedDocSwitcherOptions {
  readonly documents: readonly HostDocumentDescriptor[];
  readonly activeDocumentId: string;
  readonly activeRevision?: number | null;
  readonly fallbackLabel?: string;
  readonly canManageDocuments: boolean;
  readonly readOnly?: boolean;
  readonly dirty?: boolean;
  readonly docNoun: 'Stage Plot' | 'Acoustic Sim' | (string & {});
  readonly testIdPrefix: string;
  readonly popoverRoot?: PopoverParentRootLike | null;
  readonly onAction: (action: EmbedDocumentActionType, documentId?: string) => void;
}

function resolvePopoverRoot(
  providedRoot: PopoverParentRootLike | null | undefined,
  element: Element | null,
): PopoverParentRootLike | null {
  if (providedRoot) return providedRoot;
  const rootNode = element?.getRootNode?.();
  if (
    rootNode &&
    'querySelector' in rootNode &&
    typeof (rootNode as unknown as PopoverParentRootLike).querySelector === 'function'
  ) {
    return rootNode as unknown as PopoverParentRootLike;
  }
  return null;
}

function handlePopoverTriggerClick(
  ev: Event,
  providedRoot: PopoverParentRootLike | null | undefined,
  popoverId: string,
): void {
  const trigger = ev.currentTarget as HTMLElement | null;
  const root = resolvePopoverRoot(providedRoot, trigger);
  const popover = root?.querySelector(`#${popoverId}`) as
    (HTMLElement & { showPopover?: unknown }) | null;
  if (popover && typeof popover.showPopover === 'function') {
    return;
  }
  toggleAnchoredPopover(trigger, popover);
}

interface SwitcherPopoverRenderOptions {
  readonly switcherPopoverId: string;
  readonly docNoun: string;
  readonly documents: readonly HostDocumentDescriptor[];
  readonly activeDocumentId: string;
  readonly resolvedActiveId: string;
  readonly testIdPrefix: string;
  readonly popoverRoot?: PopoverParentRootLike | null;
  readonly onAction: (action: EmbedDocumentActionType, documentId?: string) => void;
}

function renderSwitcherPopover(opts: SwitcherPopoverRenderOptions): TemplateResult {
  const {
    switcherPopoverId,
    docNoun,
    documents,
    activeDocumentId,
    resolvedActiveId,
    testIdPrefix,
    popoverRoot,
    onAction,
  } = opts;
  return html`
    <div
      id="${switcherPopoverId}"
      popover="auto"
      class="sbus-popover sbus-embed-doc-popover"
      @toggle=${(ev: Event) => {
        const root = resolvePopoverRoot(popoverRoot, ev.currentTarget as Element | null);
        if (root) syncAnchoredPopoverToggle(ev, root);
      }}
    >
      <div class="sbus-popover-title">${docNoun}s</div>
      <div class="sbus-embed-doc-list">
        ${
          documents.length === 0
            ? html`<div class="sbus-embed-doc-empty">No ${docNoun}s yet.</div>`
            : documents.map((doc) => {
                const isActive = doc.id === resolvedActiveId;
                return html`
                  <button
                    type="button"
                    class="sbus-embed-doc-item"
                    data-active=${isActive ? 'true' : 'false'}
                    aria-current=${isActive ? 'true' : 'false'}
                    data-testid="${testIdPrefix}-option-${doc.id}"
                    @click=${(ev: Event) => {
                      const root = resolvePopoverRoot(
                        popoverRoot,
                        ev.currentTarget as Element | null,
                      );
                      closePopoverById(root, switcherPopoverId);
                      if (doc.id !== activeDocumentId) {
                        onAction('select', doc.id);
                      }
                    }}
                  >
                    <span class="sbus-embed-doc-check" aria-hidden="true">
                      ${isActive ? '✓' : ''}
                    </span>
                    <span class="sbus-embed-doc-item-label">${doc.label}</span>
                    <span class="sbus-embed-doc-rev">Rev ${doc.revision}</span>
                  </button>
                `;
              })
        }
      </div>
    </div>
  `;
}

interface MorePopoverRenderOptions {
  readonly morePopoverId: string;
  readonly activeLabel: string;
  readonly resolvedRevision: number | null;
  readonly resolvedActiveId: string;
  readonly docNoun: string;
  readonly testIdPrefix: string;
  readonly popoverRoot?: PopoverParentRootLike | null;
  readonly onAction: (action: EmbedDocumentActionType, documentId?: string) => void;
}

function renderMoreMenu(opts: MorePopoverRenderOptions): TemplateResult {
  const {
    morePopoverId,
    activeLabel,
    resolvedRevision,
    resolvedActiveId,
    docNoun,
    testIdPrefix,
    popoverRoot,
    onAction,
  } = opts;
  return html`
    <button
      type="button"
      class="sbus-embed-doc-btn sbus-embed-doc-icon-btn"
      data-testid="${testIdPrefix}-more"
      data-popover-trigger="${morePopoverId}"
      popovertarget="${morePopoverId}"
      aria-expanded="false"
      aria-label="${docNoun} actions"
      title="${docNoun} actions"
      @click=${(ev: Event) => handlePopoverTriggerClick(ev, popoverRoot, morePopoverId)}
    >
      ⋯
    </button>

    <div
      id="${morePopoverId}"
      popover="auto"
      class="sbus-popover sbus-embed-doc-popover sbus-embed-doc-more-popover"
      @toggle=${(ev: Event) => {
        const root = resolvePopoverRoot(popoverRoot, ev.currentTarget as Element | null);
        if (root) syncAnchoredPopoverToggle(ev, root);
      }}
    >
      <div class="sbus-popover-title">
        ${activeLabel}${resolvedRevision !== null ? ` · Rev ${resolvedRevision}` : ''}
      </div>
      <div class="sbus-embed-doc-list">
        <button
          type="button"
          class="sbus-embed-doc-item"
          data-testid="${testIdPrefix}-rename"
          @click=${(ev: Event) => {
            const root = resolvePopoverRoot(popoverRoot, ev.currentTarget as Element | null);
            closePopoverById(root, morePopoverId);
            onAction('rename', resolvedActiveId);
          }}
        >
          Rename…
        </button>
        <button
          type="button"
          class="sbus-embed-doc-item sbus-embed-doc-item-danger"
          data-testid="${testIdPrefix}-delete"
          @click=${(ev: Event) => {
            const root = resolvePopoverRoot(popoverRoot, ev.currentTarget as Element | null);
            closePopoverById(root, morePopoverId);
            onAction('delete', resolvedActiveId);
          }}
        >
          Delete…
        </button>
      </div>
    </div>
  `;
}

/**
 * Renders the unified in-embed `[Active Doc ▾] [+] [⋯]` document switcher and anchored
 * selection/action popovers without registering a custom element.
 */
export function renderSbusEmbedDocSwitcher(options: SbusEmbedDocSwitcherOptions): TemplateResult {
  const {
    documents,
    activeDocumentId,
    activeRevision,
    fallbackLabel,
    canManageDocuments,
    readOnly = false,
    dirty = false,
    docNoun,
    testIdPrefix,
    popoverRoot,
    onAction,
  } = options;

  const activeDoc = documents.find((d) => d.id === activeDocumentId) ?? documents[0] ?? null;
  const resolvedActiveId = activeDoc?.id ?? activeDocumentId;
  const activeLabel = activeDoc?.label ?? (fallbackLabel?.trim() || docNoun);
  const resolvedRevision = activeRevision ?? activeDoc?.revision ?? null;

  const switcherPopoverId = `${testIdPrefix}-popover`;
  const morePopoverId = `${testIdPrefix}-more-popover`;

  return html`
    <div class="sbus-embed-doc-switcher" data-embed-doc-switcher="true">
      <button
        type="button"
        class="sbus-embed-doc-btn sbus-embed-doc-trigger"
        data-testid="${testIdPrefix}-switcher"
        data-popover-trigger="${switcherPopoverId}"
        popovertarget="${switcherPopoverId}"
        aria-expanded="false"
        aria-label="Switch ${docNoun}: ${activeLabel}"
        title=${activeLabel}
        @click=${(ev: Event) => handlePopoverTriggerClick(ev, popoverRoot, switcherPopoverId)}
      >
        <span class="sbus-embed-doc-label">${activeLabel}</span>
        ${
          dirty
            ? html`<span
                class="sbus-embed-doc-dirty"
                title="Unsaved changes"
                aria-label="Unsaved changes"
              ></span>`
            : nothing
        }
        <span class="sbus-embed-doc-caret" aria-hidden="true">${renderChevronDownSvg()}</span>
      </button>

      ${renderSwitcherPopover({
        switcherPopoverId,
        docNoun,
        documents,
        activeDocumentId,
        resolvedActiveId,
        testIdPrefix,
        popoverRoot,
        onAction,
      })}
      ${
        readOnly
          ? html`<span class="sbus-embed-doc-ro" data-testid="${testIdPrefix}-readonly">
              View-Only
            </span>`
          : nothing
      }
      ${
        canManageDocuments
          ? html`
              <button
                type="button"
                class="sbus-embed-doc-btn sbus-embed-doc-icon-btn"
                data-testid="${testIdPrefix}-add"
                aria-label="New ${docNoun}"
                title="New ${docNoun}"
                @click=${() => onAction('create')}
              >
                +
              </button>
            `
          : nothing
      }
      ${
        canManageDocuments && resolvedActiveId
          ? renderMoreMenu({
              morePopoverId,
              activeLabel,
              resolvedRevision,
              resolvedActiveId,
              docNoun,
              testIdPrefix,
              popoverRoot,
              onAction,
            })
          : nothing
      }
    </div>
  `;
}
