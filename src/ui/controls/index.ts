// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Public subpath barrel (`stagebus/ui/combobox`) exporting combobox base classes, controllers, and styles. */

export { SbusComboboxBase } from './sbus-combobox.js';
export { SbusMultiComboboxBase, type MultiComboboxGroup } from './sbus-multi-combobox.js';
export {
  ComboboxListboxController,
  handleComboboxNavKeydown,
  type ComboboxListboxControllerOptions,
  type ComboboxListboxHost,
  type ComboboxNavKeydownOptions,
} from './combobox-listbox-controller.js';
export { filterComboboxOptions, type ComboboxOption } from './combobox-filter.js';
export { sbusComboboxCss } from './sbus-combobox.css.js';
