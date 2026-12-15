// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Console-agnostic `patch-manifest-v1` interchange schema (`.sm-patch.json`)
 * connecting `StageManifest` multi-act patch lists to `WebMixDesk` offline show state.
 */

/** Role of a named patch device placed on an event (`mixer`, `stagebox`, or `subsnake`). */
export type EventPatchDeviceRole = 'mixer' | 'stagebox' | 'subsnake';

/** Kind of act within an event (`festival_base` provides shared house rows inherited by acts). */
export type EventActKind = 'festival_base' | 'act';

/** Ownership of a patched mic, DI, or output destination. */
export type PatchGearOwner = 'ours' | 'artist' | 'venue';

/** Inheritance origin of a resolved input or output patch row. */
export type EffectivePatchOrigin =
  'act_only' | 'inherited_base' | 'overridden_base' | 'unused_base';

/** High-level event metadata carried inside a `patch-manifest-v1` payload. */
export interface PatchManifestEventMetadata {
  readonly id: string;
  readonly name: string;
  readonly venueName?: string;
  readonly startAt?: string;
  readonly endAt?: string;
  readonly notes?: string;
}

/** Named mixer, stagebox, or subsnake device referenced by patch channels. */
export interface EventPatchDevice {
  readonly id: string;
  readonly role: EventPatchDeviceRole;
  readonly label: string;
  readonly modelName?: string;
  readonly modelId?: string;
  readonly inputChannels?: number;
  readonly outputChannels?: number;
  readonly upstreamDeviceId?: string | null;
  readonly upstreamStartChannel?: number | null;
  readonly upstreamReturnStartChannel?: number | null;
  readonly sortOrder: number;
  readonly notes?: string;
}

/** Single resolved physical stagebox, subsnake, or console hop along a signal path. */
export interface PatchStageboxHop {
  readonly deviceId: string;
  readonly deviceLabel: string;
  readonly role: EventPatchDeviceRole;
  readonly channel: number;
  readonly portLabel?: string;
}

/** Console-agnostic resolved input channel row for an act. */
export interface EffectiveInputPatch {
  readonly id: string;
  readonly channelNumber: number;
  readonly sourceName: string;
  readonly phantom48v: boolean;
  readonly stereoGroupKey?: string;
  readonly signalType: string;
  readonly gearModelName?: string;
  readonly gearOwner?: PatchGearOwner;
  readonly mixerDeviceId?: string | null;
  readonly mixerChannel?: number | null;
  readonly stageboxHop?: PatchStageboxHop;
  readonly routingHops?: readonly PatchStageboxHop[];
  readonly origin?: EffectivePatchOrigin;
  readonly isActive?: boolean;
  readonly notes?: string;
}

/** Console-agnostic resolved output bus / mix send row for an act. */
export interface EffectiveOutputPatch {
  readonly id: string;
  readonly outputNumber: number;
  readonly busName: string;
  readonly destinationLabel: string;
  readonly signalType: string;
  readonly destinationModelName?: string;
  readonly destinationOwner?: PatchGearOwner;
  readonly mixerDeviceId?: string | null;
  readonly mixerOutputLabel?: string;
  readonly returnDeviceId?: string | null;
  readonly returnChannel?: number | null;
  readonly stageboxHop?: PatchStageboxHop;
  readonly routingHops?: readonly PatchStageboxHop[];
  readonly origin?: EffectivePatchOrigin;
  readonly isActive?: boolean;
  readonly notes?: string;
}

/** Resolved act (or shared `festival_base` house layer) carrying effective inputs and outputs. */
export interface EventAct {
  readonly id: string;
  readonly name: string;
  readonly actKind: EventActKind;
  readonly sortOrder: number;
  readonly setStartAt?: string | null;
  readonly setEndAt?: string | null;
  readonly notes?: string;
  readonly inputs: readonly EffectiveInputPatch[];
  readonly outputs: readonly EffectiveOutputPatch[];
}

/** Complete portable `.sm-patch.json` (`format: 'patch-manifest-v1'`) interchange payload. */
export interface PatchManifestV1 {
  readonly format: 'patch-manifest-v1';
  readonly exportedAtIso: string;
  readonly sourceApp?: string;
  readonly event: PatchManifestEventMetadata;
  readonly devices: readonly EventPatchDevice[];
  readonly acts: readonly EventAct[];
}
