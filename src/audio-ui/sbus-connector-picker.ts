// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Searchable single-select Connector Type combobox (`<sbus-connector-picker>`)
 * extending `SbusComboboxBase` and backed by `stagebus/interconnect` connector records.
 */

import { property } from 'lit/decorators.js';
import { DEFAULT_CONNECTOR_TYPES } from '../interconnect/defaults.js';
import type { ConnectorTypeRecord } from '../interconnect/types.js';
import type { ComboboxOption } from '../ui/controls/combobox-filter.js';
import { SbusComboboxBase } from '../ui/controls/sbus-combobox.js';

/**
 * Searchable single-select Connector Type combobox (`<sbus-connector-picker>`).
 *
 * @fires sbus-change - Dispatched when a connector is selected or cleared (`{ value: string | null }`).
 * @fires sbus-create - Dispatched when `creatable` is enabled and a new connector query is submitted (`{ name: string }`).
 */
export class SbusConnectorPicker extends SbusComboboxBase {
  @property({ attribute: false })
  public connectorTypes: readonly ConnectorTypeRecord[] = DEFAULT_CONNECTOR_TYPES;

  protected override getOptions(): readonly ComboboxOption[] {
    return this.connectorTypes.map((c) => ({
      id: c.id,
      label: c.label,
      sublabel: c.family,
    }));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sbus-connector-picker': SbusConnectorPicker;
  }
}
