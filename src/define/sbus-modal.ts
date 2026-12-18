// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sbus-modal>`. */

import { SbusModal } from '../ui/overlays/sbus-modal.js';

/** Idempotently registers the `<sbus-modal>` custom element in the global registry. */
export function defineSbusModal(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sbus-modal')) {
    customElements.define('sbus-modal', SbusModal);
  }
}

defineSbusModal();
