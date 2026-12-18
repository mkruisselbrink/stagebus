// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sbus-help-modal>` and `<sbus-modal>`. */

import { SbusHelpModal } from '../ui/overlays/sbus-help-modal.js';
import { defineSbusModal } from './sbus-modal.js';

/**
 * Idempotently registers `<sbus-modal>` and `<sbus-help-modal>` in the global
 * custom element registry.
 */
export function defineSbusHelpModal(): void {
  defineSbusModal();
  if (typeof customElements !== 'undefined' && !customElements.get('sbus-help-modal')) {
    customElements.define('sbus-help-modal', SbusHelpModal);
  }
}

defineSbusHelpModal();
