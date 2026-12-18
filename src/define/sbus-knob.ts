// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Side-effect registration module for the `<sbus-knob>` custom element.
 */

import { SbusKnob } from '../audio-ui/sbus-knob.js';

/** Idempotently registers the `<sbus-knob>` custom element when running in a browser DOM. */
export function defineSbusKnob(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sbus-knob')) {
    customElements.define('sbus-knob', SbusKnob);
  }
}

defineSbusKnob();
