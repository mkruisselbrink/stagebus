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
import { sbusLazyFallbackCss } from '../styles/lazy-fallback.css.js';

export { sbusLazyFallbackCss };

/** Lifecycle status of a lazy-loaded module entry. */
export type LazyLoadStatus = 'idle' | 'loading' | 'loaded' | 'error';

/** Origin classifying a lazy-load request (`'ensure'` for user/render-initiated, `'prefetch'` for speculative). */
export type LazyLoadOrigin = 'ensure' | 'prefetch';

/** Exponential-backoff retry and validation configuration for {@link loadOnce}. */
export interface LazyLoadRetryOptions {
  /** Retry attempts after initial failure (default: 2; total attempts = 1 + maxRetries). */
  readonly maxRetries?: number;
  /** Initial backoff delay in ms before retry #1 (default: 250). */
  readonly baseDelayMs?: number;
  /** Maximum backoff delay in ms (default: 4000). */
  readonly maxDelayMs?: number;
  /** Exponential multiplier per retry (default: 2). */
  readonly backoffFactor?: number;
  /** Allow the loader to resolve to `undefined` without treating it as an error (default: `false`). */
  readonly allowUndefined?: boolean;
  /** Optional custom-element tag name verified via `customElements.get(expectedTag)` after loading. */
  readonly expectedTag?: string;
  /** Request origin; `'prefetch'` failures do not poison the key into sticky `'error'` status. */
  readonly origin?: LazyLoadOrigin;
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
  /** Map of lazy chunk keys to expected custom-element tag names checked on load and `isReady`. */
  readonly tags?: Partial<Readonly<Record<K, string>>>;
  /** Default retry options applied to `ensure`, `retry`, `prefetchIdle`, and `prefetchHover`. */
  readonly retry?: LazyLoadRetryOptions;
  /** Optional error callback invoked when an `'ensure'` load fails after all retries. */
  readonly onError?: (key: K, error: Error) => void;
  /** Automatically retry failed `ensure()` keys when `window` fires `'online'` (default: `true`). */
  readonly retryOnOnline?: boolean;
}

/** Options configuring {@link LazyElementController.renderFallback}. */
export interface LazyFallbackRenderOptions {
  /** Custom user-facing error message (defaults to offline or update fallback message). */
  readonly message?: string;
  /** Custom retry button click handler (defaults to calling `this.retry(key)`). */
  readonly onRetry?: () => void;
  /** Custom reload button click handler (defaults to `window.location.reload()`). */
  readonly onReload?: () => void;
  /** Optional `data-testid` applied to the fallback container. */
  readonly testId?: string;
}

/** Default user-facing fallback message rendered when a lazy module fails to load online. */
export const LAZY_LOAD_FALLBACK_MESSAGE = "Couldn't load. Reload to update";

/** Default user-facing fallback message rendered when a lazy module fails while offline. */
export const LAZY_LOAD_OFFLINE_MESSAGE =
  "You're offline — couldn't load this section. Check your connection and retry.";

/** Resolves the fallback message from an explicit override or current `navigator.onLine` state. */
export function resolveLazyFallbackMessage(explicitMessage?: string): string {
  if (explicitMessage !== undefined) {
    return explicitMessage;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return LAZY_LOAD_OFFLINE_MESSAGE;
  }
  return LAZY_LOAD_FALLBACK_MESSAGE;
}

interface LazyCacheEntry {
  status: LazyLoadStatus;
  error: Error | null;
  attempts: number;
  promise: Promise<unknown> | null;
  value: unknown;
  origin: LazyLoadOrigin;
  prefetchFailed: boolean;
  allowUndefined: boolean;
  expectedTag: string | undefined;
}

const IDLE_STATE: LazyLoadEntryState = {
  status: 'idle',
  error: null,
  attempts: 0,
};

const FALLBACK_CONTAINER_STYLE =
  'display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 12px;' +
  'border-radius:var(--_sbus-radius-md,var(--sbus-radius-md,6px));' +
  'border:1px solid var(--_sbus-danger,var(--sbus-danger,#ef4444));' +
  'background:var(--_sbus-danger-bg,var(--sbus-danger-bg,rgba(239,68,68,0.12)));' +
  'color:var(--_sbus-danger-text,var(--sbus-danger-text,#fecaca));font-size:12px;';

const FALLBACK_BTN_BASE_STYLE =
  'display:inline-flex;align-items:center;justify-content:center;gap:5px;font:inherit;' +
  'font-size:11px;font-weight:500;padding:3px 8px;cursor:pointer;white-space:nowrap;' +
  'border-radius:var(--_sbus-radius-sm,var(--sbus-radius-sm,3px));';

const FALLBACK_BTN_SECONDARY_STYLE =
  FALLBACK_BTN_BASE_STYLE +
  'border:1px solid var(--_sbus-border-strong,var(--sbus-border-strong,#444b59));' +
  'background:var(--_sbus-bg-elevated,var(--sbus-bg-elevated,#23272f));' +
  'color:var(--_sbus-text-secondary,var(--sbus-text-secondary,#c8cdd6));';

const FALLBACK_BTN_PRIMARY_STYLE =
  FALLBACK_BTN_BASE_STYLE +
  'border:1px solid var(--_sbus-accent-bright,var(--sbus-accent-bright,#d08c54));' +
  'background:var(--_sbus-accent,var(--sbus-accent,#241e1a));' +
  'color:var(--_sbus-text-on-accent,var(--sbus-text-on-accent,#f2d3b6));';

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

function shouldSkipPrefetch(key: string): boolean {
  const entry = lazyCache.get(key);
  if (!entry) return false;
  return (
    entry.status === 'loaded' ||
    entry.status === 'loading' ||
    entry.status === 'error' ||
    entry.prefetchFailed
  );
}

function clearPrefetchFailedFlags(): void {
  for (const entry of lazyCache.values()) {
    entry.prefetchFailed = false;
  }
}

/**
 * Loads a lazy module once by `key`, deduplicating concurrent in-flight promises,
 * caching resolved values, validating non-undefined / registered custom elements,
 * promoting in-flight `'prefetch'` entries to `'ensure'`, and retrying transient
 * failures with exponential backoff.
 */
export function loadOnce<T = unknown>(
  key: string,
  loader: () => Promise<T>,
  options?: LazyLoadRetryOptions,
): Promise<T> {
  const origin: LazyLoadOrigin = options?.origin ?? 'ensure';
  const existing = lazyCache.get(key);
  if (existing?.status === 'loaded') {
    return Promise.resolve(existing.value as T);
  }
  if (existing?.promise) {
    if (origin === 'ensure') {
      existing.origin = 'ensure';
      existing.prefetchFailed = false;
    }
    if (options?.allowUndefined !== undefined) {
      existing.allowUndefined = options.allowUndefined;
    }
    if (options?.expectedTag !== undefined) {
      existing.expectedTag = options.expectedTag;
    }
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
    origin,
    prefetchFailed: false,
    allowUndefined: options?.allowUndefined ?? false,
    expectedTag: options?.expectedTag,
  };
  entry.status = 'loading';
  entry.error = null;
  entry.attempts = 0;
  entry.origin = origin;
  entry.prefetchFailed = false;
  entry.allowUndefined = options?.allowUndefined ?? false;
  entry.expectedTag = options?.expectedTag;
  lazyCache.set(key, entry);

  const run = (async (): Promise<T> => {
    let lastError: Error | null = null;
    for (let retryIndex = 0; retryIndex <= maxRetries; retryIndex++) {
      entry.attempts += 1;
      try {
        const result = await loader();
        if (result === undefined && !entry.allowUndefined) {
          throw new Error('Lazy module loader resolved to undefined.');
        }
        if (
          entry.expectedTag &&
          typeof customElements !== 'undefined' &&
          !customElements.get(entry.expectedTag)
        ) {
          throw new Error(
            `Custom element <${entry.expectedTag}> was not registered after loading "${key}".`,
          );
        }
        if (lazyCache.get(key) === entry) {
          entry.status = 'loaded';
          entry.error = null;
          entry.value = result;
          entry.promise = null;
          entry.prefetchFailed = false;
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
      entry.promise = null;
      if (entry.origin === 'prefetch') {
        entry.status = 'idle';
        entry.error = null;
        entry.prefetchFailed = true;
      } else {
        entry.status = 'error';
        entry.error = finalError;
        entry.prefetchFailed = false;
      }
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

/**
 * Schedules a best-effort idle prefetch for `key` via `requestIdleCallback` (or `setTimeout`
 * fallback), returning a cancellation callback. Swallows loader errors and does not poison
 * subsequent user-initiated loads.
 */
export function prefetchIdle(
  key: string,
  loader: () => Promise<unknown>,
  options?: PrefetchIdleOptions,
): () => void {
  if (shouldSkipPrefetch(key)) {
    return () => {};
  }

  let cancelled = false;
  const runPrefetch = (): void => {
    if (cancelled || shouldSkipPrefetch(key)) {
      return;
    }
    void loadOnce(key, loader, { ...options?.retry, origin: 'prefetch' }).catch(() => {});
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
 * loaded, loading, errored, or failed a prior prefetch, and swallowing rejections.
 */
export function prefetchOnHover(
  key: string,
  loader: () => Promise<unknown>,
  options?: LazyLoadRetryOptions,
): void {
  if (shouldSkipPrefetch(key)) {
    return;
  }
  void loadOnce(key, loader, { ...options, origin: 'prefetch' }).catch(() => {});
}

/**
 * Lit `ReactiveController` managing lazy module readiness, error gating (preventing reactive
 * update-loop retry storms), idle/hover prefetch cancellation, `'online'` auto-retry, and
 * self-contained accessible fallback UI.
 */
export class LazyElementController<K extends string = string> implements ReactiveController {
  private readonly host: ReactiveControllerHost;
  private readonly options: LazyElementControllerOptions<K>;
  private readonly cancelPrefetches = new Set<() => void>();
  private readonly ensuredLoaders = new Map<K, () => Promise<unknown>>();
  private disconnected = false;
  private onlineListenerAttached = false;

  private readonly handleOnline = (): void => {
    clearPrefetchFailedFlags();
    for (const [key, loader] of this.ensuredLoaders) {
      if (this.hasError(key)) {
        void this.retry(key, loader);
      }
    }
    if (!this.disconnected) {
      this.host.requestUpdate();
    }
  };

  constructor(host: ReactiveControllerHost, options: LazyElementControllerOptions<K> = {}) {
    this.host = host;
    this.options = options;
    host.addController(this);
  }

  /** Marks controller as connected and attaches the `'online'` auto-retry listener. */
  public hostConnected(): void {
    this.disconnected = false;
    if (
      this.options.retryOnOnline !== false &&
      typeof window !== 'undefined' &&
      !this.onlineListenerAttached
    ) {
      this.onlineListenerAttached = true;
      window.addEventListener('online', this.handleOnline);
    }
  }

  /** Cancels pending prefetch handles and removes `'online'` listener when the host disconnects. */
  public hostDisconnected(): void {
    this.disconnected = true;
    for (const cancel of this.cancelPrefetches) {
      cancel();
    }
    this.cancelPrefetches.clear();
    if (this.onlineListenerAttached && typeof window !== 'undefined') {
      this.onlineListenerAttached = false;
      window.removeEventListener('online', this.handleOnline);
    }
  }

  /** Returns `true` when `key` has finished loading and any configured `tags[key]` is defined. */
  public isReady(key: K): boolean {
    if (getLazyLoadState(key).status !== 'loaded') {
      return false;
    }
    const tag = this.options.tags?.[key];
    if (tag && typeof customElements !== 'undefined' && !customElements.get(tag)) {
      return false;
    }
    return true;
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
    this.ensuredLoaders.set(key, resolvedLoader);
    const existing = lazyCache.get(key);
    const isInitiator = state.status === 'idle' || existing?.origin === 'prefetch';
    if (isInitiator) {
      queueMicrotask(() => {
        if (!this.disconnected) {
          this.host.requestUpdate();
        }
      });
    }
    const expectedTag = this.options.tags?.[key];
    try {
      await loadOnce(key, resolvedLoader, {
        ...this.options.retry,
        ...(expectedTag ? { expectedTag } : {}),
        origin: 'ensure',
      });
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
    const resolvedLoader = loader ?? this.ensuredLoaders.get(key) ?? this.options.loaders?.[key];
    clearLazyLoadEntry(key);
    if (!this.disconnected) {
      this.host.requestUpdate();
    }
    await this.ensure(key, resolvedLoader);
  }

  /** Schedules a controller-managed idle prefetch that is cancelled automatically on disconnect. */
  public prefetchIdle(key: K, loader?: () => Promise<unknown>, timeoutMs?: number): void {
    const resolvedLoader = loader ?? this.options.loaders?.[key];
    if (!resolvedLoader || shouldSkipPrefetch(key)) return;

    const expectedTag = this.options.tags?.[key];
    let cancelRef: (() => void) | null = null;
    const cancel = prefetchIdle(
      key,
      async () => {
        if (cancelRef) this.cancelPrefetches.delete(cancelRef);
        return await resolvedLoader();
      },
      {
        timeoutMs,
        retry: {
          ...this.options.retry,
          ...(expectedTag ? { expectedTag } : {}),
          origin: 'prefetch',
        },
      },
    );
    cancelRef = cancel;
    this.cancelPrefetches.add(cancel);
  }

  /** Triggers a best-effort hover prefetch for `key`. */
  public prefetchHover(key: K, loader?: () => Promise<unknown>): void {
    const resolvedLoader = loader ?? this.options.loaders?.[key];
    if (!resolvedLoader) return;
    const expectedTag = this.options.tags?.[key];
    prefetchOnHover(key, resolvedLoader, {
      ...this.options.retry,
      ...(expectedTag ? { expectedTag } : {}),
      origin: 'prefetch',
    });
  }

  /** Renders an accessible `role="alert"` fallback banner with self-contained Retry and Reload controls. */
  public renderFallback(key: K, options: LazyFallbackRenderOptions = {}): TemplateResult {
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const message = resolveLazyFallbackMessage(options.message);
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
        style=${FALLBACK_CONTAINER_STYLE}
      >
        <span class="sbus-lazy-fallback-message">${message}</span>
        <div
          class="sbus-lazy-fallback-actions"
          style="display:inline-flex;align-items:center;gap:6px;"
        >
          <button
            type="button"
            class=${isOffline ? 'sbus-btn sbus-btn-primary' : 'sbus-btn'}
            style=${isOffline ? FALLBACK_BTN_PRIMARY_STYLE : FALLBACK_BTN_SECONDARY_STYLE}
            data-testid="lazy-retry-btn"
            @click=${handleRetry}
          >
            Retry
          </button>
          <button
            type="button"
            class=${isOffline ? 'sbus-btn' : 'sbus-btn sbus-btn-primary'}
            style=${isOffline ? FALLBACK_BTN_SECONDARY_STYLE : FALLBACK_BTN_PRIMARY_STYLE}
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
