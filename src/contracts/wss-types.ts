// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Portable `WebSpeakerSim` v1 interchange types (`.wss-speaker.json`, `.wss-project.json`),
 * lightweight built-in speaker summary metadata, cached `AcousticProfileSummary` (`summaryVersion: 1`),
 * and 2D stage position projection types.
 */

/** Acoustic loudspeaker category for placement and defaults. */
export type WssSpeakerCategory = 'point-source' | 'subwoofer';

/** Provenance of a loudspeaker definition in the catalog. */
export type WssSpeakerOriginKind = 'builtin' | 'spec-builder' | 'gll' | 'clf' | 'frd' | 'json';

/** Symmetry class governing meridian angle folding in a `DirectivityBalloon`. */
export type WssBalloonSymmetry = 'axial' | 'quadrant' | 'none';

/** 3D Cartesian coordinate or vector in meters. */
export interface WssVec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Physical loudspeaker enclosure dimensions in meters. */
export interface WssCabinetDimensionsMeters {
  readonly width: number;
  readonly height: number;
  readonly depth: number;
}

/** Nominal -6 dB horizontal and vertical dispersion angles in degrees. */
export interface WssNominalDispersionDeg {
  readonly horizontal: number;
  readonly vertical: number;
  readonly asymmetricVertical?: {
    readonly upDeg: number;
    readonly downDeg: number;
  };
}

/** Usable -3 dB low and high passband frequency limits in hertz. */
export interface WssSpeakerPassbandHz {
  readonly low3dB: number;
  readonly high3dB: number;
}

/** Serialized 3D loudspeaker directivity balloon with contiguous `((fIdx * M + mIdx) * P + pIdx)` layout. */
export interface WssDirectivityBalloonJson {
  readonly frequenciesHz: readonly number[];
  readonly symmetry: WssBalloonSymmetry;
  readonly polarAnglesDeg: readonly number[];
  readonly meridianAnglesDeg: readonly number[];
  readonly onAxisMagDb: readonly number[];
  readonly onAxisPhaseRad: readonly number[];
  readonly attenuationDb: readonly number[];
  readonly offAxisPhaseRad?: readonly number[];
}

/** Portable `.wss-speaker.json` (`format: 'wss-speaker-v1'`) payload. */
export interface WssSpeakerJson {
  readonly format?: 'wss-speaker-v1';
  readonly id: string;
  readonly name: string;
  readonly manufacturer: string;
  readonly category: WssSpeakerCategory;
  readonly origin?: WssSpeakerOriginKind | (string & {});
  readonly description?: string;
  readonly dimensionsMeters: WssCabinetDimensionsMeters;
  readonly acousticCenterOffset: WssVec3;
  readonly nominalDispersionDeg: WssNominalDispersionDeg;
  readonly passbandHz: WssSpeakerPassbandHz;
  readonly sensitivity1W1mDbSpl: number;
  readonly maxContinuousSpl1mDb: number;
  readonly balloon: WssDirectivityBalloonJson;
}

/** Single polar plot curve (angles `-180..+180` deg and relative attenuation in dB). */
export interface PolarSliceCurve {
  readonly frequencyHz: number;
  readonly anglesDeg: readonly number[];
  readonly attenuationDb: readonly number[];
}

/** Compact pre-sampled acoustic summary cached in metadata (`summaryVersion: 1`). */
export interface AcousticProfileSummary {
  readonly summaryVersion: 1;
  readonly speakerId: string;
  readonly name: string;
  readonly manufacturer: string;
  readonly category: WssSpeakerCategory;
  readonly symmetry: WssBalloonSymmetry;
  readonly dimensionsMeters: WssCabinetDimensionsMeters;
  readonly nominalDispersionDeg: { readonly horizontal: number; readonly vertical: number };
  readonly passbandHz: WssSpeakerPassbandHz;
  readonly sensitivity1W1mDbSpl: number;
  readonly maxContinuousSpl1mDb: number;
  readonly onAxis: {
    readonly frequenciesHz: readonly number[];
    readonly magDb: readonly number[];
  };
  readonly horizontalPolar: readonly PolarSliceCurve[];
  readonly verticalPolar: readonly PolarSliceCurve[];
}

/**
 * Lightweight built-in `WebSpeakerSim` parametric speaker catalog entry
 * carrying metadata and acoustic summary parameters (without balloon data).
 */
export interface WssBuiltinSpeakerInfo {
  readonly id: string;
  readonly name: string;
  readonly manufacturer: string;
  readonly category: WssSpeakerCategory;
  readonly description: string;
  readonly dimensionsMeters: WssCabinetDimensionsMeters;
  readonly nominalDispersionDeg?: { readonly horizontal: number; readonly vertical: number };
  readonly passbandHz: WssSpeakerPassbandHz;
  readonly sensitivity1W1mDbSpl: number;
  readonly maxContinuousSpl1mDb: number;
  readonly hornControlHz?: number;
}

/** Placed full-range loudspeaker inside a `.wss-project.json` scene. */
export interface WssPointSource {
  readonly id: string;
  readonly name: string;
  readonly speakerId: string;
  readonly dspGroupId: string;
  readonly position: WssVec3;
  readonly orientation: {
    readonly azimuthDeg: number;
    readonly tiltDeg: number;
    readonly rollDeg: number;
  };
  readonly mirrorLeftRight: boolean;
  readonly trimGainDb: number;
  readonly trimDelayMs: number;
  readonly invertPolarity: boolean;
  readonly muted: boolean;
}

/** Supported subwoofer array geometry and electronic steering topologies. */
export type WssSubArrayMode = 'broadside' | 'cardioid-csa' | 'end-fire' | 'delay-arc';

/** Parameterized subwoofer array inside a `.wss-project.json` scene. */
export interface WssSubArray {
  readonly id: string;
  readonly name: string;
  readonly speakerId: string;
  readonly dspGroupId: string;
  readonly mode: WssSubArrayMode;
  readonly boxCount: number;
  readonly origin: WssVec3;
  readonly azimuthDeg: number;
  readonly spacingM: number;
  readonly cardioidDepthOffsetM: number;
  readonly tuningFrequencyHz: number;
  readonly arcAngleDeg: number;
  readonly muted: boolean;
}

/** Atmospheric conditions for air absorption and speed of sound modeling. */
export interface WssAtmosphere {
  readonly temperatureCelsius: number;
  readonly relativeHumidityPercent: number;
  readonly pressureKpa: number;
}

/** Planar acoustic reflector plane (`dot(normal, p) = offset`). */
export interface WssPlanarReflector {
  readonly id: string;
  readonly normal: WssVec3;
  readonly offset: number;
  readonly reflectionFactor: number;
  readonly enabled: boolean;
}

/** Frequency or weighted broadband stimulus selection used to evaluate SPL maps. */
export type WssBandSelection =
  | { readonly kind: 'single'; readonly frequencyHz: number }
  | {
      readonly kind: 'band-average';
      readonly label: string;
      readonly minHz: number;
      readonly maxHz: number;
      readonly weighting: 'Z' | 'A' | 'C';
      readonly spectrumShape: 'pink' | 'music';
    };

/** Horizontal X/Y extent of the Plan view grid in world meters. */
export interface WssPlanBounds {
  readonly xMin: number;
  readonly xMax: number;
  readonly yMin: number;
  readonly yMax: number;
}

/** Vertical X/Z extent and lateral Y slice coordinate of the Side Section view in meters. */
export interface WssSectionBounds {
  readonly xMin: number;
  readonly xMax: number;
  readonly zMin: number;
  readonly zMax: number;
  readonly sliceYM: number;
}

/** Planar audience or stage coverage evaluation surface in world meters. */
export interface WssAudienceSurface {
  readonly id: string;
  readonly name: string;
  readonly role: 'audience' | 'stage';
  readonly enabled: boolean;
  readonly xStart: number;
  readonly xEnd: number;
  readonly yCenter: number;
  readonly widthStart: number;
  readonly widthEnd: number;
  readonly zStart: number;
  readonly zEnd: number;
  readonly earHeightM: number;
}

/** High-pass or low-pass crossover filter configuration inside a DSP group. */
export interface WssDspFilterConfig {
  readonly topology: string;
  readonly frequencyHz: number;
}

/** Named DSP processing group inside a `.wss-project.json` scene. */
export interface WssDspGroup {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly dsp: {
    readonly gainDb: number;
    readonly delayMs: number;
    readonly invertPolarity: boolean;
    readonly muted: boolean;
    readonly highPass: WssDspFilterConfig;
    readonly lowPass: WssDspFilterConfig;
    readonly eqBands: readonly unknown[];
  };
}

/** Virtual measurement microphone placement inside a `.wss-project.json` scene. */
export interface WssVirtualMic {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly position: WssVec3;
  readonly enabled: boolean;
}

/** Complete `WebSpeakerSim` v1 `ProjectScene` JSON structure. */
export interface WssProjectScene {
  readonly id: string;
  readonly name: string;
  readonly driveOffsetDb: number;
  readonly atmosphere: WssAtmosphere;
  readonly reflectors: readonly WssPlanarReflector[];
  readonly bandSelection: WssBandSelection;
  readonly planBounds: WssPlanBounds;
  readonly sectionBounds: WssSectionBounds;
  readonly defaultListenerHeightM: number;
  readonly surfaces: readonly WssAudienceSurface[];
  readonly dspGroups: readonly WssDspGroup[];
  readonly pointSources: readonly WssPointSource[];
  readonly subArrays: readonly WssSubArray[];
  readonly virtualMics: readonly WssVirtualMic[];
}

/** SPL heatmap colormap display configuration bundled with a `.wss-project.json` file. */
export interface WssColormapConfig {
  readonly palette: 'turbo' | 'inferno' | 'viridis';
  readonly rangeMode: 'auto-6' | 'auto-12' | 'auto-21' | 'auto-36' | 'manual';
  readonly stepped: boolean;
  readonly minSplDb: number;
  readonly maxSplDb: number;
  readonly isolineStepDb: 0 | 1 | 2 | 3 | 6;
  readonly showOutsideSurfaces: boolean;
}

/** Complete portable `.wss-project.json` (`format: 'wss-project-v1'`) bundle. */
export interface WssProjectBundle {
  readonly format: 'wss-project-v1';
  readonly exportedAtIso: string;
  readonly scene: WssProjectScene;
  readonly colormap: WssColormapConfig;
  readonly customSpeakers: readonly WssSpeakerJson[];
}

/** Extracted 2D stage position for one speaker or sub cabinet from a `.wss-project.json` bundle. */
export interface WssStageSpeakerPosition {
  readonly wssId: string;
  readonly name: string;
  readonly speakerId: string;
  readonly xFt: number;
  readonly yFt: number;
  readonly elevationFt: number;
  readonly rotationDeg: number;
  readonly isSub: boolean;
}
