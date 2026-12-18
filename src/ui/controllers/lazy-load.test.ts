// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

import { LitElement, html, type ReactiveControllerHost } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LAZY_LOAD_FALLBACK_MESSAGE,
  LazyElementController,
  clearLazyLoadEntry,
  getLazyLoadState,
  loadOnce,
  prefetchOnHover,
  resetLazyLoadCacheForTests,
} from './lazy-load.js';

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

class LazyFallbackTestHost extends LitElement {
  public loader: () => Promise<unknown> = async () => 'ok';
  public onErrorSpy = vi.fn();
  public readonly lazy = new LazyElementController(this, {
    loaders: {
      panel: () => this.loader(),
    },
    retry: { maxRetries: 1, baseDelayMs: 0 },
    onError: (key, err) => this.onErrorSpy(key, err),
  });

  protected override render() {
    if (this.lazy.hasError('panel')) {
      return this.lazy.renderFallback('panel', { testId: 'panel-fallback' });
    }
    if (this.lazy.isReady('panel')) {
      return html`<div data-testid="panel-ready">Loaded</div>`;
    }
    return html`<div data-testid="panel-loading">Loading</div>`;
  }
}

if (!customElements.get('lazy-fallback-test-host')) {
  customElements.define('lazy-fallback-test-host', LazyFallbackTestHost);
}

afterEach(() => {
  resetLazyLoadCacheForTests();
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('stagebus/ui/lazy-load', () => {
  it('deduplicates concurrent loadOnce calls and caches loaded results without re-invoking loader', async () => {
    let resolveLoader!: (value: string) => void;
    const loader = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveLoader = resolve;
        }),
    );

    const p1 = loadOnce('chunk-a', loader);
    const p2 = loadOnce('chunk-a', loader);
    expect(p1).toBe(p2);
    expect(loader).toHaveBeenCalledTimes(1);
    expect(getLazyLoadState('chunk-a').status).toBe('loading');

    resolveLoader('loaded-value');
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toBe('loaded-value');
    expect(r2).toBe('loaded-value');
    expect(getLazyLoadState('chunk-a')).toEqual({
      status: 'loaded',
      error: null,
      attempts: 1,
    });

    // Subsequent call resolves from cache without calling loader again
    const r3 = await loadOnce('chunk-a', loader);
    expect(r3).toBe('loaded-value');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('shares in-flight retry/failure across concurrent loadOnce calls and clears promise for recovery', async () => {
    const loader = vi.fn(async () => {
      throw new Error('shared failure');
    });

    const p1 = loadOnce('shared-fail', loader, { maxRetries: 1, baseDelayMs: 0 });
    const p2 = loadOnce('shared-fail', loader, { maxRetries: 1, baseDelayMs: 0 });
    expect(p1).toBe(p2);

    const [r1, r2] = await Promise.allSettled([p1, p2]);
    expect(r1.status).toBe('rejected');
    expect(r2.status).toBe('rejected');
    expect(loader).toHaveBeenCalledTimes(2); // 1 initial + 1 retry shared across both callers
    expect(getLazyLoadState('shared-fail').status).toBe('error');

    const recovered = vi.fn(async () => 'ok-after-shared-fail');
    await expect(loadOnce('shared-fail', recovered)).resolves.toBe('ok-after-shared-fail');
    expect(recovered).toHaveBeenCalledTimes(1);
  });

  it('clears in-flight promise when loader throws synchronously with maxRetries: 0 so subsequent loadOnce can recover', async () => {
    const syncThrowLoader = vi.fn((): Promise<string> => {
      throw new Error('sync throw');
    });

    await expect(loadOnce('sync-fail', syncThrowLoader, { maxRetries: 0 })).rejects.toThrow(
      'sync throw',
    );
    expect(getLazyLoadState('sync-fail').status).toBe('error');

    const recoveredLoader = vi.fn(async () => 'recovered-after-sync-throw');
    await expect(loadOnce('sync-fail', recoveredLoader, { maxRetries: 0 })).resolves.toBe(
      'recovered-after-sync-throw',
    );
    expect(recoveredLoader).toHaveBeenCalledTimes(1);
    expect(getLazyLoadState('sync-fail').status).toBe('loaded');
  });

  it('retries with exponential backoff clamped by maxDelayMs and transitions to error on exhaustion', async () => {
    vi.useFakeTimers();
    const loader = vi.fn(async () => {
      throw 'network down';
    });

    const promise = loadOnce('chunk-backoff', loader, {
      maxRetries: 3,
      baseDelayMs: 100,
      maxDelayMs: 250,
      backoffFactor: 2,
    });
    const rejectionAssertion = expect(promise).rejects.toThrow('network down');

    // Attempt 1 (initial)
    await Promise.resolve();
    expect(loader).toHaveBeenCalledTimes(1);

    // Retry #1 delay: min(250, 100 * 2^0) = 100ms
    await vi.advanceTimersByTimeAsync(99);
    expect(loader).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(loader).toHaveBeenCalledTimes(2);

    // Retry #2 delay: min(250, 100 * 2^1) = 200ms
    await vi.advanceTimersByTimeAsync(199);
    expect(loader).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(loader).toHaveBeenCalledTimes(3);

    // Retry #3 delay: min(250, 100 * 2^2) = 250ms (clamped by maxDelayMs)
    await vi.advanceTimersByTimeAsync(249);
    expect(loader).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(1);
    expect(loader).toHaveBeenCalledTimes(4);

    await rejectionAssertion;
    const state = getLazyLoadState('chunk-backoff');
    expect(state.status).toBe('error');
    expect(state.attempts).toBe(4);
    expect(state.error?.message).toBe('network down');

    // In-flight promise was cleared, so a later explicit loadOnce can succeed
    const recoveredLoader = vi.fn(async () => 'recovered');
    await expect(loadOnce('chunk-backoff', recoveredLoader)).resolves.toBe('recovered');
    expect(recoveredLoader).toHaveBeenCalledTimes(1);
    expect(getLazyLoadState('chunk-backoff').status).toBe('loaded');
  });

  it('prevents 25 Hz retry storms in LazyElementController.ensure() when status is error until retry() is called', async () => {
    const host = createMockHost();
    let shouldFail = true;
    const loader = vi.fn(async () => {
      if (shouldFail) throw new Error('chunk 404');
      return 'ok';
    });
    const onError = vi.fn();

    const ctrl = new LazyElementController(host, {
      loaders: { view: loader },
      retry: { maxRetries: 2, baseDelayMs: 0 },
      onError,
    });

    await ctrl.ensure('view');
    expect(loader).toHaveBeenCalledTimes(3); // 1 initial + 2 retries
    expect(ctrl.hasError('view')).toBe(true);
    expect(ctrl.getError('view')?.message).toBe('chunk 404');
    expect(onError).toHaveBeenCalledTimes(1);

    // Simulate 25 Hz reactive update ticks calling ensure('view') repeatedly
    for (let i = 0; i < 25; i++) {
      await ctrl.ensure('view');
    }
    expect(loader).toHaveBeenCalledTimes(3);
    expect(onError).toHaveBeenCalledTimes(1);

    // Explicit retry() clears error state and re-invokes loader
    shouldFail = false;
    await ctrl.retry('view');
    expect(loader).toHaveBeenCalledTimes(4);
    expect(ctrl.isReady('view')).toBe(true);
    expect(ctrl.hasError('view')).toBe(false);
    expect(ctrl.getError('view')).toBeNull();
  });

  it('renders accessible role="alert" fallback UI with Retry and Reload actions', async () => {
    const host = document.createElement('lazy-fallback-test-host') as LazyFallbackTestHost;
    let fail = true;
    host.loader = vi.fn(async () => {
      if (fail) throw new Error('preload failed');
      return 'ok';
    });
    document.body.appendChild(host);

    await host.lazy.ensure('panel');
    await host.updateComplete;

    const alert = host.shadowRoot?.querySelector('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(alert?.getAttribute('data-testid')).toBe('panel-fallback');
    expect(alert?.textContent).toContain(LAZY_LOAD_FALLBACK_MESSAGE);
    expect(alert?.textContent).toContain("Couldn't load. Reload to update");

    // Reload button invokes window.location.reload()
    const reloadSpy = vi.fn();
    const origLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { reload: reloadSpy },
    });
    try {
      const reloadBtn = host.shadowRoot?.querySelector<HTMLButtonElement>(
        '[data-testid="lazy-reload-btn"]',
      );
      expect(reloadBtn).not.toBeNull();
      reloadBtn?.click();
      expect(reloadSpy).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: origLocation,
      });
    }

    // Retry button clears error and loads component
    fail = false;
    const retryBtn = host.shadowRoot?.querySelector<HTMLButtonElement>(
      '[data-testid="lazy-retry-btn"]',
    );
    expect(retryBtn).not.toBeNull();
    retryBtn?.click();
    await vi.waitFor(() => {
      expect(host.lazy.isReady('panel')).toBe(true);
    });
    await host.updateComplete;
    expect(host.shadowRoot?.querySelector('[data-testid="panel-ready"]')).not.toBeNull();
  });

  it('cancels scheduled prefetchIdle handles (timeout and requestIdleCallback) on hostDisconnected', async () => {
    vi.useFakeTimers();

    // 1) setTimeout fallback path
    const origRic = globalThis.requestIdleCallback;
    const origCancelRic = globalThis.cancelIdleCallback;
    (globalThis as { requestIdleCallback?: unknown }).requestIdleCallback = undefined;

    try {
      const host = createMockHost();
      const timeoutLoader = vi.fn(async () => 'timeout-prefetched');
      const ctrl = new LazyElementController(host, {
        loaders: { a: timeoutLoader },
      });
      ctrl.hostConnected();
      ctrl.prefetchIdle('a', undefined, 500);
      ctrl.hostDisconnected();

      await vi.advanceTimersByTimeAsync(1000);
      expect(timeoutLoader).not.toHaveBeenCalled();
      expect(getLazyLoadState('a').status).toBe('idle');

      // 2) requestIdleCallback path
      const cancelIdleSpy = vi.fn();
      const ricSpy = vi.fn(() => 42);
      (globalThis as { requestIdleCallback?: unknown }).requestIdleCallback = ricSpy;
      (globalThis as { cancelIdleCallback?: unknown }).cancelIdleCallback = cancelIdleSpy;

      const ricLoader = vi.fn(async () => 'ric-prefetched');
      const ctrl2 = new LazyElementController(host, {
        loaders: { b: ricLoader },
      });
      ctrl2.hostConnected();
      ctrl2.prefetchIdle('b', undefined, 200);
      expect(ricSpy).toHaveBeenCalledTimes(1);

      ctrl2.hostDisconnected();
      expect(cancelIdleSpy).toHaveBeenCalledWith(42);
      expect(ricLoader).not.toHaveBeenCalled();
    } finally {
      (globalThis as { requestIdleCallback?: unknown }).requestIdleCallback = origRic;
      (globalThis as { cancelIdleCallback?: unknown }).cancelIdleCallback = origCancelRic;
    }
  });

  it('swallows rejections in prefetchOnHover and respects clearLazyLoadEntry', async () => {
    const failingLoader = vi.fn(async () => {
      throw new Error('hover fail');
    });
    prefetchOnHover('hover-key', failingLoader, { maxRetries: 0, baseDelayMs: 0 });
    await vi.waitFor(() => {
      expect(getLazyLoadState('hover-key').status).toBe('error');
    });
    expect(failingLoader).toHaveBeenCalledTimes(1);

    // Subsequent hover prefetch while in error state is a no-op
    prefetchOnHover('hover-key', failingLoader, { maxRetries: 0, baseDelayMs: 0 });
    expect(failingLoader).toHaveBeenCalledTimes(1);

    clearLazyLoadEntry('hover-key');
    expect(getLazyLoadState('hover-key').status).toBe('idle');
  });
});
