// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sbus-confirm-dialog>` and `<sbus-modal>`. */

import { SbusConfirmDialog } from '../ui/overlays/sbus-confirm-dialog.js';
import { defineSbusModal } from './sbus-modal.js';

/**
 * Idempotently registers `<sbus-modal>` and `<sbus-confirm-dialog>` in the global
 * custom element registry.
 */
export function defineSbusConfirmDialog(): void {
  defineSbusModal();
  if (typeof customElements !== 'undefined' && !customElements.get('sbus-confirm-dialog')) {
    customElements.define('sbus-confirm-dialog', SbusConfirmDialog);
  }
}

defineSbusConfirmDialog();
