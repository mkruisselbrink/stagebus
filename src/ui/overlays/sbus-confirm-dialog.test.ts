// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../define/sbus-confirm-dialog.js';
import {
  requestConfirmDialog,
  requestPromptDialog,
  type SbusConfirmDialog,
} from './sbus-confirm-dialog.js';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('sbus-confirm-dialog', () => {
  it('supports declarative props, danger-tone Cancel focus, and sbus-confirm / sbus-cancel events', async () => {
    const dlg = document.createElement('sbus-confirm-dialog') as SbusConfirmDialog;
    dlg.modalTitle = 'Delete Scene';
    dlg.message = 'This cannot be undone.';
    dlg.confirmLabel = 'Delete';
    dlg.danger = true;
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    dlg.addEventListener('sbus-confirm', onConfirm);
    dlg.addEventListener('sbus-cancel', onCancel);
    document.body.appendChild(dlg);

    dlg.open = true;
    await dlg.updateComplete;
    await dlg.shadowRoot?.querySelector('sbus-modal')?.updateComplete;
    await Promise.resolve();

    const okBtn = dlg.shadowRoot?.querySelector<HTMLButtonElement>(
      '[data-testid="confirm-ok-btn"]',
    );
    const cancelBtn = dlg.shadowRoot?.querySelector<HTMLButtonElement>(
      '[data-testid="confirm-cancel-btn"]',
    );
    expect(okBtn?.className).toContain('sbus-btn-danger');
    expect(dlg.shadowRoot?.activeElement).toBe(cancelBtn);

    cancelBtn?.click();
    await dlg.updateComplete;
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(dlg.open).toBe(false);

    dlg.open = true;
    await dlg.updateComplete;
    await dlg.shadowRoot?.querySelector('sbus-modal')?.updateComplete;
    await Promise.resolve();
    dlg.shadowRoot?.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    await dlg.updateComplete;
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('resolves non-blocking requestConfirmDialog and requestPromptDialog promises', async () => {
    const dlg = document.createElement('sbus-confirm-dialog') as SbusConfirmDialog;
    document.body.appendChild(dlg);
    await dlg.updateComplete;

    const confirmPromise = requestConfirmDialog({
      title: 'Reset Mixer',
      message: 'Zero all faders?',
      tone: 'warning',
    });
    await dlg.updateComplete;
    dlg.shadowRoot?.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(await confirmPromise).toBe(true);

    const promptPromise = requestPromptDialog({
      title: 'Rename Act',
      message: 'Enter new act name:',
      defaultValue: 'Headliner',
    });
    await dlg.updateComplete;
    const input = dlg.shadowRoot?.querySelector<HTMLInputElement>(
      '[data-testid="prompt-value-input"]',
    );
    expect(input?.value).toBe('Headliner');
    if (input) {
      input.value = 'Encore Set';
      input.dispatchEvent(new Event('input'));
    }
    dlg.shadowRoot?.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(await promptPromise).toBe('Encore Set');
  });
});
