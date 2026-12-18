// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Side-effect registration module for the `<sbus-chart-panel>` custom element.
 */

import { SbusChartPanel } from '../charts/sbus-chart-panel.js';

/** Idempotently registers the `<sbus-chart-panel>` custom element when running in a browser DOM. */
export function defineSbusChartPanel(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sbus-chart-panel')) {
    customElements.define('sbus-chart-panel', SbusChartPanel);
  }
}

defineSbusChartPanel();
