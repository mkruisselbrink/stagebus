// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Console-agnostic `patch-manifest-v1` interchange schema and runtime validator
 * (`stagebus/contracts/patch-manifest`).
 */

export type { ValidationIssue, ValidationResult } from '../validation-types.js';

export type {
  EffectiveInputPatch,
  EffectiveOutputPatch,
  EffectivePatchOrigin,
  EventAct,
  EventActKind,
  EventPatchDevice,
  EventPatchDeviceRole,
  PatchGearOwner,
  PatchManifestEventMetadata,
  PatchManifestV1,
  PatchStageboxHop,
} from './types.js';

export { isPatchManifestV1, validatePatchManifestV1 } from './validate.js';
