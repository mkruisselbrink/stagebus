// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

import { LitElement } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EmbedDocumentActionType, HostDocumentDescriptor } from '../../embed/types.js';
import { renderSbusEmbedDocSwitcher, sbusEmbedDocSwitcherCss } from './embed-doc-switcher.js';

class TestEmbedDocSwitcherHost extends LitElement {
  public static override styles = [sbusEmbedDocSwitcherCss];

  public static override properties = {
    documents: { attribute: false },
    activeDocumentId: { type: String },
    activeRevision: { attribute: false },
    fallbackLabel: { type: String },
    canManageDocuments: { type: Boolean },
    readOnly: { type: Boolean },
    dirty: { type: Boolean },
    docNoun: { type: String },
    testIdPrefix: { type: String },
  };

  public documents: readonly HostDocumentDescriptor[] = [];
  public activeDocumentId = '';
  public activeRevision: number | null = null;
  public fallbackLabel = '';
  public canManageDocuments = false;
  public readOnly = false;
  public dirty = false;
  public docNoun: 'Stage Plot' | 'Acoustic Sim' = 'Stage Plot';
  public testIdPrefix = 'wsp-embed-doc';
  public onAction: (action: EmbedDocumentActionType, documentId?: string) => void = () => {};

  protected override render() {
    return renderSbusEmbedDocSwitcher({
      documents: this.documents,
      activeDocumentId: this.activeDocumentId,
      activeRevision: this.activeRevision,
      fallbackLabel: this.fallbackLabel,
      canManageDocuments: this.canManageDocuments,
      readOnly: this.readOnly,
      dirty: this.dirty,
      docNoun: this.docNoun,
      testIdPrefix: this.testIdPrefix,
      popoverRoot: this.renderRoot,
      onAction: (action, documentId) => this.onAction(action, documentId),
    });
  }
}

if (!customElements.get('test-embed-doc-switcher-host')) {
  customElements.define('test-embed-doc-switcher-host', TestEmbedDocSwitcherHost);
}

const SAMPLE_DOCS: readonly HostDocumentDescriptor[] = [
  { id: 'doc-1', label: 'Main Stage', revision: 4 },
  { id: 'doc-2', label: 'Acoustic B', revision: 1 },
];

async function mountHost(
  overrides: Partial<TestEmbedDocSwitcherHost> = {},
): Promise<TestEmbedDocSwitcherHost> {
  const el = document.createElement('test-embed-doc-switcher-host') as TestEmbedDocSwitcherHost;
  el.documents = SAMPLE_DOCS;
  el.activeDocumentId = 'doc-1';
  Object.assign(el, overrides);
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('renderSbusEmbedDocSwitcher', () => {
  it('renders active label, dropdown options with Rev N and active checkmark, and emits select', async () => {
    const onAction = vi.fn();
    const host = await mountHost({ onAction });
    const root = host.renderRoot;

    const trigger = root.querySelector<HTMLButtonElement>(
      '[data-testid="wsp-embed-doc-switcher"]',
    )!;
    expect(trigger).toBeTruthy();
    expect(trigger.querySelector('.sbus-embed-doc-label')?.textContent?.trim()).toBe('Main Stage');
    expect(trigger.getAttribute('aria-label')).toBe('Switch Stage Plot: Main Stage');

    const popover = root.querySelector<HTMLElement>('#wsp-embed-doc-popover')!;
    expect(popover.querySelector('.sbus-popover-title')?.textContent?.trim()).toBe('Stage Plots');

    const opt1 = root.querySelector<HTMLButtonElement>(
      '[data-testid="wsp-embed-doc-option-doc-1"]',
    )!;
    const opt2 = root.querySelector<HTMLButtonElement>(
      '[data-testid="wsp-embed-doc-option-doc-2"]',
    )!;
    expect(opt1.dataset.active).toBe('true');
    expect(opt1.getAttribute('aria-current')).toBe('true');
    expect(opt1.querySelector('.sbus-embed-doc-check')?.textContent?.trim()).toBe('✓');
    expect(opt1.querySelector('.sbus-embed-doc-rev')?.textContent?.trim()).toBe('Rev 4');

    expect(opt2.dataset.active).toBe('false');
    expect(opt2.getAttribute('aria-current')).toBe('false');
    expect(opt2.querySelector('.sbus-embed-doc-check')?.textContent?.trim()).toBe('');
    expect(opt2.querySelector('.sbus-embed-doc-rev')?.textContent?.trim()).toBe('Rev 1');

    // Open dropdown (headlessly when showPopover is absent in happy-dom)
    trigger.click();
    expect(popover.hasAttribute('data-open')).toBe(true);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    // Selecting already-active document closes popover without emitting select
    opt1.click();
    expect(popover.hasAttribute('data-open')).toBe(false);
    expect(onAction).not.toHaveBeenCalled();

    // Selecting another document closes popover and emits ('select', docId)
    trigger.click();
    opt2.click();
    expect(popover.hasAttribute('data-open')).toBe(false);
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledWith('select', 'doc-2');
  });

  it('gates [+] and [⋯] visibility by canManageDocuments and emits create/rename/delete', async () => {
    const onAction = vi.fn();
    const host = await mountHost({
      canManageDocuments: false,
      docNoun: 'Acoustic Sim',
      testIdPrefix: 'wss-embed-doc',
      onAction,
    });
    const root = host.renderRoot;

    // Hidden when canManageDocuments is false
    expect(root.querySelector('[data-testid="wss-embed-doc-add"]')).toBeNull();
    expect(root.querySelector('[data-testid="wss-embed-doc-more"]')).toBeNull();

    // Enabled when canManageDocuments is true
    host.canManageDocuments = true;
    host.activeRevision = 7;
    await host.updateComplete;

    const addBtn = root.querySelector<HTMLButtonElement>('[data-testid="wss-embed-doc-add"]')!;
    const moreBtn = root.querySelector<HTMLButtonElement>('[data-testid="wss-embed-doc-more"]')!;
    const morePop = root.querySelector<HTMLElement>('#wss-embed-doc-more-popover')!;
    expect(addBtn).toBeTruthy();
    expect(moreBtn).toBeTruthy();
    expect(morePop.querySelector('.sbus-popover-title')?.textContent?.trim()).toBe(
      'Main Stage · Rev 7',
    );

    addBtn.click();
    expect(onAction).toHaveBeenCalledWith('create', undefined);

    moreBtn.click();
    expect(morePop.hasAttribute('data-open')).toBe(true);
    expect(moreBtn.getAttribute('aria-expanded')).toBe('true');

    root.querySelector<HTMLButtonElement>('[data-testid="wss-embed-doc-rename"]')!.click();
    expect(morePop.hasAttribute('data-open')).toBe(false);
    expect(onAction).toHaveBeenCalledWith('rename', 'doc-1');

    moreBtn.click();
    root.querySelector<HTMLButtonElement>('[data-testid="wss-embed-doc-delete"]')!.click();
    expect(morePop.hasAttribute('data-open')).toBe(false);
    expect(onAction).toHaveBeenCalledWith('delete', 'doc-1');
  });

  it('renders readOnly, dirty, empty fallback, and hides [⋯] when no active document exists', async () => {
    const host = await mountHost({
      documents: [],
      activeDocumentId: '',
      fallbackLabel: 'Fallback Sim',
      canManageDocuments: true,
      readOnly: true,
      dirty: true,
      docNoun: 'Acoustic Sim',
      testIdPrefix: 'wss-embed-doc',
    });
    const root = host.renderRoot;

    expect(root.querySelector('.sbus-embed-doc-label')?.textContent?.trim()).toBe('Fallback Sim');
    expect(root.querySelector('[data-testid="wss-embed-doc-readonly"]')?.textContent?.trim()).toBe(
      'View-Only',
    );
    expect(root.querySelector('.sbus-embed-doc-dirty')).toBeTruthy();
    expect(root.querySelector('.sbus-embed-doc-empty')?.textContent?.trim()).toBe(
      'No Acoustic Sims yet.',
    );

    // [+] remains visible to create the first doc, while [⋯] is hidden without an active ID
    expect(root.querySelector('[data-testid="wss-embed-doc-add"]')).toBeTruthy();
    expect(root.querySelector('[data-testid="wss-embed-doc-more"]')).toBeNull();
  });

  it('handles single doc with revision 0, many documents, missing activeDocumentId match, and readOnly + canManageDocuments', async () => {
    const onAction = vi.fn();
    // Single doc with explicit revision 0
    const host = await mountHost({
      documents: [{ id: 'doc-only', label: 'Only Plot', revision: 0 }],
      activeDocumentId: 'doc-only',
      activeRevision: 0,
      canManageDocuments: true,
      readOnly: true,
      onAction,
    });
    const root = host.renderRoot;

    // readOnly + canManageDocuments can coexist
    expect(root.querySelector('[data-testid="wsp-embed-doc-readonly"]')).toBeTruthy();
    expect(root.querySelector('[data-testid="wsp-embed-doc-add"]')).toBeTruthy();
    expect(root.querySelector('[data-testid="wsp-embed-doc-more"]')).toBeTruthy();
    expect(
      root.querySelector('#wsp-embed-doc-more-popover .sbus-popover-title')?.textContent?.trim(),
    ).toBe('Only Plot · Rev 0');

    // Clicking the single already-active item closes without emitting select
    const trigger = root.querySelector<HTMLButtonElement>(
      '[data-testid="wsp-embed-doc-switcher"]',
    )!;
    trigger.click();
    root.querySelector<HTMLButtonElement>('[data-testid="wsp-embed-doc-option-doc-only"]')!.click();
    expect(onAction).not.toHaveBeenCalled();

    // Missing activeDocumentId match falls back to first document and allows selecting it to resync
    host.documents = SAMPLE_DOCS;
    host.activeDocumentId = 'doc-missing';
    host.activeRevision = null;
    await host.updateComplete;

    expect(trigger.querySelector('.sbus-embed-doc-label')?.textContent?.trim()).toBe('Main Stage');
    const opt1 = root.querySelector<HTMLButtonElement>(
      '[data-testid="wsp-embed-doc-option-doc-1"]',
    )!;
    expect(opt1.dataset.active).toBe('true');
    opt1.click();
    expect(onAction).toHaveBeenCalledWith('select', 'doc-1');

    // Many documents (50) render cleanly with active selection at the tail
    const manyDocs: HostDocumentDescriptor[] = Array.from({ length: 50 }, (_, i) => ({
      id: `doc-${i}`,
      label: `Stage ${i}`,
      revision: i,
    }));
    host.documents = manyDocs;
    host.activeDocumentId = 'doc-49';
    await host.updateComplete;

    expect(root.querySelectorAll('[data-testid^="wsp-embed-doc-option-"]')).toHaveLength(50);
    expect(
      root.querySelector<HTMLButtonElement>('[data-testid="wsp-embed-doc-option-doc-49"]')?.dataset
        .active,
    ).toBe('true');
  });

  it('survives re-renders while popover is open and works with native Popover API + omitted popoverRoot', async () => {
    const onAction = vi.fn();
    const host = await mountHost({ canManageDocuments: true, onAction });
    const root = host.renderRoot;
    const trigger = root.querySelector<HTMLButtonElement>(
      '[data-testid="wsp-embed-doc-switcher"]',
    )!;
    const popover = root.querySelector<HTMLElement>('#wsp-embed-doc-popover')!;

    // Open popover, update documents while open, then click newly added document
    trigger.click();
    expect(popover.hasAttribute('data-open')).toBe(true);

    host.documents = [...SAMPLE_DOCS, { id: 'doc-3', label: 'Lounge', revision: 2 }];
    await host.updateComplete;
    expect(popover.hasAttribute('data-open')).toBe(true);

    root.querySelector<HTMLButtonElement>('[data-testid="wsp-embed-doc-option-doc-3"]')!.click();
    expect(popover.hasAttribute('data-open')).toBe(false);
    expect(onAction).toHaveBeenCalledWith('select', 'doc-3');

    // Native Popover API branch (showPopover / hidePopover / toggle event) without popoverRoot
    class NativePopoverHost extends LitElement {
      protected override render() {
        return renderSbusEmbedDocSwitcher({
          documents: SAMPLE_DOCS,
          activeDocumentId: 'doc-1',
          canManageDocuments: false,
          docNoun: 'Stage Plot',
          testIdPrefix: 'native-doc',
          onAction,
        });
      }
    }
    if (!customElements.get('test-native-embed-doc-host')) {
      customElements.define('test-native-embed-doc-host', NativePopoverHost);
    }
    const nativeHost = document.createElement('test-native-embed-doc-host');
    document.body.appendChild(nativeHost);
    await (nativeHost as LitElement).updateComplete;

    const nativeRoot = (nativeHost as LitElement).renderRoot;
    const nativeTrigger = nativeRoot.querySelector<HTMLButtonElement>(
      '[data-testid="native-doc-switcher"]',
    )!;
    const nativePop = nativeRoot.querySelector<
      HTMLElement & {
        showPopover?: () => void;
        hidePopover?: () => void;
      }
    >('#native-doc-popover')!;

    let openState = false;
    nativePop.showPopover = vi.fn(() => {
      openState = true;
      const ev = new Event('toggle');
      Object.assign(ev, { newState: 'open' });
      nativePop.dispatchEvent(ev);
    });
    nativePop.hidePopover = vi.fn(() => {
      openState = false;
      const ev = new Event('toggle');
      Object.assign(ev, { newState: 'closed' });
      nativePop.dispatchEvent(ev);
    });
    const origMatches = nativePop.matches.bind(nativePop);
    nativePop.matches = (sel: string) => (sel === ':popover-open' ? openState : origMatches(sel));

    // Clicking trigger delegates to browser popovertarget when showPopover exists
    nativeTrigger.click();
    expect(nativePop.showPopover).not.toHaveBeenCalled();

    // Simulate browser opening native popover -> toggle syncs aria-expanded & data-open
    nativePop.showPopover();
    expect(nativeTrigger.getAttribute('aria-expanded')).toBe('true');
    expect(nativePop.hasAttribute('data-open')).toBe(true);

    // Clicking an item closes via native hidePopover()
    nativeRoot.querySelector<HTMLButtonElement>('[data-testid="native-doc-option-doc-2"]')!.click();
    expect(nativePop.hidePopover).toHaveBeenCalledTimes(1);
    expect(nativeTrigger.getAttribute('aria-expanded')).toBe('false');
    expect(nativePop.hasAttribute('data-open')).toBe(false);
    expect(onAction).toHaveBeenCalledWith('select', 'doc-2');
  });
});
