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
  ShellWindowController,
  blurFocusedNumberInputOnWheel,
  type ShellWindowControllerOptions,
  type WcoSafeInsets,
  type WcoTitlebarGeometry,
} from './shell-window-controller.js';
export { ToastController, type ToastControllerOptions } from './toast-controller.js';
export { announce, supportsAriaNotify, type SbusToastVariant } from './announce.js';
