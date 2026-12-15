// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import {
  ScreenWakeLockController,
  type VisibilityDocumentLike,
  type VisibilityStateLike,
  type WakeLockApiLike,
  type WakeLockSentinelLike,
} from './wake-lock.js';

function createMockDoc(initialState: VisibilityStateLike = 'visible') {
  let visibilityState: VisibilityStateLike = initialState;
  const listeners = new Set<() => void>();
  const doc: VisibilityDocumentLike = {
    get visibilityState() {
      return visibilityState;
    },
    addEventListener: vi.fn((_type, listener) => {
      listeners.add(listener);
    }),
    removeEventListener: vi.fn((_type, listener) => {
      listeners.delete(listener);
    }),
  };
  return {
    doc,
    setVisibility(next: VisibilityStateLike) {
      visibilityState = next;
      for (const l of listeners) l();
    },
    listenerCount: () => listeners.size,
  };
}

function createMockSentinel() {
  let released = false;
  const releaseListeners = new Set<() => void>();
  const sentinel: WakeLockSentinelLike = {
    get released() {
      return released;
    },
    release: vi.fn(async () => {
      released = true;
    }),
    addEventListener: vi.fn((_type, listener) => {
      releaseListeners.add(listener);
    }),
    removeEventListener: vi.fn((_type, listener) => {
      releaseListeners.delete(listener);
    }),
  };
  return {
    sentinel,
    triggerOsRelease() {
      released = true;
      for (const l of releaseListeners) l();
    },
  };
}

describe('ScreenWakeLockController', () => {
  it('reports unsupported cleanly when wakeLock API is absent', async () => {
    const onChange = vi.fn();
    const ctrl = new ScreenWakeLockController({ wakeLock: null, doc: null, onChange });
    expect(ctrl.isSupported).toBe(false);
    expect(ctrl.isActive).toBe(false);
    await ctrl.setDesired(true);
    expect(ctrl.isActive).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('acquires, releases, and re-acquires on visibilitychange', async () => {
    const first = createMockSentinel();
    const second = createMockSentinel();
    const request = vi
      .fn<WakeLockApiLike['request']>()
      .mockResolvedValueOnce(first.sentinel)
      .mockResolvedValueOnce(second.sentinel);
    const mockDoc = createMockDoc('visible');
    const changes: boolean[] = [];

    const ctrl = new ScreenWakeLockController({
      wakeLock: { request },
      doc: mockDoc.doc,
      onChange: (active) => changes.push(active),
    });

    expect(ctrl.isSupported).toBe(true);
    await ctrl.setDesired(true);
    expect(ctrl.isActive).toBe(true);
    expect(changes).toEqual([true]);
    expect(mockDoc.listenerCount()).toBe(1);

    // Simulate OS releasing wake lock when tab backgrounds, then returning to foreground
    mockDoc.setVisibility('hidden');
    first.triggerOsRelease();
    expect(ctrl.isActive).toBe(false);
    expect(changes).toEqual([true, false]);

    mockDoc.setVisibility('visible');
    await Promise.resolve();
    await Promise.resolve();
    expect(request).toHaveBeenCalledTimes(2);
    expect(ctrl.isActive).toBe(true);
    expect(changes).toEqual([true, false, true]);

    await ctrl.setDesired(false);
    expect(ctrl.isActive).toBe(false);
    expect(second.sentinel.release).toHaveBeenCalledTimes(1);
    expect(mockDoc.listenerCount()).toBe(0);
    expect(changes).toEqual([true, false, true, false]);
  });

  it('handles request rejections and in-flight cancellation gracefully', async () => {
    const changes: boolean[] = [];
    const failing = new ScreenWakeLockController({
      wakeLock: { request: vi.fn().mockRejectedValue(new Error('Low power mode')) },
      doc: createMockDoc('visible').doc,
      onChange: (active) => changes.push(active),
    });
    await failing.setDesired(true);
    expect(failing.isActive).toBe(false);
    expect(changes).toEqual([false]);

    // In-flight cancellation: setDesired(false) before request() resolves
    let resolveReq!: (s: WakeLockSentinelLike) => void;
    const inflight = createMockSentinel();
    const ctrl = new ScreenWakeLockController({
      wakeLock: {
        request: () => new Promise<WakeLockSentinelLike>((r) => (resolveReq = r)),
      },
      doc: createMockDoc('visible').doc,
    });
    const pending = ctrl.setDesired(true);
    ctrl.dispose();
    resolveReq(inflight.sentinel);
    await pending;
    expect(inflight.sentinel.release).toHaveBeenCalledTimes(1);
    expect(ctrl.isActive).toBe(false);
  });
});
