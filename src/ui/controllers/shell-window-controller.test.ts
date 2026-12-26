// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import type { ReactiveControllerHost } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LazyElementController, clearLazyLoadEntry, loadOnce } from './lazy-load.js';
import {
  PRELOAD_OFFLINE_MESSAGE,
  SW_UPDATE_READY_MESSAGE,
  ShellWindowController,
  blurFocusedNumberInputOnWheel,
  type WcoTitlebarGeometry,
} from './shell-window-controller.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('ShellWindowController', () => {
  it('tracks WCO visibility and computes safe titlebar insets from geometry snapshots', () => {
    let wcoCb: ((state: boolean | WcoTitlebarGeometry) => void) | undefined;
    const prevWin = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      innerWidth: 1512,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    const unsubSpy = vi.fn(() => {});
    const requestUpdate = vi.fn(() => {});
    const host: ReactiveControllerHost = {
      addController: vi.fn(),
      removeController: vi.fn(),
      requestUpdate,
      updateComplete: Promise.resolve(true),
    };

    try {
      const ctrl = new ShellWindowController(host, {
        observeWco: (cb) => {
          wcoCb = cb;
          return unsubSpy;
        },
      });

      ctrl.hostConnected();
      expect(ctrl.wcoVisible).toBe(false);

      wcoCb?.({ visible: true, x: 76, y: 0, width: 1318, height: 38 });
      expect(ctrl.wcoVisible).toBe(true);
      expect(ctrl.wcoInsets).toEqual({
        left: 76,
        right: 118,
        top: 0,
        height: 38,
      });
      expect(requestUpdate).toHaveBeenCalledTimes(1);

      wcoCb?.({ visible: false, x: 0, y: 0, width: 0, height: 0 });
      expect(ctrl.wcoVisible).toBe(false);
      expect(ctrl.wcoInsets).toEqual({ left: 0, right: 0, top: 0, height: 0 });

      ctrl.hostDisconnected();
      expect(unsubSpy).toHaveBeenCalledTimes(1);
    } finally {
      (globalThis as { window?: unknown }).window = prevWin;
    }
  });

  it('tracks staged SW updates and flushes persistence before applying update', () => {
    let swCb: ((apply: () => void) => void) | undefined;
    const applySpy = vi.fn();
    const flushSpy = vi.fn();
    const requestUpdate = vi.fn(() => {});
    const host: ReactiveControllerHost = {
      addController: vi.fn(),
      removeController: vi.fn(),
      requestUpdate,
      updateComplete: Promise.resolve(true),
    };

    const ctrl = new ShellWindowController(host, {
      onFlushPersistence: flushSpy,
      observeSwUpdate: (cb) => {
        swCb = cb;
        return () => {};
      },
    });

    ctrl.hostConnected();
    expect(ctrl.swUpdateReady).toBe(false);

    swCb?.(applySpy);
    expect(ctrl.swUpdateReady).toBe(true);
    expect(requestUpdate).toHaveBeenCalledTimes(1);

    ctrl.applyServiceWorkerUpdate();
    expect(flushSpy).toHaveBeenCalledTimes(1);
    expect(applySpy).toHaveBeenCalledTimes(1);
    ctrl.hostDisconnected();
  });

  it('blurs focused number inputs across composedPath on wheel without touching unfocused or text inputs', () => {
    const focusedNumberBlur = vi.fn();
    const focusedNumber = {
      tagName: 'INPUT',
      type: 'number',
      getRootNode: () => ({ activeElement: focusedNumber }),
      blur: focusedNumberBlur,
    };

    expect(
      blurFocusedNumberInputOnWheel({
        composedPath: () => [focusedNumber, { tagName: 'DIV' }],
      }),
    ).toBe(true);
    expect(focusedNumberBlur).toHaveBeenCalledTimes(1);

    const unfocusedNumberBlur = vi.fn();
    const unfocusedNumber = {
      tagName: 'INPUT',
      type: 'number',
      getRootNode: () => ({ activeElement: null }),
      matches: () => false,
      blur: unfocusedNumberBlur,
    };
    expect(
      blurFocusedNumberInputOnWheel({
        composedPath: () => [unfocusedNumber],
      }),
    ).toBe(false);
    expect(unfocusedNumberBlur).not.toHaveBeenCalled();

    const textBlur = vi.fn();
    const focusedText = {
      tagName: 'INPUT',
      type: 'text',
      getRootNode: () => ({ activeElement: focusedText }),
      blur: textBlur,
    };
    expect(
      blurFocusedNumberInputOnWheel({
        composedPath: () => [focusedText],
      }),
    ).toBe(false);
    expect(textBlur).not.toHaveBeenCalled();
  });

  it('observes vite:preloadError without calling preventDefault(), sets swUpdateReady, flushes persistence, and falls back to reload', () => {
    const flushSpy = vi.fn();
    const requestUpdate = vi.fn(() => {});
    const host: ReactiveControllerHost = {
      addController: vi.fn(),
      removeController: vi.fn(),
      requestUpdate,
      updateComplete: Promise.resolve(true),
    };

    const reloadSpy = vi.fn();
    const origLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { reload: reloadSpy },
    });

    try {
      const ctrl = new ShellWindowController(host, {
        onFlushPersistence: flushSpy,
      });
      ctrl.hostConnected();
      expect(ctrl.swUpdateReady).toBe(false);

      const preloadEvent = new Event('vite:preloadError', { cancelable: true });
      window.dispatchEvent(preloadEvent);

      // Must NOT preventDefault() so Vite's __vitePreload rethrows to loadOnce / LazyElementController
      expect(preloadEvent.defaultPrevented).toBe(false);
      expect(ctrl.swUpdateReady).toBe(true);
      expect(ctrl.swUpdateDismissed).toBe(false);
      expect(ctrl.preloadErrorOffline).toBe(false);
      expect(ctrl.updateOrOfflineMessage).toBe(SW_UPDATE_READY_MESSAGE);
      expect(requestUpdate).toHaveBeenCalledTimes(1);

      // Dismissing hides the banner message while keeping swUpdateReady true for Help/About
      ctrl.dismissServiceWorkerUpdate();
      expect(ctrl.swUpdateReady).toBe(true);
      expect(ctrl.swUpdateDismissed).toBe(true);
      expect(ctrl.updateOrOfflineMessage).toBeNull();
      expect(requestUpdate).toHaveBeenCalledTimes(2);

      // A subsequent online preload error re-surfaces the banner
      window.dispatchEvent(new Event('vite:preloadError', { cancelable: true }));
      expect(ctrl.swUpdateDismissed).toBe(false);
      expect(ctrl.updateOrOfflineMessage).toBe(SW_UPDATE_READY_MESSAGE);
      expect(requestUpdate).toHaveBeenCalledTimes(3);

      // No waiting SW apply callback was registered, so applying update flushes persistence and reloads
      ctrl.applyServiceWorkerUpdate();
      expect(flushSpy).toHaveBeenCalledTimes(1);
      expect(reloadSpy).toHaveBeenCalledTimes(1);

      ctrl.hostDisconnected();

      // After disconnect, vite:preloadError is no longer observed by this controller
      const freshCtrl = new ShellWindowController(host, { handlePreloadError: false });
      freshCtrl.hostConnected();
      const afterDisconnectEvent = new Event('vite:preloadError', { cancelable: true });
      window.dispatchEvent(afterDisconnectEvent);
      expect(afterDisconnectEvent.defaultPrevented).toBe(false);
      expect(requestUpdate).toHaveBeenCalledTimes(3);
      freshCtrl.hostDisconnected();
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: origLocation,
      });
    }
  });

  it('allows fake __vitePreload wrapper to rethrow cancelable vite:preloadError into loadOnce and LazyElementController', async () => {
    const key = 'swc-fake-vite-preload-key';
    clearLazyLoadEntry(key);
    const requestUpdate = vi.fn(() => {});
    const host: ReactiveControllerHost = {
      addController: vi.fn(),
      removeController: vi.fn(),
      requestUpdate,
      updateComplete: Promise.resolve(true),
    };
    const shellCtrl = new ShellWindowController(host, {});
    shellCtrl.hostConnected();

    let lastPreloadEvent: Event | null = null;
    async function fakeVitePreload(loadChunk: () => Promise<unknown>): Promise<unknown> {
      try {
        return await loadChunk();
      } catch (err) {
        const event = new Event('vite:preloadError', { cancelable: true });
        lastPreloadEvent = event;
        window.dispatchEvent(event);
        if (!event.defaultPrevented) {
          throw err;
        }
        return undefined;
      }
    }

    try {
      await expect(
        loadOnce(
          key,
          () =>
            fakeVitePreload(async () =>
              Promise.reject(new Error('Failed to fetch dynamically imported module')),
            ),
          { maxRetries: 0, baseDelayMs: 0 },
        ),
      ).rejects.toThrow('Failed to fetch dynamically imported module');

      expect(lastPreloadEvent?.defaultPrevented).toBe(false);
      expect(shellCtrl.swUpdateReady).toBe(true);

      clearLazyLoadEntry(key);
      const lazyCtrl = new LazyElementController(host, {
        loaders: {
          panel: () => fakeVitePreload(async () => Promise.reject(new Error('Chunk 404'))),
        },
        retry: { maxRetries: 0, baseDelayMs: 0 },
      });
      await lazyCtrl.ensure('panel');
      expect(lazyCtrl.hasError('panel')).toBe(true);
      expect(lazyCtrl.isReady('panel')).toBe(false);
    } finally {
      clearLazyLoadEntry(key);
      clearLazyLoadEntry('panel');
      shellCtrl.hostDisconnected();
    }
  });

  it('separates offline preload errors from swUpdateReady and clears preloadErrorOffline on online', () => {
    let onlineState = false;
    vi.stubGlobal('navigator', {
      get onLine() {
        return onlineState;
      },
    });

    const requestUpdate = vi.fn(() => {});
    const host: ReactiveControllerHost = {
      addController: vi.fn(),
      removeController: vi.fn(),
      requestUpdate,
      updateComplete: Promise.resolve(true),
    };

    const ctrl = new ShellWindowController(host, {});
    ctrl.hostConnected();
    expect(ctrl.isOffline).toBe(true);
    expect(ctrl.preloadErrorOffline).toBe(false);
    expect(ctrl.swUpdateReady).toBe(false);
    expect(ctrl.updateOrOfflineMessage).toBeNull();

    // Preload error while offline sets preloadErrorOffline without falsely claiming swUpdateReady
    const offlinePreloadEv = new Event('vite:preloadError', { cancelable: true });
    window.dispatchEvent(offlinePreloadEv);
    expect(offlinePreloadEv.defaultPrevented).toBe(false);
    expect(ctrl.isOffline).toBe(true);
    expect(ctrl.preloadErrorOffline).toBe(true);
    expect(ctrl.swUpdateReady).toBe(false);
    expect(ctrl.updateOrOfflineMessage).toBe(PRELOAD_OFFLINE_MESSAGE);

    // Coming back online clears isOffline and preloadErrorOffline
    onlineState = true;
    window.dispatchEvent(new Event('online'));
    expect(ctrl.isOffline).toBe(false);
    expect(ctrl.preloadErrorOffline).toBe(false);
    expect(ctrl.swUpdateReady).toBe(false);
    expect(ctrl.updateOrOfflineMessage).toBeNull();

    // Going offline updates isOffline
    onlineState = false;
    window.dispatchEvent(new Event('offline'));
    expect(ctrl.isOffline).toBe(true);

    // Preload error while online sets swUpdateReady
    onlineState = true;
    window.dispatchEvent(new Event('online'));
    window.dispatchEvent(new Event('vite:preloadError', { cancelable: true }));
    expect(ctrl.swUpdateReady).toBe(true);
    expect(ctrl.preloadErrorOffline).toBe(false);
    expect(ctrl.updateOrOfflineMessage).toBe(SW_UPDATE_READY_MESSAGE);

    ctrl.hostDisconnected();
  });
});
