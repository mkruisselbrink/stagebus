// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Side-effect registration module for the `<sbus-connector-picker>` custom element.
 */

import { SbusConnectorPicker } from '../audio-ui/sbus-connector-picker.js';

/** Idempotently registers the `<sbus-connector-picker>` custom element when running in a browser DOM. */
export function defineSbusConnectorPicker(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sbus-connector-picker')) {
    customElements.define('sbus-connector-picker', SbusConnectorPicker);
  }
}

defineSbusConnectorPicker();
