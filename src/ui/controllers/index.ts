// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Public subpath barrel (`stagebus/ui/controllers`) exporting reactive UI controllers and announce helpers. */

export {
  StoreSubscriptionController,
  shallowEqual,
  type StoreSubscriptionOptions,
  type SubscribableSource,
} from './store-subscription.js';
export {
  PRELOAD_OFFLINE_MESSAGE,
  SW_UPDATE_READY_MESSAGE,
  ShellWindowController,
  blurFocusedNumberInputOnWheel,
  type ShellWindowControllerOptions,
  type WcoSafeInsets,
  type WcoTitlebarGeometry,
} from './shell-window-controller.js';
export { ToastController, type ToastControllerOptions } from './toast-controller.js';
export { announce, supportsAriaNotify, type SbusToastVariant } from './announce.js';
export {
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
  type LazyElementControllerOptions,
  type LazyFallbackRenderOptions,
  type LazyLoadEntryState,
  type LazyLoadOrigin,
  type LazyLoadRetryOptions,
  type LazyLoadStatus,
  type PrefetchIdleOptions,
} from './lazy-load.js';
