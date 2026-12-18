// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Browser-safe PWA client utilities (`stagebus/pwa/client`), combining Service Worker
 * registration/update helpers, Window Controls Overlay observation, and Screen Wake Lock control.
 */

export {
  observeServiceWorkerUpdate,
  registerOfflineServiceWorker,
  requestPersistentStorage,
  resetStagedServiceWorkerUpdateForTests,
  resolveServiceWorkerPaths,
  subscribeOnlineStatus,
  type OnlineStatusWindowLike,
  type RegisterServiceWorkerOptions,
  type ResolvedServiceWorkerPaths,
  type ServiceWorkerContainerLike,
  type ServiceWorkerLike,
  type ServiceWorkerRegistrationLike,
  type ServiceWorkerUpdateObserver,
  type StorageManagerLike,
} from './register-sw.js';

export {
  getWindowControlsOverlaySnapshot,
  observeWindowControlsOverlay,
  type MediaQueryListLike,
  type TitlebarAreaRectLike,
  type WcoEnvironmentLike,
  type WindowControlsOverlayLike,
  type WindowControlsOverlaySnapshot,
} from './wco.js';

export {
  ScreenWakeLockController,
  type ScreenWakeLockOptions,
  type VisibilityDocumentLike,
  type VisibilityStateLike,
  type WakeLockApiLike,
  type WakeLockSentinelLike,
} from './wake-lock.js';
