// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * `WebSpeakerSim` v1 interchange contracts (`stagebus/contracts/wss`):
 * types, built-in speaker catalog, speaker JSON parser, 2D stage position projection,
 * and zero-dependency runtime validators.
 */

export type { ValidationIssue, ValidationResult } from '../validation-types.js';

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
} from './types.js';

export { WSS_BUILTIN_SPEAKERS, getWssBuiltinSpeakerById } from './builtins.js';
export { buildAcousticProfileSummary, parseWssSpeakerJson } from './speaker-parser.js';
export { createGoldenWssProjectTemplate, extractWssSpeakerPositions } from './positions.js';
export { isWssSpeakerV1, validateWssSpeakerV1 } from './validate-speaker.js';
export { isWssProjectV1, validateWssProjectV1 } from './validate-project.js';
