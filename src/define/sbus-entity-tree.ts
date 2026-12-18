// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Side-effect custom element registration module for `<sbus-entity-tree>`. */

import { SbusEntityTree } from '../ui/tree/entity-tree.js';

/** Idempotently registers the `<sbus-entity-tree>` custom element in the global registry. */
export function defineSbusEntityTree(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sbus-entity-tree')) {
    customElements.define('sbus-entity-tree', SbusEntityTree);
  }
}

defineSbusEntityTree();
