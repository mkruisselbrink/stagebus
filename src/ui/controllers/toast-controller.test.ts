// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import type { ReactiveControllerHost } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { announce, supportsAriaNotify } from './announce.js';
import { ToastController } from './toast-controller.js';

function createMockHost(): ReactiveControllerHost & {
  readonly requestUpdateSpy: ReturnType<typeof vi.fn<() => void>>;
} {
  const requestUpdateSpy = vi.fn<() => void>();
  return {
    addController() {},
    removeController() {},
    requestUpdate: requestUpdateSpy,
    requestUpdateSpy,
    updateComplete: Promise.resolve(true),
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('ToastController & announce', () => {
  it('supports defaultDurationMs=0 manual mode and explicit per-call durations', () => {
    vi.useFakeTimers();
    const host = createMockHost();
    const ctrl = new ToastController(host);

    ctrl.show('Manual notice', 'info');
    expect(ctrl.message).toBe('Manual notice');
    expect(ctrl.variant).toBe('info');
    expect(ctrl.durationMs).toBe(0);
    expect(ctrl.seq).toBe(1);

    vi.advanceTimersByTime(10000);
    expect(ctrl.message).toBe('Manual notice');

    // Explicit positive duration auto-dismisses
    ctrl.show('Auto notice', 'success', 1500);
    expect(ctrl.durationMs).toBe(1500);
    expect(ctrl.seq).toBe(2);
    vi.advanceTimersByTime(1499);
    expect(ctrl.message).toBe('Auto notice');
    vi.advanceTimersByTime(1);
    expect(ctrl.message).toBe('');

    // Explicit <= 0 disables auto-dismiss even when defaultDurationMs > 0
    const timedCtrl = new ToastController(host, { defaultDurationMs: 4500, errorDurationMs: 8000 });
    timedCtrl.show('Sticky error', 'error', 0);
    expect(timedCtrl.durationMs).toBe(0);
    vi.advanceTimersByTime(10000);
    expect(timedCtrl.message).toBe('Sticky error');
  });

  it('uses defaultDurationMs / errorDurationMs when durationMs is omitted and supports pause/resume', () => {
    vi.useFakeTimers();
    const host = createMockHost();
    const ctrl = new ToastController(host, { defaultDurationMs: 4500, errorDurationMs: 8000 });

    ctrl.show('Saved', 'success');
    expect(ctrl.durationMs).toBe(4500);
    ctrl.pause();
    expect(ctrl.paused).toBe(true);
    vi.advanceTimersByTime(6000);
    expect(ctrl.message).toBe('Saved');

    ctrl.resume();
    expect(ctrl.paused).toBe(false);
    vi.advanceTimersByTime(4500);
    expect(ctrl.message).toBe('');

    ctrl.show('Failed', 'error');
    expect(ctrl.durationMs).toBe(8000);
    vi.advanceTimersByTime(7999);
    expect(ctrl.message).toBe('Failed');
    vi.advanceTimersByTime(1);
    expect(ctrl.message).toBe('');
  });

  it('reports supportsAriaNotify and invokes document.ariaNotify when present', () => {
    expect(supportsAriaNotify()).toBe(false);
    expect(announce('Hello')).toBe(false);

    const ariaNotify = vi.fn();
    const prevDoc = (globalThis as { document?: unknown }).document;
    (globalThis as { document?: unknown }).document = { ariaNotify };
    try {
      expect(supportsAriaNotify()).toBe(true);
      expect(announce('Alert!', 'high')).toBe(true);
      expect(ariaNotify).toHaveBeenCalledWith('Alert!', { priority: 'high' });
    } finally {
      (globalThis as { document?: unknown }).document = prevDoc;
    }
  });
});
