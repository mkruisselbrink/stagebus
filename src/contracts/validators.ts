// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-dependency runtime validators and TypeScript type guards for
 * `wss-speaker-v1`, `wss-project-v1`, and `patch-manifest-v1`.
 */

import type { PatchManifestV1 } from './patch-manifest.js';
import type { WssProjectBundle, WssSpeakerJson } from './wss-types.js';

/** Single structured validation diagnostic identifying the failing field path. */
export interface ValidationIssue {
  readonly path: string;
  readonly message: string;
}

/** Discriminated validation outcome returned by contract validators. */
export type ValidationResult<T> =
  | { readonly valid: true; readonly value: T; readonly issues: readonly [] }
  | { readonly valid: false; readonly issues: readonly ValidationIssue[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFiniteNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((item) => isFiniteNumber(item));
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

function isValidIsoTimestamp(value: unknown): value is string {
  if (!isNonEmptyString(value)) return false;
  return !Number.isNaN(Date.parse(value));
}

function checkVec3(value: unknown, path: string, issues: ValidationIssue[]): void {
  if (!isRecord(value)) {
    issues.push({ path, message: 'Expected an { x, y, z } object.' });
    return;
  }
  if (!isFiniteNumber(value.x))
    issues.push({ path: `${path}.x`, message: 'Expected finite number.' });
  if (!isFiniteNumber(value.y))
    issues.push({ path: `${path}.y`, message: 'Expected finite number.' });
  if (!isFiniteNumber(value.z))
    issues.push({ path: `${path}.z`, message: 'Expected finite number.' });
}

function checkWssSpeaker(input: unknown, prefix: string, issues: ValidationIssue[]): void {
  const p = (field: string): string => (prefix ? `${prefix}.${field}` : field);
  if (!isRecord(input)) {
    issues.push({ path: prefix || '$', message: 'Expected a JSON object.' });
    return;
  }
  if (input.format !== undefined && input.format !== 'wss-speaker-v1') {
    issues.push({ path: p('format'), message: 'Expected "wss-speaker-v1" when present.' });
  }
  if (!isNonEmptyString(input.id)) {
    issues.push({ path: p('id'), message: 'Expected a non-empty string.' });
  }
  if (!isNonEmptyString(input.name)) {
    issues.push({ path: p('name'), message: 'Expected a non-empty string.' });
  }
  if (!isNonEmptyString(input.manufacturer)) {
    issues.push({ path: p('manufacturer'), message: 'Expected a non-empty string.' });
  }
  if (input.category !== 'point-source' && input.category !== 'subwoofer') {
    issues.push({ path: p('category'), message: 'Expected "point-source" or "subwoofer".' });
  }

  if (!isRecord(input.dimensionsMeters)) {
    issues.push({ path: p('dimensionsMeters'), message: 'Expected an object.' });
  } else {
    const dim = input.dimensionsMeters;
    if (!isFiniteNumber(dim.width) || dim.width <= 0) {
      issues.push({
        path: p('dimensionsMeters.width'),
        message: 'Expected a positive finite number.',
      });
    }
    if (!isFiniteNumber(dim.height) || dim.height <= 0) {
      issues.push({
        path: p('dimensionsMeters.height'),
        message: 'Expected a positive finite number.',
      });
    }
    if (!isFiniteNumber(dim.depth) || dim.depth <= 0) {
      issues.push({
        path: p('dimensionsMeters.depth'),
        message: 'Expected a positive finite number.',
      });
    }
  }

  checkVec3(input.acousticCenterOffset, p('acousticCenterOffset'), issues);

  if (!isRecord(input.nominalDispersionDeg)) {
    issues.push({ path: p('nominalDispersionDeg'), message: 'Expected an object.' });
  } else {
    const disp = input.nominalDispersionDeg;
    if (!isFiniteNumber(disp.horizontal) || disp.horizontal < 0) {
      issues.push({
        path: p('nominalDispersionDeg.horizontal'),
        message: 'Expected a non-negative finite number.',
      });
    }
    if (!isFiniteNumber(disp.vertical) || disp.vertical < 0) {
      issues.push({
        path: p('nominalDispersionDeg.vertical'),
        message: 'Expected a non-negative finite number.',
      });
    }
    if (disp.asymmetricVertical !== undefined) {
      if (!isRecord(disp.asymmetricVertical)) {
        issues.push({
          path: p('nominalDispersionDeg.asymmetricVertical'),
          message: 'Expected an object when present.',
        });
      } else {
        if (!isFiniteNumber(disp.asymmetricVertical.upDeg)) {
          issues.push({
            path: p('nominalDispersionDeg.asymmetricVertical.upDeg'),
            message: 'Expected a finite number.',
          });
        }
        if (!isFiniteNumber(disp.asymmetricVertical.downDeg)) {
          issues.push({
            path: p('nominalDispersionDeg.asymmetricVertical.downDeg'),
            message: 'Expected a finite number.',
          });
        }
      }
    }
  }

  if (!isRecord(input.passbandHz)) {
    issues.push({ path: p('passbandHz'), message: 'Expected an object.' });
  } else {
    const pb = input.passbandHz;
    if (!isFiniteNumber(pb.low3dB) || pb.low3dB <= 0) {
      issues.push({ path: p('passbandHz.low3dB'), message: 'Expected a positive finite number.' });
    }
    if (!isFiniteNumber(pb.high3dB) || pb.high3dB <= 0) {
      issues.push({ path: p('passbandHz.high3dB'), message: 'Expected a positive finite number.' });
    }
    if (isFiniteNumber(pb.low3dB) && isFiniteNumber(pb.high3dB) && pb.low3dB > pb.high3dB) {
      issues.push({ path: p('passbandHz'), message: 'low3dB must be <= high3dB.' });
    }
  }

  if (!isFiniteNumber(input.sensitivity1W1mDbSpl)) {
    issues.push({ path: p('sensitivity1W1mDbSpl'), message: 'Expected a finite number.' });
  }
  if (!isFiniteNumber(input.maxContinuousSpl1mDb)) {
    issues.push({ path: p('maxContinuousSpl1mDb'), message: 'Expected a finite number.' });
  }

  if (!isRecord(input.balloon)) {
    issues.push({ path: p('balloon'), message: 'Expected a directivity balloon object.' });
    return;
  }

  const b = input.balloon;
  if (b.symmetry !== 'axial' && b.symmetry !== 'quadrant' && b.symmetry !== 'none') {
    issues.push({
      path: p('balloon.symmetry'),
      message: 'Expected "axial", "quadrant", or "none".',
    });
  }
  const hasFreqs = isFiniteNumberArray(b.frequenciesHz) && b.frequenciesHz.length > 0;
  const hasPolar = isFiniteNumberArray(b.polarAnglesDeg) && b.polarAnglesDeg.length > 0;
  const hasMeridian = isFiniteNumberArray(b.meridianAnglesDeg) && b.meridianAnglesDeg.length > 0;
  const hasOnAxisMag = isFiniteNumberArray(b.onAxisMagDb);
  const hasOnAxisPhase = isFiniteNumberArray(b.onAxisPhaseRad);
  const hasAtten = isFiniteNumberArray(b.attenuationDb);

  if (!hasFreqs) {
    issues.push({
      path: p('balloon.frequenciesHz'),
      message: 'Expected a non-empty number array.',
    });
  }
  if (!hasPolar) {
    issues.push({
      path: p('balloon.polarAnglesDeg'),
      message: 'Expected a non-empty number array.',
    });
  }
  if (!hasMeridian) {
    issues.push({
      path: p('balloon.meridianAnglesDeg'),
      message: 'Expected a non-empty number array.',
    });
  }
  if (!hasOnAxisMag) {
    issues.push({ path: p('balloon.onAxisMagDb'), message: 'Expected a number array.' });
  }
  if (!hasOnAxisPhase) {
    issues.push({ path: p('balloon.onAxisPhaseRad'), message: 'Expected a number array.' });
  }
  if (!hasAtten) {
    issues.push({ path: p('balloon.attenuationDb'), message: 'Expected a number array.' });
  }

  if (hasFreqs && hasPolar && hasMeridian) {
    const F = (b.frequenciesHz as number[]).length;
    const M = (b.meridianAnglesDeg as number[]).length;
    const P = (b.polarAnglesDeg as number[]).length;
    if (hasOnAxisMag && (b.onAxisMagDb as number[]).length !== F) {
      issues.push({
        path: p('balloon.onAxisMagDb'),
        message: `Expected length ${F} matching frequenciesHz.`,
      });
    }
    if (hasOnAxisPhase && (b.onAxisPhaseRad as number[]).length !== F) {
      issues.push({
        path: p('balloon.onAxisPhaseRad'),
        message: `Expected length ${F} matching frequenciesHz.`,
      });
    }
    if (hasAtten && (b.attenuationDb as number[]).length !== F * M * P) {
      issues.push({
        path: p('balloon.attenuationDb'),
        message: `Expected length ${F * M * P} (F * M * P).`,
      });
    }
    if (b.offAxisPhaseRad !== undefined) {
      if (!isFiniteNumberArray(b.offAxisPhaseRad) || b.offAxisPhaseRad.length !== F * M * P) {
        issues.push({
          path: p('balloon.offAxisPhaseRad'),
          message: `Expected a number array of length ${F * M * P} when present.`,
        });
      }
    }
  }
}

/** Validates an unknown payload against the `wss-speaker-v1` contract. */
export function validateWssSpeakerV1(input: unknown): ValidationResult<WssSpeakerJson> {
  const issues: ValidationIssue[] = [];
  checkWssSpeaker(input, '', issues);
  if (issues.length > 0) {
    return { valid: false, issues };
  }
  return { valid: true, value: input as WssSpeakerJson, issues: [] };
}

/** Type guard returning `true` when `input` conforms to `wss-speaker-v1`. */
export function isWssSpeakerV1(input: unknown): input is WssSpeakerJson {
  return validateWssSpeakerV1(input).valid;
}

const VALID_SUB_ARRAY_MODES = new Set(['broadside', 'cardioid-csa', 'end-fire', 'delay-arc']);
const VALID_PALETTES = new Set(['turbo', 'inferno', 'viridis']);
const VALID_RANGE_MODES = new Set(['auto-6', 'auto-12', 'auto-21', 'auto-36', 'manual']);
const VALID_ISOLINE_STEPS = new Set([0, 1, 2, 3, 6]);
const VALID_WEIGHTINGS = new Set(['Z', 'A', 'C']);

/** Validates an unknown payload against the `wss-project-v1` contract. */
export function validateWssProjectV1(input: unknown): ValidationResult<WssProjectBundle> {
  const issues: ValidationIssue[] = [];
  if (!isRecord(input)) {
    return { valid: false, issues: [{ path: '$', message: 'Expected a JSON object.' }] };
  }

  if (input.format !== 'wss-project-v1') {
    issues.push({ path: 'format', message: 'Expected "wss-project-v1".' });
  }
  if (!isValidIsoTimestamp(input.exportedAtIso)) {
    issues.push({ path: 'exportedAtIso', message: 'Expected a valid ISO-8601 timestamp string.' });
  }

  if (!isRecord(input.scene)) {
    issues.push({ path: 'scene', message: 'Expected a scene object.' });
  } else {
    const s = input.scene;
    if (!isNonEmptyString(s.id))
      issues.push({ path: 'scene.id', message: 'Expected non-empty string.' });
    if (!isNonEmptyString(s.name)) {
      issues.push({ path: 'scene.name', message: 'Expected non-empty string.' });
    }
    if (!isFiniteNumber(s.driveOffsetDb)) {
      issues.push({ path: 'scene.driveOffsetDb', message: 'Expected finite number.' });
    }
    if (!isFiniteNumber(s.defaultListenerHeightM)) {
      issues.push({ path: 'scene.defaultListenerHeightM', message: 'Expected finite number.' });
    }

    if (!isRecord(s.atmosphere)) {
      issues.push({ path: 'scene.atmosphere', message: 'Expected atmosphere object.' });
    } else {
      if (!isFiniteNumber(s.atmosphere.temperatureCelsius)) {
        issues.push({
          path: 'scene.atmosphere.temperatureCelsius',
          message: 'Expected finite number.',
        });
      }
      if (!isFiniteNumber(s.atmosphere.relativeHumidityPercent)) {
        issues.push({
          path: 'scene.atmosphere.relativeHumidityPercent',
          message: 'Expected finite number.',
        });
      }
      if (!isFiniteNumber(s.atmosphere.pressureKpa)) {
        issues.push({ path: 'scene.atmosphere.pressureKpa', message: 'Expected finite number.' });
      }
    }

    if (!Array.isArray(s.reflectors)) {
      issues.push({ path: 'scene.reflectors', message: 'Expected an array.' });
    } else {
      s.reflectors.forEach((r, idx) => {
        const rp = `scene.reflectors[${idx}]`;
        if (!isRecord(r)) {
          issues.push({ path: rp, message: 'Expected an object.' });
          return;
        }
        if (!isNonEmptyString(r.id))
          issues.push({ path: `${rp}.id`, message: 'Expected non-empty string.' });
        checkVec3(r.normal, `${rp}.normal`, issues);
        if (!isFiniteNumber(r.offset))
          issues.push({ path: `${rp}.offset`, message: 'Expected finite number.' });
        if (!isFiniteNumber(r.reflectionFactor)) {
          issues.push({ path: `${rp}.reflectionFactor`, message: 'Expected finite number.' });
        }
        if (typeof r.enabled !== 'boolean') {
          issues.push({ path: `${rp}.enabled`, message: 'Expected boolean.' });
        }
      });
    }

    if (!isRecord(s.bandSelection)) {
      issues.push({ path: 'scene.bandSelection', message: 'Expected bandSelection object.' });
    } else if (s.bandSelection.kind === 'single') {
      if (!isFiniteNumber(s.bandSelection.frequencyHz) || s.bandSelection.frequencyHz <= 0) {
        issues.push({
          path: 'scene.bandSelection.frequencyHz',
          message: 'Expected positive finite number.',
        });
      }
    } else if (s.bandSelection.kind === 'band-average') {
      if (!isNonEmptyString(s.bandSelection.label)) {
        issues.push({ path: 'scene.bandSelection.label', message: 'Expected non-empty string.' });
      }
      if (!isFiniteNumber(s.bandSelection.minHz) || s.bandSelection.minHz <= 0) {
        issues.push({
          path: 'scene.bandSelection.minHz',
          message: 'Expected positive finite number.',
        });
      }
      if (!isFiniteNumber(s.bandSelection.maxHz) || s.bandSelection.maxHz <= 0) {
        issues.push({
          path: 'scene.bandSelection.maxHz',
          message: 'Expected positive finite number.',
        });
      }
      if (
        typeof s.bandSelection.weighting !== 'string' ||
        !VALID_WEIGHTINGS.has(s.bandSelection.weighting)
      ) {
        issues.push({
          path: 'scene.bandSelection.weighting',
          message: 'Expected "Z", "A", or "C".',
        });
      }
      if (s.bandSelection.spectrumShape !== 'pink' && s.bandSelection.spectrumShape !== 'music') {
        issues.push({
          path: 'scene.bandSelection.spectrumShape',
          message: 'Expected "pink" or "music".',
        });
      }
    } else {
      issues.push({
        path: 'scene.bandSelection.kind',
        message: 'Expected "single" or "band-average".',
      });
    }

    if (!isRecord(s.planBounds)) {
      issues.push({ path: 'scene.planBounds', message: 'Expected planBounds object.' });
    } else {
      for (const k of ['xMin', 'xMax', 'yMin', 'yMax'] as const) {
        if (!isFiniteNumber(s.planBounds[k])) {
          issues.push({ path: `scene.planBounds.${k}`, message: 'Expected finite number.' });
        }
      }
    }

    if (!isRecord(s.sectionBounds)) {
      issues.push({ path: 'scene.sectionBounds', message: 'Expected sectionBounds object.' });
    } else {
      for (const k of ['xMin', 'xMax', 'zMin', 'zMax', 'sliceYM'] as const) {
        if (!isFiniteNumber(s.sectionBounds[k])) {
          issues.push({ path: `scene.sectionBounds.${k}`, message: 'Expected finite number.' });
        }
      }
    }

    if (!Array.isArray(s.surfaces)) {
      issues.push({ path: 'scene.surfaces', message: 'Expected an array.' });
    } else {
      s.surfaces.forEach((sf, idx) => {
        const sp = `scene.surfaces[${idx}]`;
        if (!isRecord(sf)) {
          issues.push({ path: sp, message: 'Expected an object.' });
          return;
        }
        if (!isNonEmptyString(sf.id))
          issues.push({ path: `${sp}.id`, message: 'Expected non-empty string.' });
        if (!isNonEmptyString(sf.name)) {
          issues.push({ path: `${sp}.name`, message: 'Expected non-empty string.' });
        }
        if (sf.role !== 'audience' && sf.role !== 'stage') {
          issues.push({ path: `${sp}.role`, message: 'Expected "audience" or "stage".' });
        }
        if (typeof sf.enabled !== 'boolean') {
          issues.push({ path: `${sp}.enabled`, message: 'Expected boolean.' });
        }
        for (const k of [
          'xStart',
          'xEnd',
          'yCenter',
          'widthStart',
          'widthEnd',
          'zStart',
          'zEnd',
          'earHeightM',
        ] as const) {
          if (!isFiniteNumber(sf[k])) {
            issues.push({ path: `${sp}.${k}`, message: 'Expected finite number.' });
          }
        }
      });
    }

    if (!Array.isArray(s.dspGroups)) {
      issues.push({ path: 'scene.dspGroups', message: 'Expected an array.' });
    } else {
      s.dspGroups.forEach((grp, idx) => {
        const gp = `scene.dspGroups[${idx}]`;
        if (!isRecord(grp)) {
          issues.push({ path: gp, message: 'Expected an object.' });
          return;
        }
        if (!isNonEmptyString(grp.id))
          issues.push({ path: `${gp}.id`, message: 'Expected non-empty string.' });
        if (!isNonEmptyString(grp.name)) {
          issues.push({ path: `${gp}.name`, message: 'Expected non-empty string.' });
        }
        if (!isNonEmptyString(grp.color)) {
          issues.push({ path: `${gp}.color`, message: 'Expected non-empty string.' });
        }
        if (!isRecord(grp.dsp)) {
          issues.push({ path: `${gp}.dsp`, message: 'Expected dsp object.' });
        } else {
          if (!isFiniteNumber(grp.dsp.gainDb)) {
            issues.push({ path: `${gp}.dsp.gainDb`, message: 'Expected finite number.' });
          }
          if (!isFiniteNumber(grp.dsp.delayMs)) {
            issues.push({ path: `${gp}.dsp.delayMs`, message: 'Expected finite number.' });
          }
          if (typeof grp.dsp.invertPolarity !== 'boolean') {
            issues.push({ path: `${gp}.dsp.invertPolarity`, message: 'Expected boolean.' });
          }
          if (typeof grp.dsp.muted !== 'boolean') {
            issues.push({ path: `${gp}.dsp.muted`, message: 'Expected boolean.' });
          }
          if (!Array.isArray(grp.dsp.eqBands)) {
            issues.push({ path: `${gp}.dsp.eqBands`, message: 'Expected an array.' });
          }
        }
      });
    }

    if (!Array.isArray(s.pointSources)) {
      issues.push({ path: 'scene.pointSources', message: 'Expected an array.' });
    } else {
      s.pointSources.forEach((ps, idx) => {
        const pp = `scene.pointSources[${idx}]`;
        if (!isRecord(ps)) {
          issues.push({ path: pp, message: 'Expected an object.' });
          return;
        }
        if (!isNonEmptyString(ps.id))
          issues.push({ path: `${pp}.id`, message: 'Expected non-empty string.' });
        if (!isNonEmptyString(ps.name)) {
          issues.push({ path: `${pp}.name`, message: 'Expected non-empty string.' });
        }
        if (!isNonEmptyString(ps.speakerId)) {
          issues.push({ path: `${pp}.speakerId`, message: 'Expected non-empty string.' });
        }
        if (!isNonEmptyString(ps.dspGroupId)) {
          issues.push({ path: `${pp}.dspGroupId`, message: 'Expected non-empty string.' });
        }
        checkVec3(ps.position, `${pp}.position`, issues);
        if (!isRecord(ps.orientation)) {
          issues.push({ path: `${pp}.orientation`, message: 'Expected orientation object.' });
        } else {
          for (const k of ['azimuthDeg', 'tiltDeg', 'rollDeg'] as const) {
            if (!isFiniteNumber(ps.orientation[k])) {
              issues.push({ path: `${pp}.orientation.${k}`, message: 'Expected finite number.' });
            }
          }
        }
        for (const k of ['mirrorLeftRight', 'invertPolarity', 'muted'] as const) {
          if (typeof ps[k] !== 'boolean') {
            issues.push({ path: `${pp}.${k}`, message: 'Expected boolean.' });
          }
        }
        if (!isFiniteNumber(ps.trimGainDb)) {
          issues.push({ path: `${pp}.trimGainDb`, message: 'Expected finite number.' });
        }
        if (!isFiniteNumber(ps.trimDelayMs)) {
          issues.push({ path: `${pp}.trimDelayMs`, message: 'Expected finite number.' });
        }
      });
    }

    if (!Array.isArray(s.subArrays)) {
      issues.push({ path: 'scene.subArrays', message: 'Expected an array.' });
    } else {
      s.subArrays.forEach((sub, idx) => {
        const sp = `scene.subArrays[${idx}]`;
        if (!isRecord(sub)) {
          issues.push({ path: sp, message: 'Expected an object.' });
          return;
        }
        if (!isNonEmptyString(sub.id))
          issues.push({ path: `${sp}.id`, message: 'Expected non-empty string.' });
        if (!isNonEmptyString(sub.name)) {
          issues.push({ path: `${sp}.name`, message: 'Expected non-empty string.' });
        }
        if (!isNonEmptyString(sub.speakerId)) {
          issues.push({ path: `${sp}.speakerId`, message: 'Expected non-empty string.' });
        }
        if (!isNonEmptyString(sub.dspGroupId)) {
          issues.push({ path: `${sp}.dspGroupId`, message: 'Expected non-empty string.' });
        }
        if (typeof sub.mode !== 'string' || !VALID_SUB_ARRAY_MODES.has(sub.mode)) {
          issues.push({
            path: `${sp}.mode`,
            message: 'Expected "broadside", "cardioid-csa", "end-fire", or "delay-arc".',
          });
        }
        if (!isPositiveInteger(sub.boxCount)) {
          issues.push({ path: `${sp}.boxCount`, message: 'Expected positive integer.' });
        }
        checkVec3(sub.origin, `${sp}.origin`, issues);
        for (const k of [
          'azimuthDeg',
          'spacingM',
          'cardioidDepthOffsetM',
          'tuningFrequencyHz',
          'arcAngleDeg',
        ] as const) {
          if (!isFiniteNumber(sub[k])) {
            issues.push({ path: `${sp}.${k}`, message: 'Expected finite number.' });
          }
        }
        if (typeof sub.muted !== 'boolean') {
          issues.push({ path: `${sp}.muted`, message: 'Expected boolean.' });
        }
      });
    }

    if (!Array.isArray(s.virtualMics)) {
      issues.push({ path: 'scene.virtualMics', message: 'Expected an array.' });
    } else {
      s.virtualMics.forEach((mic, idx) => {
        const mp = `scene.virtualMics[${idx}]`;
        if (!isRecord(mic)) {
          issues.push({ path: mp, message: 'Expected an object.' });
          return;
        }
        if (!isNonEmptyString(mic.id))
          issues.push({ path: `${mp}.id`, message: 'Expected non-empty string.' });
        if (!isNonEmptyString(mic.name)) {
          issues.push({ path: `${mp}.name`, message: 'Expected non-empty string.' });
        }
        if (!isNonEmptyString(mic.color)) {
          issues.push({ path: `${mp}.color`, message: 'Expected non-empty string.' });
        }
        checkVec3(mic.position, `${mp}.position`, issues);
        if (typeof mic.enabled !== 'boolean') {
          issues.push({ path: `${mp}.enabled`, message: 'Expected boolean.' });
        }
      });
    }
  }

  if (!isRecord(input.colormap)) {
    issues.push({ path: 'colormap', message: 'Expected colormap object.' });
  } else {
    const cm = input.colormap;
    if (typeof cm.palette !== 'string' || !VALID_PALETTES.has(cm.palette)) {
      issues.push({
        path: 'colormap.palette',
        message: 'Expected "turbo", "inferno", or "viridis".',
      });
    }
    if (typeof cm.rangeMode !== 'string' || !VALID_RANGE_MODES.has(cm.rangeMode)) {
      issues.push({
        path: 'colormap.rangeMode',
        message: 'Expected "auto-6", "auto-12", "auto-21", "auto-36", or "manual".',
      });
    }
    if (typeof cm.stepped !== 'boolean') {
      issues.push({ path: 'colormap.stepped', message: 'Expected boolean.' });
    }
    if (!isFiniteNumber(cm.minSplDb)) {
      issues.push({ path: 'colormap.minSplDb', message: 'Expected finite number.' });
    }
    if (!isFiniteNumber(cm.maxSplDb)) {
      issues.push({ path: 'colormap.maxSplDb', message: 'Expected finite number.' });
    }
    if (typeof cm.isolineStepDb !== 'number' || !VALID_ISOLINE_STEPS.has(cm.isolineStepDb)) {
      issues.push({ path: 'colormap.isolineStepDb', message: 'Expected 0, 1, 2, 3, or 6.' });
    }
    if (typeof cm.showOutsideSurfaces !== 'boolean') {
      issues.push({ path: 'colormap.showOutsideSurfaces', message: 'Expected boolean.' });
    }
  }

  if (!Array.isArray(input.customSpeakers)) {
    issues.push({ path: 'customSpeakers', message: 'Expected an array.' });
  } else {
    input.customSpeakers.forEach((spk, idx) => {
      checkWssSpeaker(spk, `customSpeakers[${idx}]`, issues);
    });
  }

  if (issues.length > 0) {
    return { valid: false, issues };
  }
  return { valid: true, value: input as unknown as WssProjectBundle, issues: [] };
}

/** Type guard returning `true` when `input` conforms to `wss-project-v1`. */
export function isWssProjectV1(input: unknown): input is WssProjectBundle {
  return validateWssProjectV1(input).valid;
}

const VALID_DEVICE_ROLES = new Set(['mixer', 'stagebox', 'subsnake']);
const VALID_ACT_KINDS = new Set(['festival_base', 'act']);
const VALID_GEAR_OWNERS = new Set(['ours', 'artist', 'venue']);
const VALID_ORIGINS = new Set(['act_only', 'inherited_base', 'overridden_base', 'unused_base']);

function checkStageboxHop(value: unknown, path: string, issues: ValidationIssue[]): void {
  if (!isRecord(value)) {
    issues.push({ path, message: 'Expected a stagebox hop object.' });
    return;
  }
  if (!isNonEmptyString(value.deviceId)) {
    issues.push({ path: `${path}.deviceId`, message: 'Expected non-empty string.' });
  }
  if (!isNonEmptyString(value.deviceLabel)) {
    issues.push({ path: `${path}.deviceLabel`, message: 'Expected non-empty string.' });
  }
  if (typeof value.role !== 'string' || !VALID_DEVICE_ROLES.has(value.role)) {
    issues.push({ path: `${path}.role`, message: 'Expected "mixer", "stagebox", or "subsnake".' });
  }
  if (!isPositiveInteger(value.channel)) {
    issues.push({ path: `${path}.channel`, message: 'Expected positive integer.' });
  }
}

/** Validates an unknown payload against the `patch-manifest-v1` contract. */
export function validatePatchManifestV1(input: unknown): ValidationResult<PatchManifestV1> {
  const issues: ValidationIssue[] = [];
  if (!isRecord(input)) {
    return { valid: false, issues: [{ path: '$', message: 'Expected a JSON object.' }] };
  }

  if (input.format !== 'patch-manifest-v1') {
    issues.push({ path: 'format', message: 'Expected "patch-manifest-v1".' });
  }
  if (!isValidIsoTimestamp(input.exportedAtIso)) {
    issues.push({ path: 'exportedAtIso', message: 'Expected a valid ISO-8601 timestamp string.' });
  }

  if (!isRecord(input.event)) {
    issues.push({ path: 'event', message: 'Expected event metadata object.' });
  } else {
    if (!isNonEmptyString(input.event.id)) {
      issues.push({ path: 'event.id', message: 'Expected non-empty string.' });
    }
    if (!isNonEmptyString(input.event.name)) {
      issues.push({ path: 'event.name', message: 'Expected non-empty string.' });
    }
  }

  if (!Array.isArray(input.devices)) {
    issues.push({ path: 'devices', message: 'Expected an array.' });
  } else {
    input.devices.forEach((dev, idx) => {
      const dp = `devices[${idx}]`;
      if (!isRecord(dev)) {
        issues.push({ path: dp, message: 'Expected an object.' });
        return;
      }
      if (!isNonEmptyString(dev.id))
        issues.push({ path: `${dp}.id`, message: 'Expected non-empty string.' });
      if (typeof dev.role !== 'string' || !VALID_DEVICE_ROLES.has(dev.role)) {
        issues.push({
          path: `${dp}.role`,
          message: 'Expected "mixer", "stagebox", or "subsnake".',
        });
      }
      if (!isNonEmptyString(dev.label)) {
        issues.push({ path: `${dp}.label`, message: 'Expected non-empty string.' });
      }
      if (!isFiniteNumber(dev.sortOrder)) {
        issues.push({ path: `${dp}.sortOrder`, message: 'Expected finite number.' });
      }
    });
  }

  if (!Array.isArray(input.acts)) {
    issues.push({ path: 'acts', message: 'Expected an array.' });
  } else {
    input.acts.forEach((act, aIdx) => {
      const ap = `acts[${aIdx}]`;
      if (!isRecord(act)) {
        issues.push({ path: ap, message: 'Expected an object.' });
        return;
      }
      if (!isNonEmptyString(act.id))
        issues.push({ path: `${ap}.id`, message: 'Expected non-empty string.' });
      if (!isNonEmptyString(act.name)) {
        issues.push({ path: `${ap}.name`, message: 'Expected non-empty string.' });
      }
      if (typeof act.actKind !== 'string' || !VALID_ACT_KINDS.has(act.actKind)) {
        issues.push({ path: `${ap}.actKind`, message: 'Expected "festival_base" or "act".' });
      }
      if (!isFiniteNumber(act.sortOrder)) {
        issues.push({ path: `${ap}.sortOrder`, message: 'Expected finite number.' });
      }

      if (!Array.isArray(act.inputs)) {
        issues.push({ path: `${ap}.inputs`, message: 'Expected an array.' });
      } else {
        act.inputs.forEach((row, rIdx) => {
          const rp = `${ap}.inputs[${rIdx}]`;
          if (!isRecord(row)) {
            issues.push({ path: rp, message: 'Expected an object.' });
            return;
          }
          if (!isNonEmptyString(row.id)) {
            issues.push({ path: `${rp}.id`, message: 'Expected non-empty string.' });
          }
          if (!isPositiveInteger(row.channelNumber)) {
            issues.push({ path: `${rp}.channelNumber`, message: 'Expected positive integer.' });
          }
          if (!isNonEmptyString(row.sourceName)) {
            issues.push({ path: `${rp}.sourceName`, message: 'Expected non-empty string.' });
          }
          if (typeof row.phantom48v !== 'boolean') {
            issues.push({ path: `${rp}.phantom48v`, message: 'Expected boolean.' });
          }
          if (!isNonEmptyString(row.signalType)) {
            issues.push({ path: `${rp}.signalType`, message: 'Expected non-empty string.' });
          }
          if (
            row.gearOwner !== undefined &&
            (typeof row.gearOwner !== 'string' || !VALID_GEAR_OWNERS.has(row.gearOwner))
          ) {
            issues.push({
              path: `${rp}.gearOwner`,
              message: 'Expected "ours", "artist", or "venue".',
            });
          }
          if (
            row.origin !== undefined &&
            (typeof row.origin !== 'string' || !VALID_ORIGINS.has(row.origin))
          ) {
            issues.push({ path: `${rp}.origin`, message: 'Expected valid EffectivePatchOrigin.' });
          }
          if (row.stageboxHop !== undefined) {
            checkStageboxHop(row.stageboxHop, `${rp}.stageboxHop`, issues);
          }
          if (row.routingHops !== undefined) {
            if (!Array.isArray(row.routingHops)) {
              issues.push({ path: `${rp}.routingHops`, message: 'Expected an array.' });
            } else {
              row.routingHops.forEach((hop, hIdx) => {
                checkStageboxHop(hop, `${rp}.routingHops[${hIdx}]`, issues);
              });
            }
          }
        });
      }

      if (!Array.isArray(act.outputs)) {
        issues.push({ path: `${ap}.outputs`, message: 'Expected an array.' });
      } else {
        act.outputs.forEach((row, rIdx) => {
          const rp = `${ap}.outputs[${rIdx}]`;
          if (!isRecord(row)) {
            issues.push({ path: rp, message: 'Expected an object.' });
            return;
          }
          if (!isNonEmptyString(row.id)) {
            issues.push({ path: `${rp}.id`, message: 'Expected non-empty string.' });
          }
          if (!isPositiveInteger(row.outputNumber)) {
            issues.push({ path: `${rp}.outputNumber`, message: 'Expected positive integer.' });
          }
          if (!isNonEmptyString(row.busName)) {
            issues.push({ path: `${rp}.busName`, message: 'Expected non-empty string.' });
          }
          if (!isNonEmptyString(row.destinationLabel)) {
            issues.push({ path: `${rp}.destinationLabel`, message: 'Expected non-empty string.' });
          }
          if (!isNonEmptyString(row.signalType)) {
            issues.push({ path: `${rp}.signalType`, message: 'Expected non-empty string.' });
          }
          if (
            row.destinationOwner !== undefined &&
            (typeof row.destinationOwner !== 'string' ||
              !VALID_GEAR_OWNERS.has(row.destinationOwner))
          ) {
            issues.push({
              path: `${rp}.destinationOwner`,
              message: 'Expected "ours", "artist", or "venue".',
            });
          }
          if (
            row.origin !== undefined &&
            (typeof row.origin !== 'string' || !VALID_ORIGINS.has(row.origin))
          ) {
            issues.push({ path: `${rp}.origin`, message: 'Expected valid EffectivePatchOrigin.' });
          }
          if (row.stageboxHop !== undefined) {
            checkStageboxHop(row.stageboxHop, `${rp}.stageboxHop`, issues);
          }
          if (row.routingHops !== undefined) {
            if (!Array.isArray(row.routingHops)) {
              issues.push({ path: `${rp}.routingHops`, message: 'Expected an array.' });
            } else {
              row.routingHops.forEach((hop, hIdx) => {
                checkStageboxHop(hop, `${rp}.routingHops[${hIdx}]`, issues);
              });
            }
          }
        });
      }
    });
  }

  if (issues.length > 0) {
    return { valid: false, issues };
  }
  return { valid: true, value: input as unknown as PatchManifestV1, issues: [] };
}

/** Type guard returning `true` when `input` conforms to `patch-manifest-v1`. */
export function isPatchManifestV1(input: unknown): input is PatchManifestV1 {
  return validatePatchManifestV1(input).valid;
}
