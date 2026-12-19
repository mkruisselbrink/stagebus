// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

import { LitElement, html, type ReactiveControllerHost } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LAZY_LOAD_FALLBACK_MESSAGE,
  LAZY_LOAD_OFFLINE_MESSAGE,
  LazyElementController,
  clearLazyLoadEntry,
  getLazyLoadState,
  loadOnce,
  prefetchIdle,
  prefetchOnHover,
  resolveLazyFallbackMessage,
  sbusLazyFallbackCss,
} from './lazy-load.js';

const TRACKED_TEST_KEYS = [
  'chunk-a',
  'shared-fail',
  'sync-fail',
  'chunk-backoff',
  'view',
  'panel',
  'a',
  'b',
  'hover-key',
  'undef-reject',
  'undef-allow',
  'missing-tag-key',
  'defined-tag-key',
  'ctrl-tag-ready',
  'ctrl-tag-missing',
  'pf-nonpoison',
  'pf-idle-nonpoison',
  'pf-promote-fail',
  'pf-promote-ok',
  'pf-idle-result',
  'online-retry-key',
  'online-optout-key',
  'online-pf-clear-key',
] as const;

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
  for (const key of TRACKED_TEST_KEYS) {
    clearLazyLoadEntry(key);
  }
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.unstubAllGlobals();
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

  it('swallows rejections in prefetchOnHover without poisoning status and respects clearLazyLoadEntry', async () => {
    const failingLoader = vi.fn(async () => {
      throw new Error('hover fail');
    });
    prefetchOnHover('hover-key', failingLoader, { maxRetries: 0, baseDelayMs: 0 });
    await vi.waitFor(() => {
      expect(failingLoader).toHaveBeenCalledTimes(1);
    });
    await Promise.resolve();

    // Non-poisoning: status stays idle with no stored error
    expect(getLazyLoadState('hover-key')).toEqual({
      status: 'idle',
      error: null,
      attempts: 1,
    });

    // Subsequent hover prefetch while prefetchFailed is recorded is a no-op
    prefetchOnHover('hover-key', failingLoader, { maxRetries: 0, baseDelayMs: 0 });
    expect(failingLoader).toHaveBeenCalledTimes(1);

    // clearLazyLoadEntry resets prefetchFailed so a subsequent prefetch runs again
    clearLazyLoadEntry('hover-key');
    expect(getLazyLoadState('hover-key').status).toBe('idle');
    const recoveredLoader = vi.fn(async () => 'hover-ok');
    prefetchOnHover('hover-key', recoveredLoader, { maxRetries: 0, baseDelayMs: 0 });
    await vi.waitFor(() => {
      expect(getLazyLoadState('hover-key').status).toBe('loaded');
    });
    expect(recoveredLoader).toHaveBeenCalledTimes(1);
  });

  it('rejects undefined (unless allowUndefined: true) and missing expectedTag registrations', async () => {
    await expect(
      loadOnce('undef-reject', async () => undefined, { maxRetries: 0, baseDelayMs: 0 }),
    ).rejects.toThrow('Lazy module loader resolved to undefined.');
    expect(getLazyLoadState('undef-reject').status).toBe('error');

    await expect(
      loadOnce('undef-allow', async () => undefined, {
        allowUndefined: true,
        maxRetries: 0,
        baseDelayMs: 0,
      }),
    ).resolves.toBeUndefined();
    expect(getLazyLoadState('undef-allow').status).toBe('loaded');

    await expect(
      loadOnce('missing-tag-key', async () => ({ loaded: true }), {
        expectedTag: 'x-never-registered-el',
        maxRetries: 0,
        baseDelayMs: 0,
      }),
    ).rejects.toThrow(
      'Custom element <x-never-registered-el> was not registered after loading "missing-tag-key".',
    );
    expect(getLazyLoadState('missing-tag-key').status).toBe('error');

    const definedTag = 'x-lazy-defined-tag';
    class DefinedTagEl extends HTMLElement {}
    await expect(
      loadOnce(
        'defined-tag-key',
        async () => {
          if (!customElements.get(definedTag)) {
            customElements.define(definedTag, DefinedTagEl);
          }
          return { DefinedTagEl };
        },
        { expectedTag: definedTag, maxRetries: 0, baseDelayMs: 0 },
      ),
    ).resolves.toEqual({ DefinedTagEl });
    expect(getLazyLoadState('defined-tag-key').status).toBe('loaded');

    // LazyElementController.isReady checks customElements.get(tags[key])
    const host = createMockHost();
    const ctrl = new LazyElementController(host, {
      loaders: {
        'ctrl-tag-ready': async () => ({ ok: true }),
        'ctrl-tag-missing': async () => ({ ok: true }),
      },
      tags: {
        'ctrl-tag-ready': 'x-lazy-ctrl-ready',
        'ctrl-tag-missing': 'x-lazy-ctrl-missing',
      },
      retry: { maxRetries: 0, baseDelayMs: 0 },
    });

    // Even if cache key became loaded externally, isReady is false until tag is registered
    await loadOnce('ctrl-tag-ready', async () => ({ ok: true }));
    expect(ctrl.isReady('ctrl-tag-ready')).toBe(false);
    class CtrlReadyEl extends HTMLElement {}
    if (!customElements.get('x-lazy-ctrl-ready')) {
      customElements.define('x-lazy-ctrl-ready', CtrlReadyEl);
    }
    expect(ctrl.isReady('ctrl-tag-ready')).toBe(true);

    // ensure() treats missing tags[key] registration as failure
    await ctrl.ensure('ctrl-tag-missing');
    expect(ctrl.hasError('ctrl-tag-missing')).toBe(true);
    expect(ctrl.isReady('ctrl-tag-missing')).toBe(false);
  });

  it('keeps prefetch failures non-poisoning, promotes in-flight prefetch on ensure(), and preserves prefetchIdle loader result', async () => {
    const host = createMockHost();
    let shouldFail = true;
    const onError = vi.fn();
    const loader = vi.fn(async () => {
      if (shouldFail) throw new Error('offline prefetch failure');
      return 'loaded-by-user';
    });

    const ctrl = new LazyElementController(host, {
      loaders: {
        'pf-nonpoison': loader,
        'pf-idle-nonpoison': async () => {
          throw new Error('idle fail');
        },
        'pf-idle-result': async () => ({ panel: 1 }),
      },
      retry: { maxRetries: 0, baseDelayMs: 0 },
      onError,
    });

    // Failed prefetch leaves status idle and does not invoke onError
    await expect(
      loadOnce('pf-nonpoison', loader, { origin: 'prefetch', maxRetries: 0, baseDelayMs: 0 }),
    ).rejects.toThrow('offline prefetch failure');
    expect(getLazyLoadState('pf-nonpoison').status).toBe('idle');
    expect(ctrl.hasError('pf-nonpoison')).toBe(false);

    // Subsequent prefetchIdle skips while prefetchFailed is set
    const skippedIdleLoader = vi.fn(async () => 'should-not-run');
    const cancelSkipped = prefetchIdle('pf-nonpoison', skippedIdleLoader, { timeoutMs: 0 });
    await new Promise((r) => setTimeout(r, 20));
    cancelSkipped();
    expect(skippedIdleLoader).not.toHaveBeenCalled();

    // User-initiated ensure() clears prefetchFailed and succeeds once recovered
    shouldFail = false;
    await ctrl.ensure('pf-nonpoison');
    expect(ctrl.isReady('pf-nonpoison')).toBe(true);
    expect(onError).not.toHaveBeenCalled();

    // Controller prefetchIdle handles failure without poisoning or calling onError
    ctrl.hostConnected();
    ctrl.prefetchIdle('pf-idle-nonpoison', undefined, 0);
    await vi.waitFor(() => {
      expect(getLazyLoadState('pf-idle-nonpoison').attempts).toBe(1);
    });
    expect(ctrl.hasError('pf-idle-nonpoison')).toBe(false);
    expect(onError).not.toHaveBeenCalled();

    // Controller prefetchIdle forwards loader return value so it does not fail undefined check
    ctrl.prefetchIdle('pf-idle-result', undefined, 0);
    await vi.waitFor(() => {
      expect(getLazyLoadState('pf-idle-result').status).toBe('loaded');
    });
    ctrl.hostDisconnected();

    // In-flight 'prefetch' is promoted to 'ensure' when user ensure() awaits it
    let rejectInFlight!: (err: Error) => void;
    const deferredFail = vi.fn(
      () =>
        new Promise<unknown>((_resolve, reject) => {
          rejectInFlight = reject;
        }),
    );
    const promoteFailHost = createMockHost();
    const promoteOnError = vi.fn();
    const promoteCtrl = new LazyElementController(promoteFailHost, {
      loaders: { 'pf-promote-fail': deferredFail },
      retry: { maxRetries: 0, baseDelayMs: 0 },
      onError: promoteOnError,
    });
    promoteCtrl.prefetchHover('pf-promote-fail');
    const ensurePromise = promoteCtrl.ensure('pf-promote-fail');
    rejectInFlight(new Error('promoted failure'));
    await ensurePromise;
    expect(promoteCtrl.hasError('pf-promote-fail')).toBe(true);
    expect(promoteOnError).toHaveBeenCalledTimes(1);
    expect(promoteOnError.mock.calls[0]?.[0]).toBe('pf-promote-fail');

    // In-flight 'prefetch' promoted to 'ensure' succeeds cleanly as well
    let resolveInFlight!: (val: string) => void;
    const deferredOk = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveInFlight = resolve;
        }),
    );
    const promoteOkCtrl = new LazyElementController(createMockHost(), {
      loaders: { 'pf-promote-ok': deferredOk },
      retry: { maxRetries: 0, baseDelayMs: 0 },
    });
    promoteOkCtrl.prefetchHover('pf-promote-ok');
    const ensureOkPromise = promoteOkCtrl.ensure('pf-promote-ok');
    resolveInFlight('promoted-ok');
    await ensureOkPromise;
    expect(promoteOkCtrl.isReady('pf-promote-ok')).toBe(true);
    expect(deferredOk).toHaveBeenCalledTimes(1);
  });

  it('auto-retries errored ensured keys and resets prefetchFailed on window online (unless retryOnOnline: false)', async () => {
    const host = createMockHost();
    let fail = true;
    const loader = vi.fn(async () => {
      if (fail) throw new Error('offline');
      return 'back-online';
    });

    const ctrl = new LazyElementController(host, {
      loaders: { 'online-retry-key': loader },
      retry: { maxRetries: 0, baseDelayMs: 0 },
    });
    ctrl.hostConnected();

    await ctrl.ensure('online-retry-key');
    expect(ctrl.hasError('online-retry-key')).toBe(true);

    // Failed prefetch on another key is also reset on 'online'
    const pfLoader = vi.fn(async () => {
      if (fail) throw new Error('pf offline');
      return 'pf-ok';
    });
    prefetchOnHover('online-pf-clear-key', pfLoader, { maxRetries: 0, baseDelayMs: 0 });
    await vi.waitFor(() => {
      expect(pfLoader).toHaveBeenCalledTimes(1);
    });

    fail = false;
    window.dispatchEvent(new Event('online'));

    await vi.waitFor(() => {
      expect(ctrl.isReady('online-retry-key')).toBe(true);
    });
    expect(ctrl.hasError('online-retry-key')).toBe(false);

    // Now prefetchOnHover on the previously failed prefetch key can run again
    prefetchOnHover('online-pf-clear-key', pfLoader, { maxRetries: 0, baseDelayMs: 0 });
    await vi.waitFor(() => {
      expect(getLazyLoadState('online-pf-clear-key').status).toBe('loaded');
    });

    ctrl.hostDisconnected();

    // retryOnOnline: false does not auto-retry on window 'online'
    const optOutLoader = vi.fn(async () => {
      throw new Error('still failing');
    });
    const optOutCtrl = new LazyElementController(createMockHost(), {
      loaders: { 'online-optout-key': optOutLoader },
      retry: { maxRetries: 0, baseDelayMs: 0 },
      retryOnOnline: false,
    });
    optOutCtrl.hostConnected();
    await optOutCtrl.ensure('online-optout-key');
    expect(optOutLoader).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new Event('online'));
    await Promise.resolve();
    expect(optOutLoader).toHaveBeenCalledTimes(1);
    optOutCtrl.hostDisconnected();
  });

  it('resolves offline vs online fallback messages and renders self-contained fallback styling', async () => {
    expect(sbusLazyFallbackCss.cssText).toContain('.sbus-lazy-fallback');
    expect(sbusLazyFallbackCss.cssText).toContain('.sbus-btn-primary');

    let isOnline = true;
    vi.stubGlobal('navigator', {
      get onLine() {
        return isOnline;
      },
    });

    expect(resolveLazyFallbackMessage('Explicit message')).toBe('Explicit message');
    expect(resolveLazyFallbackMessage()).toBe(LAZY_LOAD_FALLBACK_MESSAGE);

    isOnline = false;
    expect(resolveLazyFallbackMessage()).toBe(LAZY_LOAD_OFFLINE_MESSAGE);

    const host = document.createElement('lazy-fallback-test-host') as LazyFallbackTestHost;
    host.loader = vi.fn(async () => {
      throw new Error('offline load error');
    });
    document.body.appendChild(host);
    await host.lazy.ensure('panel');
    await host.updateComplete;

    const alert = host.shadowRoot?.querySelector<HTMLElement>('[role="alert"]');
    expect(alert?.textContent).toContain(LAZY_LOAD_OFFLINE_MESSAGE);
    expect(alert?.getAttribute('style')).toContain('border:');
    expect(alert?.getAttribute('style')).toContain('background:');

    const retryBtn = host.shadowRoot?.querySelector<HTMLButtonElement>(
      '[data-testid="lazy-retry-btn"]',
    );
    const reloadBtn = host.shadowRoot?.querySelector<HTMLButtonElement>(
      '[data-testid="lazy-reload-btn"]',
    );
    // While offline, Retry is emphasized as sbus-btn-primary and both buttons carry inline fallback styles
    expect(retryBtn?.className).toContain('sbus-btn-primary');
    expect(reloadBtn?.className).not.toContain('sbus-btn-primary');
    expect(retryBtn?.getAttribute('style')).toContain('cursor:pointer');
    expect(reloadBtn?.getAttribute('style')).toContain('cursor:pointer');
  });
});
