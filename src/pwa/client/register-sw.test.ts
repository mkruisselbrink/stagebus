// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ScreenWakeLockController,
  getWindowControlsOverlaySnapshot,
  observeWindowControlsOverlay,
} from './index.js';
import {
  observeServiceWorkerUpdate,
  registerOfflineServiceWorker,
  requestPersistentStorage,
  resetStagedServiceWorkerUpdateForTests,
  resolveServiceWorkerPaths,
  subscribeOnlineStatus,
} from './register-sw.js';

describe('registerOfflineServiceWorker', () => {
  beforeEach(() => {
    resetStagedServiceWorkerUpdateForTests();
  });

  it('registers the Service Worker safely and handles unsupported or failing environments', async () => {
    const registerSpy = vi.fn().mockResolvedValue({});
    expect(await registerOfflineServiceWorker({ register: registerSpy }, '/sw.js')).toBe(true);
    expect(registerSpy).toHaveBeenCalledWith('/sw.js', { scope: '/' });

    expect(await registerOfflineServiceWorker(undefined)).toBe(false);
    const failingSpy = vi.fn().mockRejectedValue(new Error('SW blocked'));
    expect(await registerOfflineServiceWorker({ register: failingSpy })).toBe(false);
  });

  it('notifies observers when a staged Service Worker is waiting, auto-sends SKIP_WAITING_IF_SOLO on boot, and posts SKIP_WAITING on apply', async () => {
    const postMessage = vi.fn();
    const addContainerListener = vi.fn();
    const registerSpy = vi.fn().mockResolvedValue({
      waiting: { state: 'installed', postMessage },
    });

    let applyFn: (() => void) | undefined;
    const unsub = observeServiceWorkerUpdate((apply) => {
      applyFn = apply;
    });

    await registerOfflineServiceWorker({
      controller: {},
      register: registerSpy,
      addEventListener: addContainerListener,
    });

    expect(postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING_IF_SOLO' });
    expect(applyFn).toBeTypeOf('function');
    applyFn?.();
    expect(postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(addContainerListener).toHaveBeenCalledWith('controllerchange', expect.any(Function), {
      once: true,
    });
    unsub();
  });

  it('respects autoApplyOnBoot: false and skips SKIP_WAITING_IF_SOLO on boot', async () => {
    const postMessage = vi.fn();
    const registerSpy = vi.fn().mockResolvedValue({
      waiting: { state: 'installed', postMessage },
    });

    await registerOfflineServiceWorker(
      {
        controller: {},
        register: registerSpy,
        addEventListener: vi.fn(),
      },
      { autoApplyOnBoot: false },
    );

    expect(postMessage).not.toHaveBeenCalledWith({ type: 'SKIP_WAITING_IF_SOLO' });
  });

  it('does not auto-apply again within the sessionStorage cooldown window', async () => {
    const storageMap = new Map<string, string>();
    const origSessionStorage = globalThis.sessionStorage;
    Object.defineProperty(globalThis, 'sessionStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => storageMap.get(k) ?? null,
        setItem: (k: string, v: string) => storageMap.set(k, v),
      },
    });
    try {
      storageMap.set('stagebus:sw-auto-apply-ts', String(Date.now()));
      const postMessage = vi.fn();
      const registerSpy = vi.fn().mockResolvedValue({
        waiting: { state: 'installed', postMessage },
      });

      await registerOfflineServiceWorker({
        controller: {},
        register: registerSpy,
        addEventListener: vi.fn(),
      });

      expect(postMessage).not.toHaveBeenCalledWith({ type: 'SKIP_WAITING_IF_SOLO' });
    } finally {
      Object.defineProperty(globalThis, 'sessionStorage', {
        configurable: true,
        value: origSessionStorage,
      });
    }
  });

  it('requests persistent storage safely across granted, rejected, and unsupported environments', async () => {
    expect(await requestPersistentStorage(undefined)).toBe(false);
    expect(await requestPersistentStorage({})).toBe(false);
    expect(await requestPersistentStorage({ persist: vi.fn().mockResolvedValue(true) })).toBe(true);
    expect(await requestPersistentStorage({ persist: vi.fn().mockResolvedValue(false) })).toBe(
      false,
    );
    expect(
      await requestPersistentStorage({ persist: vi.fn().mockRejectedValue(new Error('denied')) }),
    ).toBe(false);
  });

  it('subscribes to online/offline events and cleans up on unsubscribe', () => {
    const listeners = new Map<string, Set<() => void>>();
    const mockTarget = {
      addEventListener: vi.fn((type: 'online' | 'offline', fn: () => void) => {
        let set = listeners.get(type);
        if (!set) {
          set = new Set();
          listeners.set(type, set);
        }
        set.add(fn);
      }),
      removeEventListener: vi.fn((type: 'online' | 'offline', fn: () => void) => {
        listeners.get(type)?.delete(fn);
      }),
    };

    const events: boolean[] = [];
    const unsub = subscribeOnlineStatus((online) => events.push(online), mockTarget);

    for (const fn of listeners.get('offline') ?? []) fn();
    for (const fn of listeners.get('online') ?? []) fn();
    expect(events).toEqual([false, true]);

    unsub();
    for (const fn of listeners.get('offline') ?? []) fn();
    expect(events).toEqual([false, true]);

    // Safe no-op when target is unavailable
    expect(() => subscribeOnlineStatus(() => {}, undefined)()).not.toThrow();
  });

  it('re-exports ScreenWakeLockController and WCO helpers from stagebus/pwa/client', () => {
    const ctrl = new ScreenWakeLockController({ wakeLock: null, doc: null });
    expect(ctrl.isSupported).toBe(false);
    expect(getWindowControlsOverlaySnapshot({})).toEqual({
      visible: false,
      x: 0,
      y: 0,
      width: 0,
      height: 0,
    });
    expect(observeWindowControlsOverlay).toBeTypeOf('function');
  });

  it('resolves Service Worker scriptUrl and scope from baseUrl', async () => {
    expect(resolveServiceWorkerPaths()).toEqual({ scriptUrl: '/sw.js', scope: '/' });
    expect(resolveServiceWorkerPaths('./')).toEqual({ scriptUrl: '/sw.js', scope: '/' });
    expect(resolveServiceWorkerPaths('/TwinEntry/')).toEqual({
      scriptUrl: '/TwinEntry/sw.js',
      scope: '/TwinEntry/',
    });
    expect(resolveServiceWorkerPaths('sub/app')).toEqual({
      scriptUrl: '/sub/app/sw.js',
      scope: '/sub/app/',
    });

    const registerSpy = vi.fn().mockResolvedValue({});
    expect(
      await registerOfflineServiceWorker({ register: registerSpy }, { baseUrl: '/TwinEntry/' }),
    ).toBe(true);
    expect(registerSpy).toHaveBeenCalledWith('/TwinEntry/sw.js', { scope: '/TwinEntry/' });
  });
});
