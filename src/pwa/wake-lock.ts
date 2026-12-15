// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Automatic Screen Wake Lock controller (`ScreenWakeLockController`) so handheld phones
 * and FOH tablets do not dim or lock mid-set. Re-acquires automatically when returning
 * to the foreground tab (`visibilitychange`).
 *
 * Uses zero-DOM structural interfaces so `stagebus/pwa/client` remains safe in Node and Workers.
 */

/** Minimal `WakeLockSentinel` structural contract for screen wake locks. */
export interface WakeLockSentinelLike {
  readonly released?: boolean;
  release(): Promise<void>;
  addEventListener?(type: 'release', listener: () => void): void;
  removeEventListener?(type: 'release', listener: () => void): void;
}

/** Minimal `navigator.wakeLock` API surface for screen wake-lock requests. */
export interface WakeLockApiLike {
  request(type: 'screen'): Promise<WakeLockSentinelLike>;
}

/** Visibility state string matching `Document.visibilityState`. */
export type VisibilityStateLike = 'visible' | 'hidden' | 'prerender' | (string & {});

/** Minimal document visibility event surface for re-acquiring wake locks on foregrounding. */
export interface VisibilityDocumentLike {
  readonly visibilityState: VisibilityStateLike;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
  removeEventListener(type: 'visibilitychange', listener: () => void): void;
}

/** Dependency overrides and status callback for {@link ScreenWakeLockController}. */
export interface ScreenWakeLockOptions {
  readonly wakeLock?: WakeLockApiLike | null;
  readonly doc?: VisibilityDocumentLike | null;
  readonly onChange?: (active: boolean) => void;
}

interface WakeLockGlobals {
  readonly navigator?: { readonly wakeLock?: WakeLockApiLike };
  readonly document?: VisibilityDocumentLike;
}

function defaultWakeLockApi(): WakeLockApiLike | null {
  const env = globalThis as unknown as WakeLockGlobals;
  return env.navigator?.wakeLock ?? null;
}

function defaultVisibilityDoc(): VisibilityDocumentLike | null {
  const env = globalThis as unknown as WakeLockGlobals;
  return env.document ?? null;
}

/** Manages Screen Wake Lock acquisition, release, and foreground tab re-acquisition. */
export class ScreenWakeLockController {
  private readonly wakeLock: WakeLockApiLike | null;
  private readonly doc: VisibilityDocumentLike | null;
  private readonly onChange?: (active: boolean) => void;

  private desired = false;
  private sentinel: WakeLockSentinelLike | null = null;
  private pendingRequest: Promise<void> | null = null;
  private listeningVisibility = false;

  constructor(options: ScreenWakeLockOptions = {}) {
    this.wakeLock = options.wakeLock !== undefined ? options.wakeLock : defaultWakeLockApi();
    this.doc = options.doc !== undefined ? options.doc : defaultVisibilityDoc();
    this.onChange = options.onChange;
  }

  /** Whether the Screen Wake Lock API is available in the current environment. */
  public get isSupported(): boolean {
    return this.wakeLock !== null;
  }

  /** Whether a screen wake lock is currently held and unreleased. */
  public get isActive(): boolean {
    return this.sentinel !== null && !this.sentinel.released;
  }

  private readonly handleVisibilityChange = (): void => {
    if (this.desired && this.doc?.visibilityState === 'visible') {
      void this.acquireIfNeeded();
    }
  };

  private readonly handleSentinelRelease = (): void => {
    this.sentinel = null;
    this.onChange?.(false);
  };

  /** Sets whether the screen wake lock should be held, acquiring or releasing accordingly. */
  public async setDesired(nextDesired: boolean): Promise<void> {
    this.desired = nextDesired;
    if (nextDesired) {
      this.attachVisibilityListener();
      await this.acquireIfNeeded();
      return;
    }
    this.detachVisibilityListener();
    await this.releaseCurrent();
  }

  /** Releases any active wake lock and detaches all event listeners. */
  public dispose(): void {
    this.desired = false;
    this.detachVisibilityListener();
    void this.releaseCurrent();
  }

  private attachVisibilityListener(): void {
    if (this.listeningVisibility || !this.doc) return;
    this.doc.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.listeningVisibility = true;
  }

  private detachVisibilityListener(): void {
    if (!this.listeningVisibility || !this.doc) return;
    this.doc.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.listeningVisibility = false;
  }

  private async acquireIfNeeded(): Promise<void> {
    if (!this.desired || !this.wakeLock) return;
    if (this.doc && this.doc.visibilityState !== 'visible') return;
    if (this.isActive) return;
    if (this.pendingRequest) {
      await this.pendingRequest;
      return;
    }

    const req = (async () => {
      try {
        const acquired = await this.wakeLock!.request('screen');
        if (!this.desired) {
          await acquired.release().catch(() => {});
          return;
        }
        acquired.addEventListener?.('release', this.handleSentinelRelease);
        this.sentinel = acquired;
        this.onChange?.(true);
      } catch {
        // Silently ignore rejections (e.g. OS Low Power Mode or backgrounded tab)
        this.sentinel = null;
        this.onChange?.(false);
      } finally {
        this.pendingRequest = null;
      }
    })();

    this.pendingRequest = req;
    await req;
  }

  private async releaseCurrent(): Promise<void> {
    const current = this.sentinel;
    this.sentinel = null;
    if (!current) return;
    current.removeEventListener?.('release', this.handleSentinelRelease);
    try {
      await current.release();
    } catch {
      // Ignore already-released errors
    }
    this.onChange?.(false);
  }
}
