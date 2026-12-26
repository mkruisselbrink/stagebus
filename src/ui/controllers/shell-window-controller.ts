// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Lit reactive controller and helpers for top-level application shell `window` listeners,
 * Window Controls Overlay geometry, responsive media queries, and PWA update lifecycles.
 */

import type { ReactiveController, ReactiveControllerHost } from 'lit';

interface NumberInputCandidate {
  readonly tagName?: string;
  readonly type?: string;
  readonly matches?: (selector: string) => boolean;
  readonly getRootNode?: () => { readonly activeElement?: unknown };
  readonly ownerDocument?: { readonly activeElement?: unknown };
  blur?: () => void;
}

/**
 * Blurs a focused `<input type="number">` when a `wheel` gesture targets it so
 * Chromium/Blink does not step the numeric value (which is inverted under macOS
 * Natural Scrolling and hijacks scrollable inspector panes), while keeping the
 * listener `{ capture: true, passive: true }` so container scrolling stays smooth.
 */
export function blurFocusedNumberInputOnWheel(ev: {
  readonly target?: unknown;
  readonly composedPath?: () => readonly unknown[];
}): boolean {
  const path = typeof ev.composedPath === 'function' ? ev.composedPath() : [ev.target];
  for (const entry of path) {
    if (!entry || typeof entry !== 'object') continue;
    const el = entry as NumberInputCandidate;
    if (el.tagName?.toUpperCase() !== 'INPUT' || el.type !== 'number') continue;
    const rootActive = el.getRootNode?.()?.activeElement ?? el.ownerDocument?.activeElement;
    const isFocused =
      rootActive === el || (typeof el.matches === 'function' && el.matches(':focus'));
    if (isFocused && typeof el.blur === 'function') {
      el.blur();
      return true;
    }
    return false;
  }
  return false;
}

/** Reported Window Controls Overlay titlebar bounding box and visibility state. */
export interface WcoTitlebarGeometry {
  readonly visible: boolean;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Computed pixel insets around the Window Controls Overlay caption controls. */
export interface WcoSafeInsets {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly height: number;
}

/** Configuration callbacks and feature flags for `ShellWindowController`. */
export interface ShellWindowControllerOptions {
  /** Global `keydown` handler attached on `window` while connected. */
  readonly onKeyDown?: (ev: KeyboardEvent) => void;
  /** Browser Back/Forward `popstate` handler attached on `window` while connected. */
  readonly onPopState?: (ev: PopStateEvent) => void;
  /**
   * Invoked immediately when the document transitions to `visibilityState === 'hidden'`,
   * on `window` `pagehide`, and right before applying a staged Service Worker update
   * so debounced `localStorage` / `IndexedDB` writes are never lost on tab close or swipe-away.
   */
  readonly onFlushPersistence?: () => void;
  /** Optional responsive viewport media query (e.g. `'(max-width: 679px)'`). */
  readonly mediaQuery?: string;
  /** Invoked on connect and whenever `mediaQuery` match state changes. */
  readonly onMediaQueryChange?: (matches: boolean) => void;
  /**
   * Optional Window Controls Overlay observer factory (e.g. `observeWindowControlsOverlay`
   * from `stagebus/pwa/client`), keeping `stagebus/ui` decoupled from `stagebus/pwa`.
   */
  readonly observeWco?: (onChange: (state: boolean | WcoTitlebarGeometry) => void) => () => void;
  /**
   * Optional staged Service Worker update observer (e.g. `observeServiceWorkerUpdate`
   * from `stagebus/pwa/client`).
   */
  readonly observeSwUpdate?: (onReady: (applyUpdate: () => void) => void) => () => void;
  /**
   * Automatically listens for `window` `'vite:preloadError'` events and triggers
   * {@link ShellWindowController.notifyPreloadError} without calling `preventDefault()`,
   * allowing Vite to rethrow failed chunk imports into `loadOnce` / `LazyElementController`.
   * Enabled (`true`) by default.
   */
  readonly handlePreloadError?: boolean;
  /**
   * Blurs focused `<input type="number">` elements on `wheel` capture so scrolling
   * over an inspector field scrolls the sidebar instead of stepping live parameters.
   * Enabled (`true`) by default.
   */
  readonly disableNumberInputWheel?: boolean;
}

const WHEEL_CAPTURE_OPTIONS: AddEventListenerOptions = {
  capture: true,
  passive: true,
};

const ZERO_WCO_INSETS: WcoSafeInsets = {
  left: 0,
  right: 0,
  top: 0,
  height: 0,
};

/** Default status message when a new Service Worker update or stale-chunk reload is ready. */
export const SW_UPDATE_READY_MESSAGE = 'A newer version is ready.';

/** Default status message when a chunk preload failed while the browser is offline. */
export const PRELOAD_OFFLINE_MESSAGE =
  "You're offline — couldn't load this section. Check your connection and retry.";

/**
 * Reusable Lit `ReactiveController` managing top-level application shell `window` listeners
 * (`keydown`, `popstate`, `online`/`offline`, `visibilitychange`/`pagehide` persistence flush,
 * passive `<input type="number">` wheel guard, responsive `matchMedia`, WCO state, and staged PWA updates).
 */
export class ShellWindowController implements ReactiveController {
  public wcoVisible = false;
  public wcoInsets: WcoSafeInsets = ZERO_WCO_INSETS;
  public mediaMatches = false;
  public swUpdateReady = false;
  public swUpdateDismissed = false;
  public isOffline = typeof navigator !== 'undefined' ? navigator.onLine === false : false;
  public preloadErrorOffline = false;

  private readonly host: ReactiveControllerHost;
  private readonly options: ShellWindowControllerOptions;
  private mql: MediaQueryList | null = null;
  private unsubWco: (() => void) | null = null;
  private unsubSwUpdate: (() => void) | null = null;
  private applySwUpdateFn: (() => void) | null = null;
  private lastWcoGeometry: WcoTitlebarGeometry | null = null;

  private readonly handleMediaChange = (ev: MediaQueryListEvent): void => {
    this.mediaMatches = ev.matches;
    this.options.onMediaQueryChange?.(ev.matches);
    this.host.requestUpdate();
  };

  private readonly handleWindowWheel = (ev: WheelEvent): void => {
    blurFocusedNumberInputOnWheel(ev);
  };

  private readonly handleVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      this.options.onFlushPersistence?.();
    }
  };

  private readonly handlePageHide = (): void => {
    this.options.onFlushPersistence?.();
  };

  private readonly handleWindowResize = (): void => {
    if (this.lastWcoGeometry?.visible) {
      this.syncWcoInsetsFromGeometry(this.lastWcoGeometry);
    }
  };

  private readonly handleVitePreloadError = (): void => {
    this.notifyPreloadError();
  };

  private readonly handleOnline = (): void => {
    this.isOffline = false;
    this.preloadErrorOffline = false;
    this.host.requestUpdate();
  };

  private readonly handleOffline = (): void => {
    this.isOffline = true;
    this.host.requestUpdate();
  };

  private syncWcoInsetsFromGeometry(geom: WcoTitlebarGeometry): void {
    if (!geom.visible) {
      if (this.wcoVisible || this.wcoInsets !== ZERO_WCO_INSETS) {
        this.wcoVisible = false;
        this.wcoInsets = ZERO_WCO_INSETS;
        this.host.requestUpdate();
      }
      return;
    }
    const vw = typeof window !== 'undefined' ? window.innerWidth : 0;
    const left = Math.max(0, Math.round(geom.x));
    const right = vw > 0 && geom.width > 0 ? Math.max(0, Math.round(vw - geom.x - geom.width)) : 0;
    const top = Math.max(0, Math.round(geom.y));
    const height = Math.max(0, Math.round(geom.height));

    if (
      !this.wcoVisible ||
      this.wcoInsets.left !== left ||
      this.wcoInsets.right !== right ||
      this.wcoInsets.top !== top ||
      this.wcoInsets.height !== height
    ) {
      this.wcoVisible = true;
      this.wcoInsets = { left, right, top, height };
      this.host.requestUpdate();
    }
  }

  constructor(host: ReactiveControllerHost, options: ShellWindowControllerOptions) {
    this.host = host;
    this.options = options;
    host.addController(this);
  }

  /** Returns the current update-ready or offline-preload banner message, or `null` when idle or dismissed. */
  public get updateOrOfflineMessage(): string | null {
    if (this.swUpdateReady && !this.swUpdateDismissed) return SW_UPDATE_READY_MESSAGE;
    if (this.preloadErrorOffline) return PRELOAD_OFFLINE_MESSAGE;
    return null;
  }

  /**
   * Dismisses the visible Service Worker update banner for the current session while keeping
   * {@link swUpdateReady} `true` so help/about menus can still apply the update later.
   */
  public dismissServiceWorkerUpdate(): void {
    if (!this.swUpdateDismissed) {
      this.swUpdateDismissed = true;
      this.host.requestUpdate();
    }
  }

  /**
   * Records a Vite chunk preload failure: sets {@link preloadErrorOffline} when `navigator.onLine === false`
   * (without falsely claiming a new version is available), or marks {@link swUpdateReady} when online.
   */
  public notifyPreloadError(): void {
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (offline) {
      if (!this.preloadErrorOffline || !this.isOffline) {
        this.isOffline = true;
        this.preloadErrorOffline = true;
        this.host.requestUpdate();
      }
      return;
    }
    if (!this.swUpdateReady || this.swUpdateDismissed || this.preloadErrorOffline) {
      this.swUpdateReady = true;
      this.swUpdateDismissed = false;
      this.preloadErrorOffline = false;
      this.host.requestUpdate();
    }
  }

  /** Flushes pending persistence and activates the waiting Service Worker (`SKIP_WAITING`), or reloads on preload-error fallback. */
  public applyServiceWorkerUpdate(): void {
    this.options.onFlushPersistence?.();
    if (this.applySwUpdateFn) {
      this.applySwUpdateFn();
      return;
    }
    if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
      window.location.reload();
    }
  }

  public hostConnected(): void {
    if (typeof navigator !== 'undefined') {
      this.isOffline = navigator.onLine === false;
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleOnline);
      window.addEventListener('offline', this.handleOffline);
      if (this.options.onKeyDown) {
        window.addEventListener('keydown', this.options.onKeyDown);
      }
      if (this.options.onPopState) {
        window.addEventListener('popstate', this.options.onPopState);
      }
      if (this.options.onFlushPersistence) {
        window.addEventListener('pagehide', this.handlePageHide);
        if (typeof document !== 'undefined') {
          document.addEventListener('visibilitychange', this.handleVisibilityChange);
        }
      }
      if (this.options.disableNumberInputWheel !== false) {
        window.addEventListener('wheel', this.handleWindowWheel, WHEEL_CAPTURE_OPTIONS);
      }
      if (this.options.mediaQuery && typeof window.matchMedia === 'function') {
        this.mql = window.matchMedia(this.options.mediaQuery);
        this.mediaMatches = this.mql.matches;
        this.options.onMediaQueryChange?.(this.mediaMatches);
        this.mql.addEventListener('change', this.handleMediaChange);
      }
      if (this.options.observeWco) {
        window.addEventListener('resize', this.handleWindowResize);
      }
      if (this.options.handlePreloadError !== false) {
        window.addEventListener('vite:preloadError', this.handleVitePreloadError);
      }
    }

    if (this.options.observeWco) {
      this.unsubWco = this.options.observeWco((state) => {
        if (typeof state === 'boolean') {
          this.lastWcoGeometry = null;
          if (this.wcoVisible !== state) {
            this.wcoVisible = state;
            this.wcoInsets = ZERO_WCO_INSETS;
            this.host.requestUpdate();
          }
          return;
        }
        this.lastWcoGeometry = state;
        this.syncWcoInsetsFromGeometry(state);
      });
    }

    if (this.options.observeSwUpdate) {
      this.unsubSwUpdate = this.options.observeSwUpdate((apply) => {
        this.applySwUpdateFn = apply;
        if (!this.swUpdateReady) {
          this.swUpdateReady = true;
          this.host.requestUpdate();
        }
      });
    }
  }

  public hostDisconnected(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline);
      window.removeEventListener('offline', this.handleOffline);
      if (this.options.onKeyDown) {
        window.removeEventListener('keydown', this.options.onKeyDown);
      }
      if (this.options.onPopState) {
        window.removeEventListener('popstate', this.options.onPopState);
      }
      if (this.options.onFlushPersistence) {
        window.removeEventListener('pagehide', this.handlePageHide);
        if (typeof document !== 'undefined') {
          document.removeEventListener('visibilitychange', this.handleVisibilityChange);
        }
      }
      if (this.options.disableNumberInputWheel !== false) {
        window.removeEventListener('wheel', this.handleWindowWheel, true);
      }
      if (this.options.observeWco) {
        window.removeEventListener('resize', this.handleWindowResize);
      }
      if (this.options.handlePreloadError !== false) {
        window.removeEventListener('vite:preloadError', this.handleVitePreloadError);
      }
    }
    this.mql?.removeEventListener('change', this.handleMediaChange);
    this.mql = null;
    this.unsubWco?.();
    this.unsubWco = null;
    this.unsubSwUpdate?.();
    this.unsubSwUpdate = null;
  }
}
