// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sbus-status-banner>`. */

import { SbusStatusBanner } from '../ui/overlays/sbus-status-banner.js';

/** Idempotently registers the `<sbus-status-banner>` custom element in the global registry. */
export function defineSbusStatusBanner(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sbus-status-banner')) {
    customElements.define('sbus-status-banner', SbusStatusBanner);
  }
}

defineSbusStatusBanner();
