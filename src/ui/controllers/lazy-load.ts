// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared resilient lazy-loading, retry/backoff, idle/hover prefetch, and Lit
 * `ReactiveController` (`stagebus/ui/lazy-load`) for dynamic module/element chunks.
 */

import {
  html,
  nothing,
  type ReactiveController,
  type ReactiveControllerHost,
  type TemplateResult,
} from 'lit';

/** Lifecycle status of a lazy-loaded module entry. */
export type LazyLoadStatus = 'idle' | 'loading' | 'loaded' | 'error';

/** Exponential-backoff retry configuration for {@link loadOnce}. */
export interface LazyLoadRetryOptions {
  /** Retry attempts after initial failure (default: 2; total attempts = 1 + maxRetries). */
  readonly maxRetries?: number;
  /** Initial backoff delay in ms before retry #1 (default: 250). */
  readonly baseDelayMs?: number;
  /** Maximum backoff delay in ms (default: 4000). */
  readonly maxDelayMs?: number;
  /** Exponential multiplier per retry (default: 2). */
  readonly backoffFactor?: number;
}

/** Snapshot of a lazy-load entry's current status, last error, and attempt count. */
export interface LazyLoadEntryState {
  readonly status: LazyLoadStatus;
  readonly error: Error | null;
  readonly attempts: number;
}

/** Options configuring {@link prefetchIdle}. */
export interface PrefetchIdleOptions {
  /** Idle callback timeout in ms (`requestIdleCallback` timeout or `setTimeout` fallback delay). */
  readonly timeoutMs?: number;
  /** Retry options forwarded to {@link loadOnce}. */
  readonly retry?: LazyLoadRetryOptions;
}

/** Options configuring {@link LazyElementController}. */
export interface LazyElementControllerOptions<K extends string = string> {
  /** Map of lazy chunk keys to dynamic loader functions. */
  readonly loaders?: Partial<Readonly<Record<K, () => Promise<unknown>>>>;
  /** Default retry options applied to `ensure`, `retry`, `prefetchIdle`, and `prefetchHover`. */
  readonly retry?: LazyLoadRetryOptions;
  /** Optional error callback invoked when a loader fails after all retries. */
  readonly onError?: (key: K, error: Error) => void;
}

/** Options configuring {@link LazyElementController.renderFallback}. */
export interface LazyFallbackRenderOptions {
  /** Custom user-facing error message (defaults to {@link LAZY_LOAD_FALLBACK_MESSAGE}). */
  readonly message?: string;
  /** Custom retry button click handler (defaults to calling `this.retry(key)`). */
  readonly onRetry?: () => void;
  /** Custom reload button click handler (defaults to `window.location.reload()`). */
  readonly onReload?: () => void;
  /** Optional `data-testid` applied to the fallback container. */
  readonly testId?: string;
}

/** Default user-facing fallback message rendered when a lazy module fails to load. */
export const LAZY_LOAD_FALLBACK_MESSAGE = "Couldn't load. Reload to update";

interface LazyCacheEntry {
  status: LazyLoadStatus;
  error: Error | null;
  attempts: number;
  promise: Promise<unknown> | null;
  value: unknown;
}

const IDLE_STATE: LazyLoadEntryState = {
  status: 'idle',
  error: null,
  attempts: 0,
};

const lazyCache = new Map<string, LazyCacheEntry>();

function normalizeError(err: unknown): Error {
  if (err instanceof Error) return err;
  return new Error(typeof err === 'string' ? err : 'Failed to load module.');
}

function waitDelay(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Loads a lazy module once by `key`, deduplicating concurrent in-flight promises,
 * caching resolved values, and retrying transient failures with exponential backoff.
 */
export function loadOnce<T = unknown>(
  key: string,
  loader: () => Promise<T>,
  options?: LazyLoadRetryOptions,
): Promise<T> {
  const existing = lazyCache.get(key);
  if (existing?.status === 'loaded') {
    return Promise.resolve(existing.value as T);
  }
  if (existing?.promise) {
    return existing.promise as Promise<T>;
  }

  const maxRetries = Math.max(0, Math.floor(options?.maxRetries ?? 2));
  const baseDelayMs = Math.max(0, options?.baseDelayMs ?? 250);
  const maxDelayMs = Math.max(0, options?.maxDelayMs ?? 4000);
  const backoffFactor = options?.backoffFactor ?? 2;

  const entry: LazyCacheEntry = existing ?? {
    status: 'idle',
    error: null,
    attempts: 0,
    promise: null,
    value: undefined,
  };
  entry.status = 'loading';
  entry.error = null;
  entry.attempts = 0;
  lazyCache.set(key, entry);

  const run = (async (): Promise<T> => {
    let lastError: Error | null = null;
    for (let retryIndex = 0; retryIndex <= maxRetries; retryIndex++) {
      entry.attempts += 1;
      try {
        const result = await loader();
        if (lazyCache.get(key) === entry) {
          entry.status = 'loaded';
          entry.error = null;
          entry.value = result;
          entry.promise = null;
        }
        return result;
      } catch (err) {
        lastError = normalizeError(err);
        if (retryIndex < maxRetries) {
          const delayMs =
            baseDelayMs === 0 ? 0 : Math.min(maxDelayMs, baseDelayMs * backoffFactor ** retryIndex);
          await waitDelay(delayMs);
        }
      }
    }
    const finalError = lastError ?? new Error('Failed to load module.');
    if (lazyCache.get(key) === entry) {
      entry.status = 'error';
      entry.error = finalError;
      entry.promise = null;
    }
    throw finalError;
  })();

  if (lazyCache.get(key) === entry && entry.status === 'loading') {
    entry.promise = run;
  }
  return run;
}

/** Returns a snapshot of the lazy-load state for `key`. */
export function getLazyLoadState(key: string): LazyLoadEntryState {
  const entry = lazyCache.get(key);
  if (!entry) return IDLE_STATE;
  return {
    status: entry.status,
    error: entry.error,
    attempts: entry.attempts,
  };
}

/** Clears cached state, errors, and in-flight promises for `key`. */
export function clearLazyLoadEntry(key: string): void {
  lazyCache.delete(key);
}

/** Resets the entire lazy-load module cache (for unit tests). */
export function resetLazyLoadCacheForTests(): void {
  lazyCache.clear();
}

/**
 * Schedules a best-effort idle prefetch for `key` via `requestIdleCallback` (or `setTimeout`
 * fallback), returning a cancellation callback. Swallows loader errors to avoid unhandled rejections.
 */
export function prefetchIdle(
  key: string,
  loader: () => Promise<unknown>,
  options?: PrefetchIdleOptions,
): () => void {
  const status = getLazyLoadState(key).status;
  if (status === 'loaded' || status === 'loading' || status === 'error') {
    return () => {};
  }

  let cancelled = false;
  const runPrefetch = (): void => {
    if (cancelled) return;
    const currentStatus = getLazyLoadState(key).status;
    if (currentStatus === 'loaded' || currentStatus === 'loading' || currentStatus === 'error') {
      return;
    }
    void loadOnce(key, loader, options?.retry).catch(() => {});
  };

  if (typeof globalThis.requestIdleCallback === 'function') {
    const idleOpts =
      options?.timeoutMs !== undefined ? { timeout: Math.max(0, options.timeoutMs) } : undefined;
    const idleId = globalThis.requestIdleCallback(runPrefetch, idleOpts);
    return () => {
      cancelled = true;
      globalThis.cancelIdleCallback?.(idleId);
    };
  }

  const timerId = setTimeout(runPrefetch, Math.max(0, options?.timeoutMs ?? 0));
  return () => {
    cancelled = true;
    clearTimeout(timerId);
  };
}

/**
 * Triggers a best-effort hover/intent prefetch for `key`, skipping keys that are already
 * loaded, loading, or errored and swallowing rejections to avoid unhandled rejections.
 */
export function prefetchOnHover(
  key: string,
  loader: () => Promise<unknown>,
  options?: LazyLoadRetryOptions,
): void {
  const status = getLazyLoadState(key).status;
  if (status === 'loaded' || status === 'loading' || status === 'error') {
    return;
  }
  void loadOnce(key, loader, options).catch(() => {});
}

/**
 * Lit `ReactiveController` managing lazy module readiness, error gating (preventing reactive
 * update-loop retry storms), idle/hover prefetch cancellation, and accessible fallback UI.
 */
export class LazyElementController<K extends string = string> implements ReactiveController {
  private readonly host: ReactiveControllerHost;
  private readonly options: LazyElementControllerOptions<K>;
  private readonly cancelPrefetches = new Set<() => void>();
  private disconnected = false;

  constructor(host: ReactiveControllerHost, options: LazyElementControllerOptions<K> = {}) {
    this.host = host;
    this.options = options;
    host.addController(this);
  }

  /** Marks controller as connected. */
  public hostConnected(): void {
    this.disconnected = false;
  }

  /** Cancels all pending idle/timeout prefetch handles when the host disconnects. */
  public hostDisconnected(): void {
    this.disconnected = true;
    for (const cancel of this.cancelPrefetches) {
      cancel();
    }
    this.cancelPrefetches.clear();
  }

  /** Returns `true` when `key` has finished loading successfully. */
  public isReady(key: K): boolean {
    return getLazyLoadState(key).status === 'loaded';
  }

  /** Returns `true` while `key` is currently loading. */
  public isLoading(key: K): boolean {
    return getLazyLoadState(key).status === 'loading';
  }

  /** Returns `true` if `key` settled in an `'error'` state. */
  public hasError(key: K): boolean {
    return getLazyLoadState(key).status === 'error';
  }

  /** Returns the stored `Error` for `key`, or `null` if none. */
  public getError(key: K): Error | null {
    return getLazyLoadState(key).error;
  }

  /** Returns the full {@link LazyLoadEntryState} snapshot for `key`. */
  public getState(key: K): LazyLoadEntryState {
    return getLazyLoadState(key);
  }

  /**
   * Ensures `key` is loaded, requesting a host update when it finishes.
   * No-ops when `key` is already `'loaded'` or `'error'` (until {@link retry} is called).
   */
  public async ensure(key: K, loader?: () => Promise<unknown>): Promise<void> {
    const state = getLazyLoadState(key);
    if (state.status === 'loaded' || state.status === 'error') {
      return;
    }
    const resolvedLoader = loader ?? this.options.loaders?.[key];
    if (!resolvedLoader) {
      return;
    }
    const isInitiator = state.status === 'idle';
    if (isInitiator) {
      queueMicrotask(() => {
        if (!this.disconnected) {
          this.host.requestUpdate();
        }
      });
    }
    try {
      await loadOnce(key, resolvedLoader, this.options.retry);
    } catch (err) {
      if (isInitiator) {
        this.options.onError?.(key, normalizeError(err));
      }
    } finally {
      if (!this.disconnected) {
        this.host.requestUpdate();
      }
    }
  }

  /** Clears any error/cached state for `key` and invokes {@link ensure} to retry loading. */
  public async retry(key: K, loader?: () => Promise<unknown>): Promise<void> {
    clearLazyLoadEntry(key);
    if (!this.disconnected) {
      this.host.requestUpdate();
    }
    await this.ensure(key, loader);
  }

  /** Schedules a controller-managed idle prefetch that is cancelled automatically on disconnect. */
  public prefetchIdle(key: K, loader?: () => Promise<unknown>, timeoutMs?: number): void {
    const resolvedLoader = loader ?? this.options.loaders?.[key];
    if (!resolvedLoader) return;
    const status = getLazyLoadState(key).status;
    if (status === 'loaded' || status === 'loading' || status === 'error') return;

    let cancelRef: (() => void) | null = null;
    const cancel = prefetchIdle(
      key,
      async () => {
        if (cancelRef) this.cancelPrefetches.delete(cancelRef);
        await resolvedLoader();
      },
      { timeoutMs, retry: this.options.retry },
    );
    cancelRef = cancel;
    this.cancelPrefetches.add(cancel);
  }

  /** Triggers a best-effort hover prefetch for `key`. */
  public prefetchHover(key: K, loader?: () => Promise<unknown>): void {
    const resolvedLoader = loader ?? this.options.loaders?.[key];
    if (!resolvedLoader) return;
    prefetchOnHover(key, resolvedLoader, this.options.retry);
  }

  /** Renders an accessible `role="alert"` fallback banner with Retry and Reload controls. */
  public renderFallback(key: K, options: LazyFallbackRenderOptions = {}): TemplateResult {
    const message = options.message ?? LAZY_LOAD_FALLBACK_MESSAGE;
    const handleRetry = options.onRetry ?? (() => void this.retry(key));
    const handleReload =
      options.onReload ??
      (() => {
        if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
          window.location.reload();
        }
      });

    return html`
      <div
        class="sbus-lazy-fallback"
        role="alert"
        data-testid=${options.testId || nothing}
        style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 12px;border-radius:var(--_sbus-radius-md,6px);border:1px solid var(--_sbus-danger,#ef4444);background:var(--_sbus-danger-bg,rgba(239,68,68,0.12));color:var(--_sbus-danger-text,#fecaca);font-size:12px;"
      >
        <span class="sbus-lazy-fallback-message">${message}</span>
        <div class="sbus-lazy-fallback-actions" style="display:inline-flex;gap:6px;">
          <button type="button" class="sbus-btn" data-testid="lazy-retry-btn" @click=${handleRetry}>
            Retry
          </button>
          <button
            type="button"
            class="sbus-btn sbus-btn-primary"
            data-testid="lazy-reload-btn"
            @click=${handleReload}
          >
            Reload
          </button>
        </div>
      </div>
    `;
  }
}
