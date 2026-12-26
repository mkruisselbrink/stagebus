// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Public entry point re-exporting shared StageBus UI design tokens, Lit components,
 * reactive controllers, keyboard shortcut routing, and inspector primitives.
 */

export {
  SBUS_COMFORTABLE_DENSITY_CSS,
  SBUS_ROOT_TOKENS_CSS,
  sbusComfortableDensityCss,
  sbusTokensCss,
} from './styles/tokens.css.js';
export { SBUS_SELECT_CHEVRON_DATA_URI, sbusControlsCss } from './styles/controls.css.js';
export { sbusPanelsCss } from './styles/panels.css.js';
export { sbusPopoverCss } from './styles/popover.css.js';
export { sbusWcoCss } from './styles/wco.css.js';
export { sbusLcdCss } from './styles/lcd.css.js';
export { sbusTopbarCss } from './styles/topbar.css.js';
export { sbusComboboxCss } from './controls/sbus-combobox.css.js';
export { sbusEmbedDocSwitcherCss } from './controls/embed-doc-switcher.css.js';
export {
  renderSbusEmbedDocSwitcher,
  type SbusEmbedDocSwitcherOptions,
} from './controls/embed-doc-switcher.js';
export { sbusLazyFallbackCss } from './styles/lazy-fallback.css.js';
export { filterComboboxOptions, type ComboboxOption } from './controls/combobox-filter.js';
export {
  ComboboxListboxController,
  handleComboboxNavKeydown,
  type ComboboxListboxControllerOptions,
  type ComboboxListboxHost,
  type ComboboxNavKeydownOptions,
} from './controls/combobox-listbox-controller.js';
export { SbusComboboxBase } from './controls/sbus-combobox.js';
export { SbusMultiComboboxBase, type MultiComboboxGroup } from './controls/sbus-multi-combobox.js';
export {
  StoreSubscriptionController,
  shallowEqual,
  type StoreSubscriptionOptions,
  type SubscribableSource,
} from './controllers/store-subscription.js';
export {
  PRELOAD_OFFLINE_MESSAGE,
  SW_UPDATE_READY_MESSAGE,
  ShellWindowController,
  blurFocusedNumberInputOnWheel,
  type ShellWindowControllerOptions,
  type WcoSafeInsets,
  type WcoTitlebarGeometry,
} from './controllers/shell-window-controller.js';
export { ToastController, type ToastControllerOptions } from './controllers/toast-controller.js';
export { announce, supportsAriaNotify, type SbusToastVariant } from './controllers/announce.js';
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
  type LazyElementControllerOptions,
  type LazyFallbackRenderOptions,
  type LazyLoadEntryState,
  type LazyLoadOrigin,
  type LazyLoadRetryOptions,
  type LazyLoadStatus,
  type PrefetchIdleOptions,
} from './controllers/lazy-load.js';
export {
  renderAudioInterfaceIconSvg,
  renderChevronDownSvg,
  renderHelpQuestionSvg,
  renderPauseIconSvg,
  renderPlayIconSvg,
  renderRedoIconSvg,
  renderSineWaveIconSvg,
  renderSlidersIconSvg,
  renderStopSquareIconSvg,
  renderUndoIconSvg,
} from './icons/sbus-icons.js';
export {
  closePopoverById,
  hasOpenPopover,
  positionPopoverFallback,
  syncAnchoredPopoverToggle,
  toggleAnchoredPopover,
  type PopoverParentRootLike,
} from './overlays/sbus-popover.js';
export {
  clampNum,
  numVal,
  renderCoordinateGrid,
  type CoordinateFieldSpec,
} from './inspector/field-primitives.js';
export {
  SbusEntityTree,
  type EntitySelectEventDetail,
  type EntityToggleEventDetail,
  type EntityTreeItem,
  type EntityTreeSectionModel,
  type EntityTreeToggleModel,
} from './tree/entity-tree.js';
export { SbusModal, getTopOpenModal, type SbusModalClosedBy } from './overlays/sbus-modal.js';
export { type ModalToastHost } from './overlays/modal-stack.js';
export { SbusToast } from './overlays/sbus-toast.js';
export {
  SbusConfirmDialog,
  requestConfirmDialog,
  requestPromptDialog,
  type ConfirmDialogOptions,
  type ConfirmDialogTone,
  type PromptDialogOptions,
} from './overlays/sbus-confirm-dialog.js';
export {
  SbusSessionConflictDialog,
  type SessionConflictAction,
  type SessionConflictResolveDetail,
} from './overlays/sbus-session-conflict-dialog.js';
export {
  SbusStatusBanner,
  sbusStatusBannerCss,
  type StatusBannerTone,
} from './overlays/sbus-status-banner.js';
export {
  SbusHelpModal,
  renderGithubMarkSvg,
  resolveHelpCommitLink,
  type HelpCommitLink,
  type HelpResourceLink,
  type HelpShortcutItem,
} from './overlays/sbus-help-modal.js';
export {
  dispatchKeyboardShortcut,
  handleTablistKeydown,
  isEditableShortcutTarget,
  isOpenModalDialogTarget,
  type ShortcutEventLike,
  type ShortcutRouterConfig,
  type TablistKeydownOptions,
} from './keyboard/shortcut-router.js';
