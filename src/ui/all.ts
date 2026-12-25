// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Side-effect entry point (`stagebus/ui/all`) registering all `stagebus/ui` custom elements. */

import { defineSbusConfirmDialog } from '../define/sbus-confirm-dialog.js';
import { defineSbusEntityTree } from '../define/sbus-entity-tree.js';
import { defineSbusHelpModal } from '../define/sbus-help-modal.js';
import { defineSbusModal } from '../define/sbus-modal.js';
import { defineSbusSessionConflictDialog } from '../define/sbus-session-conflict-dialog.js';
import { defineSbusStatusBanner } from '../define/sbus-status-banner.js';
import { defineSbusToast } from '../define/sbus-toast.js';

/** Idempotently registers all `stagebus/ui` custom elements in the global registry. */
export function defineAllSbusUiElements(): void {
  defineSbusModal();
  defineSbusToast();
  defineSbusConfirmDialog();
  defineSbusSessionConflictDialog();
  defineSbusHelpModal();
  defineSbusStatusBanner();
  defineSbusEntityTree();
}

defineAllSbusUiElements();
