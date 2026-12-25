// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sbus-session-conflict-dialog>` and `<sbus-modal>`. */

import { SbusSessionConflictDialog } from '../ui/overlays/sbus-session-conflict-dialog.js';
import { defineSbusModal } from './sbus-modal.js';

/**
 * Idempotently registers `<sbus-modal>` and `<sbus-session-conflict-dialog>` in the global
 * custom element registry.
 */
export function defineSbusSessionConflictDialog(): void {
  defineSbusModal();
  if (
    typeof customElements !== 'undefined' &&
    !customElements.get('sbus-session-conflict-dialog')
  ) {
    customElements.define('sbus-session-conflict-dialog', SbusSessionConflictDialog);
  }
}

defineSbusSessionConflictDialog();
