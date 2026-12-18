// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-dependency runtime validator and TypeScript type guard for `wss-project-v1`
 * (`.wss-project.json`).
 */

import {
  isFiniteNumber,
  isNonEmptyString,
  isPositiveInteger,
  isRecord,
  isValidIsoTimestamp,
  type ValidationIssue,
  type ValidationResult,
} from '../validation-types.js';
import type { WssProjectBundle } from './types.js';
import { checkVec3, checkWssSpeaker } from './validate-speaker.js';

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
    if (!isNonEmptyString(s.id)) {
      issues.push({ path: 'scene.id', message: 'Expected non-empty string.' });
    }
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
        if (!isNonEmptyString(r.id)) {
          issues.push({ path: `${rp}.id`, message: 'Expected non-empty string.' });
        }
        checkVec3(r.normal, `${rp}.normal`, issues);
        if (!isFiniteNumber(r.offset)) {
          issues.push({ path: `${rp}.offset`, message: 'Expected finite number.' });
        }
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
        if (!isNonEmptyString(sf.id)) {
          issues.push({ path: `${sp}.id`, message: 'Expected non-empty string.' });
        }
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
        if (!isNonEmptyString(grp.id)) {
          issues.push({ path: `${gp}.id`, message: 'Expected non-empty string.' });
        }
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
        if (!isNonEmptyString(ps.id)) {
          issues.push({ path: `${pp}.id`, message: 'Expected non-empty string.' });
        }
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
        if (!isNonEmptyString(sub.id)) {
          issues.push({ path: `${sp}.id`, message: 'Expected non-empty string.' });
        }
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
        if (!isNonEmptyString(mic.id)) {
          issues.push({ path: `${mp}.id`, message: 'Expected non-empty string.' });
        }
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
