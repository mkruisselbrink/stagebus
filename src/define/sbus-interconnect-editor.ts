// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Side-effect registration module for `<sbus-interconnect-editor>` and its
 * child pickers (`<sbus-connector-picker>` and `<sbus-signal-multi-picker>`).
 */

import { SbusInterconnectEditor } from '../audio-ui/sbus-interconnect-editor.js';
import { defineSbusConnectorPicker } from './sbus-connector-picker.js';
import { defineSbusSignalMultiPicker } from './sbus-signal-multi-picker.js';

/**
 * Idempotently registers `<sbus-connector-picker>`, `<sbus-signal-multi-picker>`,
 * and `<sbus-interconnect-editor>` in the global custom element registry.
 */
export function defineSbusInterconnectEditor(): void {
  defineSbusConnectorPicker();
  defineSbusSignalMultiPicker();
  if (typeof customElements !== 'undefined' && !customElements.get('sbus-interconnect-editor')) {
    customElements.define('sbus-interconnect-editor', SbusInterconnectEditor);
  }
}

defineSbusInterconnectEditor();
