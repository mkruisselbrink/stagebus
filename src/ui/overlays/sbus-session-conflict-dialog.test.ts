// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

/**
 * Unit tests for `<sbus-session-conflict-dialog>`: all 3 conflict modes, `entity-label`,
 * `slot="extra-actions"`, `@close-modal` mappings, `display: contents`, and safe initial focus.
 */

import { afterEach, describe, expect, it } from 'vitest';
import '../../define/sbus-session-conflict-dialog.js';
import type {
  SbusSessionConflictDialog,
  SessionConflictAction,
} from './sbus-session-conflict-dialog.js';

afterEach(() => {
  document.body.innerHTML = '';
});

async function flushDialogUpdates(el: SbusSessionConflictDialog): Promise<void> {
  await el.updateComplete;
  const modal = el.shadowRoot?.querySelector('sbus-modal');
  if (modal) {
    await modal.updateComplete;
  }
  await Promise.resolve();
}

describe('sbus-session-conflict-dialog', () => {
  it('renders tab_lock conflict with display: contents, entity-label copy, safe View Read-Only focus, and @close-modal mapping', async () => {
    const el = document.createElement('sbus-session-conflict-dialog') as SbusSessionConflictDialog;
    el.setAttribute('entity-label', 'stage plot');
    el.open = true;
    el.conflict = {
      reason: 'tab_lock',
      docId: 'doc-123',
      message: 'This plot is open in another browser tab.',
      fileName: 'festival.stageplot',
    };
    document.body.append(el);
    await flushDialogUpdates(el);

    expect(getComputedStyle(el).display).toBe('contents');

    const bodyText = (
      el.shadowRoot?.querySelector('.sbus-conflict-body')?.textContent ?? ''
    ).replace(/\s+/g, ' ');
    expect(bodyText).toContain('This plot is open in another browser tab.');
    expect(bodyText).toContain('inspect the stage plot, print, or Save As');
    expect(bodyText).toContain('File: festival.stageplot');

    const readOnlyBtn = el.shadowRoot?.querySelector<HTMLButtonElement>(
      '[data-action="view_read_only"]',
    );
    const takeOverBtn = el.shadowRoot?.querySelector<HTMLButtonElement>(
      '[data-action="take_over"]',
    );
    expect(readOnlyBtn).not.toBeNull();
    expect(takeOverBtn).not.toBeNull();
    expect(el.shadowRoot?.activeElement).toBe(readOnlyBtn);
    expect(el.shadowRoot?.activeElement).not.toBe(takeOverBtn);

    const resolved: SessionConflictAction[] = [];
    el.addEventListener('sbus-conflict-resolve', (ev) => {
      resolved.push((ev as CustomEvent<{ action: SessionConflictAction }>).detail.action);
    });

    const buttons = [...(el.shadowRoot?.querySelectorAll('button') ?? [])];
    buttons.find((b) => b.textContent?.includes('Open as Copy'))!.click();
    buttons.find((b) => b.textContent?.includes('Take Over Here'))!.click();
    buttons.find((b) => b.textContent?.includes('View Read-Only'))!.click();
    buttons.find((b) => b.textContent?.includes('Back to Start'))!.click();

    // @close-modal in tab_lock maps to view_read_only
    el.shadowRoot
      ?.querySelector('sbus-modal')
      ?.dispatchEvent(new CustomEvent('close-modal', { bubbles: true, composed: true }));

    expect(resolved).toEqual([
      'open_as_copy',
      'take_over',
      'view_read_only',
      'back_to_start',
      'view_read_only',
    ]);
  });

  it('renders same_file conflict with safe View Read-Only focus and @close-modal -> back_to_start', async () => {
    const el = document.createElement('sbus-session-conflict-dialog') as SbusSessionConflictDialog;
    el.open = true;
    el.conflict = {
      reason: 'same_file',
      docId: 'doc-same',
      message: 'This file is already open in another tab.',
      fileName: 'tour.wss',
    };
    document.body.append(el);
    await flushDialogUpdates(el);

    const modal = el.shadowRoot?.querySelector('sbus-modal');
    expect(modal?.modalTitle).toBe('File Already Open in This Session');

    const readOnlyBtn = el.shadowRoot?.querySelector<HTMLButtonElement>(
      '[data-action="view_read_only"]',
    );
    expect(el.shadowRoot?.activeElement).toBe(readOnlyBtn);

    const resolved: SessionConflictAction[] = [];
    el.addEventListener('sbus-conflict-resolve', (ev) => {
      resolved.push((ev as CustomEvent<{ action: SessionConflictAction }>).detail.action);
    });

    el.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="reload_from_disk"]')?.click();
    el.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="open_as_copy"]')?.click();
    modal?.dispatchEvent(new CustomEvent('close-modal', { bubbles: true, composed: true }));

    expect(resolved).toEqual(['reload_from_disk', 'open_as_copy', 'back_to_start']);
  });

  it('renders external_disk_change conflict with safe Cancel focus (never overwrite_disk) and @close-modal -> dismiss', async () => {
    const el = document.createElement('sbus-session-conflict-dialog') as SbusSessionConflictDialog;
    el.open = true;
    el.conflict = {
      reason: 'external_disk_change',
      docId: 'doc-ext',
      message: 'Disk contents changed outside this tab.',
      fileName: 'show.json',
    };
    document.body.append(el);
    await flushDialogUpdates(el);

    const modal = el.shadowRoot?.querySelector('sbus-modal');
    expect(modal?.modalTitle).toBe('File Changed on Disk');

    const cancelBtn = el.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="dismiss"]');
    const overwriteBtn = el.shadowRoot?.querySelector<HTMLButtonElement>(
      '[data-action="overwrite_disk"]',
    );
    expect(cancelBtn).not.toBeNull();
    expect(overwriteBtn).not.toBeNull();
    expect(el.shadowRoot?.activeElement).toBe(cancelBtn);
    expect(el.shadowRoot?.activeElement).not.toBe(overwriteBtn);

    const resolved: SessionConflictAction[] = [];
    el.addEventListener('sbus-conflict-resolve', (ev) => {
      resolved.push((ev as CustomEvent<{ action: SessionConflictAction }>).detail.action);
    });

    el.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="save_as_copy"]')?.click();
    el.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="reload_from_disk"]')?.click();
    overwriteBtn?.click();
    cancelBtn?.click();
    modal?.dispatchEvent(new CustomEvent('close-modal', { bubbles: true, composed: true }));

    expect(resolved).toEqual([
      'save_as_copy',
      'reload_from_disk',
      'overwrite_disk',
      'dismiss',
      'dismiss',
    ]);
  });

  it('renders slot="extra-actions" directly after .sbus-conflict-btn-left across modes', async () => {
    const el = document.createElement('sbus-session-conflict-dialog') as SbusSessionConflictDialog;
    const extraBtn = document.createElement('button');
    extraBtn.type = 'button';
    extraBtn.slot = 'extra-actions';
    extraBtn.textContent = 'Compare Changes…';
    el.appendChild(extraBtn);

    el.open = true;
    el.conflict = {
      reason: 'external_disk_change',
      docId: 'doc-merge',
      message: 'Remote file updated.',
    };
    document.body.append(el);
    await flushDialogUpdates(el);

    const footerRow = el.shadowRoot?.querySelector('.sbus-conflict-actions');
    expect(footerRow).not.toBeNull();
    const children = [...(footerRow?.children ?? [])];
    expect(children[0]?.classList.contains('sbus-conflict-btn-left')).toBe(true);
    expect(children[1]?.tagName.toLowerCase()).toBe('slot');
    expect(children[1]?.getAttribute('name')).toBe('extra-actions');

    const slot = children[1] as HTMLSlotElement;
    expect(slot.assignedElements({ flatten: true })).toEqual([extraBtn]);
  });
});
