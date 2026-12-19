// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Unified physical interconnect model (cables, snakes, CAT-tails, CAT-boxes, adapters),
 * hardware port declarations (`ModelPort`), derived capabilities (`InterconnectCapability`),
 * and extensible Signal Type / Connector Type registry contracts (`stagebus/interconnect`).
 */

/** Physical termination form of one end of an interconnect. */
export type CableEndForm = 'flying' | 'chassis';

/** Physical gender of a connector (every connector is explicitly male or female). */
export type ConnectorGender = 'male' | 'female';

/** Compatibility verdict when checking whether two connectors mate. */
export type ConnectorMateStatus = 'clean' | 'warn' | 'incompatible';

/** Measurement unit system for formatting interconnect lengths and model names. */
export type InterconnectUnitSystem = 'metric' | 'imperial';

/** One connector group present on a cable, snake, or box end. */
export interface CableEndConnector {
  readonly connectorType: string;
  readonly count: number;
}

/** One physical end (`endA` or `endB`) of an interconnect. */
export interface CableEnd {
  readonly form: CableEndForm;
  readonly connectors: readonly CableEndConnector[];
}

/** One intermediate outlet/tap placed along a multi-tap cable (e.g. a 50 ft stage stringer with taps every 10 ft). */
export interface CableMidTap {
  readonly offsetFt: number;
  readonly connectors: readonly CableEndConnector[];
}

/** Unified physical interconnect specification for cables, snakes, boxes, stringers, and adapters. */
export interface InterconnectSpec {
  readonly signalTypes: readonly string[];
  readonly lengthFt: number | null;
  readonly lengthM: number | null;
  readonly coiled?: boolean;
  readonly endA: CableEnd;
  readonly endB: CableEnd;
  /** Optional intermediate taps spaced along the cable between `endA` (`0 ft`) and `endB` (`lengthFt`). */
  readonly midTaps?: readonly CableMidTap[];
}

/** Extensible signal type definition used across port and interconnect pickers. */
export interface SignalTypeRecord {
  readonly id: string;
  readonly label: string;
  readonly groupName: string;
  readonly notes: string;
  readonly sortOrder: number;
  readonly isBuiltin: boolean;
}

/** Extensible connector type definition with mating and warning-mate relationships. */
export interface ConnectorTypeRecord {
  readonly id: string;
  readonly label: string;
  readonly family: string;
  readonly gender: ConnectorGender;
  readonly matesWith: readonly string[];
  readonly warnMatesWith: readonly string[];
  readonly sortOrder: number;
  readonly isBuiltin: boolean;
}

/** Physical signal/power port declared on a device model for cable, power, and patch verification. */
export interface ModelPort {
  /** Optional stable identifier for persistent per-port routing across label edits. */
  readonly id?: string;
  readonly direction: 'in' | 'out' | 'bidirectional';
  readonly connector: string;
  /** Primary signal type carried by this port (retained for single-signal compatibility). */
  readonly signal: string;
  /** Optional full list of signal types supported by a multi-mode/combo port. */
  readonly signals?: readonly string[];
  readonly count: number;
  readonly phantomPowerRequired?: boolean;
  /** Human port name (for `count === 1`) or bank prefix (for `count > 1`, e.g. `"Aux"` -> `"Aux 1–8"`). */
  readonly label?: string;
  /** Starting channel number when `count > 1` and `label` is set (defaults to `1`, e.g. `5` -> `"In 5–8"`). */
  readonly startNumber?: number;
}

/** Capability derived from an interconnect spec to satisfy readiness or routing requirements. */
export interface InterconnectCapability {
  /** Primary canonical requirement kind provided (e.g. `'xlr-cable'`, `'cat-box-send'`). */
  readonly kind: string;
  /** Optional additional requirement kinds this item can satisfy. */
  readonly satisfiesKinds?: readonly string[];
  /** Capacity provided per 1 unit of this model (e.g. `1` for an XLR cable, `6` for a power strip). */
  readonly capacity: number;
}
