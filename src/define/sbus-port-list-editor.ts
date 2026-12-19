// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Side-effect registration module for `<sbus-port-list-editor>` and its
 * child pickers (`<sbus-connector-picker>` and `<sbus-signal-multi-picker>`).
 */

import { SbusPortListEditor } from '../audio-ui/sbus-port-list-editor.js';
import { defineSbusConnectorPicker } from './sbus-connector-picker.js';
import { defineSbusSignalMultiPicker } from './sbus-signal-multi-picker.js';

/**
 * Idempotently registers `<sbus-connector-picker>`, `<sbus-signal-multi-picker>`,
 * and `<sbus-port-list-editor>` in the global custom element registry.
 */
export function defineSbusPortListEditor(): void {
  defineSbusConnectorPicker();
  defineSbusSignalMultiPicker();
  if (typeof customElements !== 'undefined' && !customElements.get('sbus-port-list-editor')) {
    customElements.define('sbus-port-list-editor', SbusPortListEditor);
  }
}

defineSbusPortListEditor();
