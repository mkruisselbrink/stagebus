// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sbus-toast>`. */

import { SbusToast } from '../ui/overlays/sbus-toast.js';

/** Idempotently registers the `<sbus-toast>` custom element in the global registry. */
export function defineSbusToast(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sbus-toast')) {
    customElements.define('sbus-toast', SbusToast);
  }
}

defineSbusToast();
