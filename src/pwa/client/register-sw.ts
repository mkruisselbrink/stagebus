// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Client-side Service Worker registration, staged update observation,
 * persistent storage requests, and online/offline status subscription (`stagebus/pwa/client`).
 */

/** Minimal Service Worker instance contract used for lifecycle state and `SKIP_WAITING` messaging. */
export interface ServiceWorkerLike {
  readonly state?: string;
  postMessage?: (message: unknown) => void;
  addEventListener?: (type: string, listener: () => void) => void;
}

/** Minimal Service Worker registration contract tracking installing and waiting workers. */
export interface ServiceWorkerRegistrationLike {
  readonly waiting?: ServiceWorkerLike | null;
  readonly installing?: ServiceWorkerLike | null;
  update?: () => Promise<unknown>;
  addEventListener?: (type: string, listener: () => void) => void;
}

/** Minimal `navigator.serviceWorker` container contract for worker registration and controller events. */
export interface ServiceWorkerContainerLike {
  readonly controller?: unknown;
  register(
    scriptURL: string,
    options?: { scope?: string; type?: 'classic' | 'module' },
  ): Promise<ServiceWorkerRegistrationLike | unknown>;
  addEventListener?: (type: string, listener: () => void, options?: { once?: boolean }) => void;
}

/** Options configuring offline Service Worker registration and staged update callbacks. */
export interface RegisterServiceWorkerOptions {
  /** Optional deployment base URL (e.g. `import.meta.env.BASE_URL` or `'/TwinEntry/'`) used to derive default `scriptUrl` and `scope`. */
  readonly baseUrl?: string;
  readonly scriptUrl?: string;
  readonly scope?: string;
  readonly onUpdateWaiting?: (applyUpdate: () => void) => void;
  /**
   * When `true` (default), if a Service Worker is already in `waiting` at boot/reload time,
   * automatically sends `SKIP_WAITING_IF_SOLO` (guarded by `sessionStorage` to prevent reload loops)
   * so normal browser reloads (`Cmd+R` / `F5`) cleanly activate the update when no other tabs are open.
   */
  readonly autoApplyOnBoot?: boolean;
}

/** Resolved Service Worker script URL and registration scope for a deployment base path. */
export interface ResolvedServiceWorkerPaths {
  readonly scriptUrl: string;
  readonly scope: string;
}

/**
 * Resolves the Service Worker `scriptUrl` (`<base>sw.js`) and `scope` (`<base>`)
 * for an optional deployment `baseUrl` (defaulting to `'/'`).
 */
export function resolveServiceWorkerPaths(baseUrl?: string): ResolvedServiceWorkerPaths {
  const trimmed = (baseUrl ?? '/').trim();
  if (!trimmed || trimmed === '/' || trimmed === './') {
    return { scriptUrl: '/sw.js', scope: '/' };
  }
  const withoutDot = trimmed.startsWith('./') ? trimmed.slice(1) : trimmed;
  const withLeading = withoutDot.startsWith('/') ? withoutDot : `/${withoutDot}`;
  const scope = withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
  return { scriptUrl: `${scope}sw.js`, scope };
}

/** Callback invoked with an `applyUpdate` trigger when a new Service Worker is waiting. */
export type ServiceWorkerUpdateObserver = (applyUpdate: () => void) => void;

const updateObservers = new Set<ServiceWorkerUpdateObserver>();
let stagedApplyUpdate: (() => void) | null = null;

const SW_AUTO_APPLY_STORAGE_KEY = 'stagebus:sw-auto-apply-ts';
const SW_AUTO_APPLY_COOLDOWN_MS = 10_000;

function readAutoApplyTimestamp(): number {
  try {
    if (typeof sessionStorage === 'undefined') return 0;
    const raw = sessionStorage.getItem(SW_AUTO_APPLY_STORAGE_KEY);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeAutoApplyTimestamp(nowMs: number): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.setItem(SW_AUTO_APPLY_STORAGE_KEY, String(nowMs));
  } catch {
    // Ignore storage quota/security errors (e.g. private/sandboxed iframes)
  }
}

function tryAutoApplyWaitingWorkerOnBoot(
  worker: ServiceWorkerLike,
  swContainer: ServiceWorkerContainerLike,
): void {
  const now = Date.now();
  const lastAttempt = readAutoApplyTimestamp();
  if (lastAttempt > 0 && now - lastAttempt < SW_AUTO_APPLY_COOLDOWN_MS) {
    return;
  }
  let reloaded = false;
  swContainer.addEventListener?.(
    'controllerchange',
    () => {
      if (reloaded) return;
      reloaded = true;
      writeAutoApplyTimestamp(Date.now());
      if (typeof window !== 'undefined' && window.location) {
        window.location.reload();
      }
    },
    { once: true },
  );
  worker.postMessage?.({ type: 'SKIP_WAITING_IF_SOLO' });
}

function publishWaitingWorker(
  worker: ServiceWorkerLike,
  swContainer: ServiceWorkerContainerLike,
  localCallback?: (applyUpdate: () => void) => void,
): void {
  const applyUpdate = () => {
    let reloaded = false;
    swContainer.addEventListener?.(
      'controllerchange',
      () => {
        if (reloaded) return;
        reloaded = true;
        if (typeof window !== 'undefined' && window.location) {
          window.location.reload();
        }
      },
      { once: true },
    );
    worker.postMessage?.({ type: 'SKIP_WAITING' });
  };

  stagedApplyUpdate = applyUpdate;
  localCallback?.(applyUpdate);
  for (const observer of updateObservers) {
    observer(applyUpdate);
  }
}

/**
 * Subscribes to staged Service Worker updates registered via `registerOfflineServiceWorker`.
 * Immediately invokes `listener` if an update is already waiting.
 */
export function observeServiceWorkerUpdate(listener: ServiceWorkerUpdateObserver): () => void {
  updateObservers.add(listener);
  if (stagedApplyUpdate) {
    listener(stagedApplyUpdate);
  }
  return () => {
    updateObservers.delete(listener);
  };
}

/** Resets module-level staged update state (for unit tests). */
export function resetStagedServiceWorkerUpdateForTests(): void {
  stagedApplyUpdate = null;
  updateObservers.clear();
}

/** Minimal `navigator.storage` contract for persistent storage requests. */
export interface StorageManagerLike {
  persist?: () => Promise<boolean>;
}

/** Minimal `window` event target contract for `online` / `offline` status observation. */
export interface OnlineStatusWindowLike {
  addEventListener(type: 'online' | 'offline', listener: () => void): void;
  removeEventListener(type: 'online' | 'offline', listener: () => void): void;
}

/**
 * Requests persistent browser storage via `navigator.storage.persist()` so cached
 * offline datasets are less likely to be evicted under storage pressure.
 * Returns `false` when unsupported or rejected.
 */
export async function requestPersistentStorage(
  storageManager: StorageManagerLike | undefined = (
    globalThis as unknown as { readonly navigator?: { readonly storage?: StorageManagerLike } }
  ).navigator?.storage,
): Promise<boolean> {
  if (!storageManager || typeof storageManager.persist !== 'function') {
    return false;
  }
  try {
    return await storageManager.persist();
  } catch {
    return false;
  }
}

/**
 * Subscribes to browser `online` and `offline` events and returns an unsubscribe function.
 * Safely returns a no-op unsubscribe function in non-browser runtimes.
 */
export function subscribeOnlineStatus(
  onChange: (online: boolean) => void,
  target: OnlineStatusWindowLike | undefined = typeof window !== 'undefined'
    ? (window as unknown as OnlineStatusWindowLike)
    : undefined,
): () => void {
  if (
    !target ||
    typeof target.addEventListener !== 'function' ||
    typeof target.removeEventListener !== 'function'
  ) {
    return () => {};
  }
  const handleOnline = () => onChange(true);
  const handleOffline = () => onChange(false);
  target.addEventListener('online', handleOnline);
  target.addEventListener('offline', handleOffline);
  return () => {
    target.removeEventListener('online', handleOnline);
    target.removeEventListener('offline', handleOffline);
  };
}

/**
 * Registers the offline Service Worker, triggers update checks, and publishes waiting updates.
 */
export async function registerOfflineServiceWorker(
  swContainer: ServiceWorkerContainerLike | undefined = typeof navigator !== 'undefined'
    ? navigator.serviceWorker
    : undefined,
  scriptUrlOrOptions: string | RegisterServiceWorkerOptions = '/sw.js',
  scopeArg: string = '/',
): Promise<boolean> {
  if (!swContainer || typeof swContainer.register !== 'function') {
    return false;
  }

  const opts: RegisterServiceWorkerOptions =
    typeof scriptUrlOrOptions === 'string'
      ? { scriptUrl: scriptUrlOrOptions, scope: scopeArg }
      : scriptUrlOrOptions;
  const resolved = resolveServiceWorkerPaths(opts.baseUrl);
  const scriptUrl = opts.scriptUrl ?? resolved.scriptUrl;
  const scope = opts.scope ?? resolved.scope;

  try {
    const reg = (await swContainer.register(scriptUrl, { scope })) as
      ServiceWorkerRegistrationLike | undefined;

    if (reg?.waiting && swContainer.controller) {
      if (opts.autoApplyOnBoot !== false) {
        tryAutoApplyWaitingWorkerOnBoot(reg.waiting, swContainer);
      }
      publishWaitingWorker(reg.waiting, swContainer, opts.onUpdateWaiting);
    }

    reg?.addEventListener?.('updatefound', () => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener?.('statechange', () => {
        if (installing.state === 'installed' && swContainer.controller) {
          publishWaitingWorker(installing, swContainer, opts.onUpdateWaiting);
        }
      });
    });

    void reg?.update?.().catch(() => {});
    return true;
  } catch {
    return false;
  }
}
