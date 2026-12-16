// Copyright (C) 2026 WebSoundTools Contributors
// SPDX-License-Identifier: MIT

/**
 * Public entry point re-exporting shared FOH UI design tokens, Lit components,
 * reactive controllers, keyboard shortcut routing, and inspector primitives.
 */

export { SBUS_ROOT_TOKENS_CSS, sbusTokensCss } from './styles/tokens.css.js';
export { SBUS_SELECT_CHEVRON_DATA_URI, sbusControlsCss } from './styles/controls.css.js';
export { sbusPanelsCss } from './styles/panels.css.js';
export { sbusPopoverCss } from './styles/popover.css.js';
export { sbusTopbarCss } from './styles/topbar.css.js';
export { sbusComboboxCss } from './controls/sbus-combobox.css.js';
export {
  SbusComboboxBase,
  filterComboboxOptions,
  type ComboboxOption,
} from './controls/sbus-combobox.js';
export {
  StoreSubscriptionController,
  shallowEqual,
  type StoreSubscriptionOptions,
  type SubscribableSource,
} from './controllers/store-subscription.js';
export {
  ShellWindowController,
  blurFocusedNumberInputOnWheel,
  type ShellWindowControllerOptions,
  type WcoSafeInsets,
  type WcoTitlebarGeometry,
} from './controllers/shell-window-controller.js';
export { downloadTextFile, slugifyFilename } from './dom/download-file.js';
export {
  renderAudioInterfaceIconSvg,
  renderChevronDownSvg,
  renderGroundBounceIconSvg,
  renderHelpQuestionSvg,
  renderMeterWaveIconSvg,
  renderPauseIconSvg,
  renderPlayIconSvg,
  renderRedoIconSvg,
  renderSineWaveIconSvg,
  renderSlidersIconSvg,
  renderSpeakerCabinetIconSvg,
  renderStopSquareIconSvg,
  renderUndoIconSvg,
  renderWsmAppMarkSvg,
  renderWssAppMarkSvg,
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
  renderEntityTreeSection,
  type EntityTreeRowItem,
  type EntityTreeSectionProps,
  type EntityTreeToggleConfig,
} from './tree/entity-tree.js';
export {
  SbusModal,
  getTopOpenModal,
  type SbusModalClosedBy,
  type SbusToastVariant,
} from './overlays/sbus-modal.js';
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
