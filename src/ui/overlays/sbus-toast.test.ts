// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../define/sbus-modal.js';
import '../../define/sbus-toast.js';
import type { SbusModal } from './sbus-modal.js';
import type { SbusToast } from './sbus-toast.js';

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('sbus-toast', () => {
  it('renders live-region fallback, emits dismiss-toast on close click, and pauses on focusin/focusout', async () => {
    vi.useFakeTimers();
    const toast = document.createElement('sbus-toast') as SbusToast;
    const onDismiss = vi.fn();
    toast.addEventListener('dismiss-toast', onDismiss);
    document.body.appendChild(toast);

    toast.variant = 'success';
    toast.durationMs = 1000;
    toast.message = 'Export complete';
    await toast.updateComplete;

    const banner = toast.shadowRoot?.querySelector('.banner.success');
    expect(banner).not.toBeNull();
    const status = banner?.querySelector('span');
    expect(status?.getAttribute('role')).toBe('status');
    expect(status?.getAttribute('aria-live')).toBe('polite');

    banner?.dispatchEvent(new Event('focusin'));
    vi.advanceTimersByTime(1500);
    expect(toast.message).toBe('Export complete');

    banner?.dispatchEvent(new Event('focusout'));
    vi.advanceTimersByTime(1000);
    expect(toast.message).toBe('');
    expect(onDismiss).toHaveBeenCalledTimes(1);

    toast.durationMs = 0;
    toast.message = 'Manual toast';
    toast.seq = 2;
    await toast.updateComplete;
    toast.shadowRoot?.querySelector<HTMLButtonElement>('.dismiss-btn')?.click();
    await toast.updateComplete;
    expect(toast.message).toBe('');
    expect(onDismiss).toHaveBeenCalledTimes(2);
  });

  it('routes toasts into the topmost open sbus-modal', async () => {
    const modal = document.createElement('sbus-modal') as SbusModal;
    modal.modalTitle = 'Editor';
    modal.open = true;
    const toast = document.createElement('sbus-toast') as SbusToast;
    document.body.append(modal, toast);
    await modal.updateComplete;

    toast.variant = 'error';
    toast.message = 'Validation failed';
    await toast.updateComplete;
    await new Promise<void>((resolve) => {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => resolve());
      } else {
        resolve();
      }
    });
    await modal.updateComplete;

    expect(modal.shadowRoot?.querySelector('.modal-toast.error')).not.toBeNull();
    expect(toast.message).toBe('');
  });
});
