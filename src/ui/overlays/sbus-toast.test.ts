// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../define/sbus-modal.js';
import '../../define/sbus-toast.js';
import {
  getTopOpenModal,
  registerOpenModal,
  unregisterOpenModal,
  type ModalToastHost,
} from './modal-stack.js';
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

  it('decouples sbus-toast.ts from sbus-modal.ts and delegates timer/pause/announce to ToastController', async () => {
    const toastSource = fs.readFileSync(path.join(import.meta.dirname, 'sbus-toast.ts'), 'utf8');
    expect(toastSource).not.toMatch(/(?:import|from)\s+['"][^\n'"]*sbus-modal[^\n'"]*['"]/);
    expect(toastSource).not.toContain('SbusModal');
    expect(toastSource).toContain('./modal-stack.js');
    expect(toastSource).toContain('../controllers/toast-controller.js');

    vi.useFakeTimers();
    const ariaNotify = vi.fn();
    (document as unknown as { ariaNotify?: unknown }).ariaNotify = ariaNotify;
    try {
      const toast = document.createElement('sbus-toast') as SbusToast;
      const onDismiss = vi.fn();
      toast.addEventListener('dismiss-toast', onDismiss);
      document.body.appendChild(toast);

      toast.variant = 'info';
      toast.durationMs = 1000;
      toast.message = 'Saved';
      toast.seq = 1;
      await toast.updateComplete;
      expect(ariaNotify).toHaveBeenCalledWith('Saved', { priority: 'normal' });

      // Hover pauses timer; mouseleave resumes; seq bump resets timer for same message
      const banner = toast.shadowRoot?.querySelector('.banner');
      banner?.dispatchEvent(new Event('mouseenter'));
      vi.advanceTimersByTime(1500);
      expect(toast.message).toBe('Saved');

      banner?.dispatchEvent(new Event('mouseleave'));
      vi.advanceTimersByTime(600);
      expect(toast.message).toBe('Saved');

      // Re-triggering with incremented seq resets timer & re-announces
      toast.seq = 2;
      await toast.updateComplete;
      expect(ariaNotify).toHaveBeenCalledTimes(2);
      vi.advanceTimersByTime(600);
      expect(toast.message).toBe('Saved');
      vi.advanceTimersByTime(400);
      expect(toast.message).toBe('');
      expect(onDismiss).toHaveBeenCalledTimes(1);
    } finally {
      delete (document as unknown as { ariaNotify?: unknown }).ariaNotify;
    }
  });

  it('routes toasts via modal-stack getTopOpenModal across stacked ModalToastHost entries', async () => {
    const showFirst = vi.fn();
    const showSecond = vi.fn();
    const firstModal: ModalToastHost = {
      isConnected: true,
      open: true,
      showInlineToast: showFirst,
    };
    const secondModal: ModalToastHost = {
      isConnected: true,
      open: true,
      showInlineToast: showSecond,
    };

    registerOpenModal(firstModal);
    registerOpenModal(secondModal);
    expect(getTopOpenModal()).toBe(secondModal);

    const toast = document.createElement('sbus-toast') as SbusToast;
    document.body.appendChild(toast);
    toast.variant = 'success';
    toast.durationMs = 2000;
    toast.message = 'Routed to top modal';
    toast.seq = 1;
    await toast.updateComplete;
    await new Promise<void>((resolve) => {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => resolve());
      } else {
        resolve();
      }
    });

    expect(showSecond).toHaveBeenCalledWith('Routed to top modal', 'success', 2000);
    expect(showFirst).not.toHaveBeenCalled();
    expect(toast.message).toBe('');

    unregisterOpenModal(secondModal);
    expect(getTopOpenModal()).toBe(firstModal);
    unregisterOpenModal(firstModal);
    expect(getTopOpenModal()).toBeNull();
  });
});
