// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Versioned cross-app interchange contracts (`wss-speaker-v1`, `wss-project-v1`,
 * `patch-manifest-v1`), lightweight built-in speaker catalog, acoustic summary parser,
 * zero-dependency runtime validators, and cross-origin URL handoff helpers (`stagebus/contracts`).
 */

export type { ValidationIssue, ValidationResult } from './validation-types.js';

export type {
  AcousticProfileSummary,
  PolarSliceCurve,
  WssAtmosphere,
  WssAudienceSurface,
  WssBalloonSymmetry,
  WssBandSelection,
  WssBuiltinSpeakerInfo,
  WssCabinetDimensionsMeters,
  WssColormapConfig,
  WssDirectivityBalloonJson,
  WssDspFilterConfig,
  WssDspGroup,
  WssNominalDispersionDeg,
  WssPlanBounds,
  WssPlanarReflector,
  WssPointSource,
  WssProjectBundle,
  WssProjectScene,
  WssSectionBounds,
  WssSpeakerCategory,
  WssSpeakerJson,
  WssSpeakerOriginKind,
  WssSpeakerPassbandHz,
  WssStageSpeakerPosition,
  WssSubArray,
  WssSubArrayMode,
  WssVec3,
  WssVirtualMic,
} from './wss/types.js';

export { WSS_BUILTIN_SPEAKERS, getWssBuiltinSpeakerById } from './wss/builtins.js';
export { buildAcousticProfileSummary, parseWssSpeakerJson } from './wss/speaker-parser.js';
export { createGoldenWssProjectTemplate, extractWssSpeakerPositions } from './wss/positions.js';
export { isWssSpeakerV1, validateWssSpeakerV1 } from './wss/validate-speaker.js';
export { isWssProjectV1, validateWssProjectV1 } from './wss/validate-project.js';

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
} from './patch-manifest/types.js';

export { isPatchManifestV1, validatePatchManifestV1 } from './patch-manifest/validate.js';

export {
  buildImportDeepLink,
  decodeFragmentPayload,
  encodeFragmentPayload,
  isOriginAllowed,
  parseImportDeepLink,
  type BuildImportDeepLinkOptions,
  type ContractFormatId,
  type ParseImportDeepLinkOptions,
  type ParsedImportDeepLink,
} from './handoff/deep-link.js';
