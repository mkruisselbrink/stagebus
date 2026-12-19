// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-dependency physical interconnect, port, signal/connector registry,
 * mating/inventory matching, naming, and capability helpers (`stagebus/interconnect`).
 */

export type {
  CableEnd,
  CableEndConnector,
  CableEndForm,
  CableMidTap,
  ConnectorGender,
  ConnectorMateStatus,
  ConnectorTypeRecord,
  InterconnectCapability,
  InterconnectSpec,
  InterconnectUnitSystem,
  ModelPort,
  SignalTypeRecord,
} from './types.js';

export { DEFAULT_SIGNAL_TYPES } from './default-signal-types.js';
export { DEFAULT_CONNECTOR_TYPES } from './defaults.js';
export { expandPortNames, formatPortLabel, getPortSignals } from './ports.js';
export {
  SIGNAL_CONNECTOR_RULES,
  getCounterpartConnector,
  getDefaultCableEndsForSignals,
  type SignalConnectorRule,
} from './compatibility.js';
export {
  CONNECTOR_SIGNAL_DEFAULTS,
  getCompatibleSignalTypesForCableEnds,
  getCompatibleSignalTypesForConnector,
  getDefaultSignalsForCableEnds,
  getDefaultSignalsForPortConnector,
  type CompatibleSignalOptions,
  type ConnectorSignalDefaults,
} from './connector-signals.js';
export {
  cableMatchesEndpoints,
  checkConnectorMating,
  deriveInterconnectKindLabel,
  formatInterconnectSummary,
  matchCableRunsToInventory,
  type CableRunDemand,
  type CableRunMatchResult,
  type CableRunMatchStatus,
  type InventoryCableSupply,
} from './matcher.js';
export { suggestInterconnectModelName, type SuggestInterconnectNameOptions } from './naming.js';
export { deriveInterconnectCapabilities } from './capabilities.js';
