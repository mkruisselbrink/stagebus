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
  vi.restoreAllMocks();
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

  it('fails closed (false / null) with console.warn when no host is mounted', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const confirmResult = await requestConfirmDialog({
      title: 'Delete All',
      message: 'Proceed?',
      tone: 'danger',
    });
    expect(confirmResult).toBe(false);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('No <sbus-confirm-dialog> host mounted'),
    );

    const promptResult = await requestPromptDialog({
      title: 'Rename',
      message: 'Enter name:',
      defaultValue: 'FallbackShouldNotBeReturned',
    });
    expect(promptResult).toBeNull();
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('No <sbus-confirm-dialog> host mounted'),
    );
  });

  it('fails closed (false / null) with console.warn when dynamic import rejects', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const getSpy = vi.spyOn(customElements, 'get').mockReturnValue(undefined);
    vi.resetModules();
    vi.doMock('../../define/sbus-confirm-dialog.js', () => {
      throw new Error('Failed to fetch module');
    });

    try {
      const freshModule = await import('./sbus-confirm-dialog.js');
      const confirmResult = await freshModule.requestConfirmDialog({
        title: 'Delete All',
        message: 'Proceed?',
      });
      expect(confirmResult).toBe(false);

      const promptResult = await freshModule.requestPromptDialog({
        title: 'Rename',
        message: 'Enter name:',
        defaultValue: 'ShouldNotReturn',
      });
      expect(promptResult).toBeNull();

      expect(warnSpy).toHaveBeenCalledTimes(2);
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('Failed to load confirm dialog module'),
        expect.any(Error),
      );
    } finally {
      vi.doUnmock('../../define/sbus-confirm-dialog.js');
      getSpy.mockRestore();
      vi.resetModules();
    }
  });

  it('fails closed when host disconnects, cancels prior overlapping request, and handles sequential cancel/close', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const dlg = document.createElement('sbus-confirm-dialog') as SbusConfirmDialog;
    document.body.appendChild(dlg);
    await dlg.updateComplete;

    // Overlapping request #2 fails closed request #1 with false
    const p1 = requestConfirmDialog({ title: 'First', message: 'First?' });
    await dlg.updateComplete;
    const p2 = requestPromptDialog({ title: 'Second', message: 'Second?', defaultValue: 'abc' });
    expect(await p1).toBe(false);
    await dlg.updateComplete;

    // Dismissing prompt via cancel button resolves null
    dlg.shadowRoot?.querySelector<HTMLButtonElement>('[data-testid="confirm-cancel-btn"]')?.click();
    expect(await p2).toBeNull();
    await dlg.updateComplete;

    // Sequential confirm request cancelled via close-modal resolves false
    const p3 = requestConfirmDialog({ title: 'Third', message: 'Third?' });
    await dlg.updateComplete;
    dlg.shadowRoot
      ?.querySelector('sbus-modal')
      ?.dispatchEvent(new CustomEvent('close-modal', { bubbles: true, composed: true }));
    expect(await p3).toBe(false);

    // Disconnecting an open request resolves false and subsequent requests fail closed
    const p4 = requestConfirmDialog({ title: 'Open During Remove', message: 'Proceed?' });
    await dlg.updateComplete;
    dlg.remove();
    expect(await p4).toBe(false);

    expect(await requestConfirmDialog({ title: 'After Remove', message: 'Proceed?' })).toBe(false);
    expect(await requestPromptDialog({ title: 'After Remove', message: 'Name?' })).toBeNull();
    expect(warnSpy).toHaveBeenCalledTimes(2);
  });
});
