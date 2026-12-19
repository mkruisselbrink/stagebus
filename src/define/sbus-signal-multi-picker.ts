// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Side-effect registration module for the `<sbus-signal-multi-picker>` custom element.
 */

import { SbusSignalMultiPicker } from '../audio-ui/sbus-signal-multi-picker.js';

/** Idempotently registers the `<sbus-signal-multi-picker>` custom element when running in a browser DOM. */
export function defineSbusSignalMultiPicker(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sbus-signal-multi-picker')) {
    customElements.define('sbus-signal-multi-picker', SbusSignalMultiPicker);
  }
}

defineSbusSignalMultiPicker();
