// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Side-effect registration module for the `<sbus-connector-multi-picker>` custom element.
 */

import { SbusConnectorMultiPicker } from '../audio-ui/sbus-connector-multi-picker.js';

/** Idempotently registers the `<sbus-connector-multi-picker>` custom element when running in a browser DOM. */
export function defineSbusConnectorMultiPicker(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sbus-connector-multi-picker')) {
    customElements.define('sbus-connector-multi-picker', SbusConnectorMultiPicker);
  }
}

defineSbusConnectorMultiPicker();
