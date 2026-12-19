// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-dependency runtime validator and type guard for `wss-speaker-v1` (`.wss-speaker.json`).
 */

import {
  isFiniteNumber,
  isFiniteNumberArray,
  isNonEmptyString,
  isRecord,
  type ValidationIssue,
  type ValidationResult,
} from '../validation-types.js';
import type { WssSpeakerJson } from './types.js';

/** Appends validation issues when `value` is not a finite `{ x, y, z }` coordinate object. */
export function checkVec3(value: unknown, path: string, issues: ValidationIssue[]): void {
  if (!isRecord(value)) {
    issues.push({ path, message: 'Expected an { x, y, z } object.' });
    return;
  }
  if (!isFiniteNumber(value.x)) {
    issues.push({ path: `${path}.x`, message: 'Expected finite number.' });
  }
  if (!isFiniteNumber(value.y)) {
    issues.push({ path: `${path}.y`, message: 'Expected finite number.' });
  }
  if (!isFiniteNumber(value.z)) {
    issues.push({ path: `${path}.z`, message: 'Expected finite number.' });
  }
}

function fieldPath(prefix: string, field: string): string {
  return prefix ? `${prefix}.${field}` : field;
}

function checkSpeakerDimensions(dim: unknown, prefix: string, issues: ValidationIssue[]): void {
  const p = (f: string) => fieldPath(prefix, f);
  if (!isRecord(dim)) {
    issues.push({ path: p('dimensionsMeters'), message: 'Expected an object.' });
    return;
  }
  for (const key of ['width', 'height', 'depth'] as const) {
    if (!isFiniteNumber(dim[key]) || dim[key] <= 0) {
      issues.push({
        path: p(`dimensionsMeters.${key}`),
        message: 'Expected a positive finite number.',
      });
    }
  }
}

function checkSpeakerDispersion(disp: unknown, prefix: string, issues: ValidationIssue[]): void {
  const p = (f: string) => fieldPath(prefix, f);
  if (!isRecord(disp)) {
    issues.push({ path: p('nominalDispersionDeg'), message: 'Expected an object.' });
    return;
  }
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
      return;
    }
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

function checkSpeakerPassband(pb: unknown, prefix: string, issues: ValidationIssue[]): void {
  const p = (f: string) => fieldPath(prefix, f);
  if (!isRecord(pb)) {
    issues.push({ path: p('passbandHz'), message: 'Expected an object.' });
    return;
  }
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

function checkSpeakerBalloon(b: unknown, prefix: string, issues: ValidationIssue[]): void {
  const p = (f: string) => fieldPath(prefix, f);
  if (!isRecord(b)) {
    issues.push({ path: p('balloon'), message: 'Expected a directivity balloon object.' });
    return;
  }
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

/** Validates a `WssSpeakerJson` object at `prefix` and pushes structured diagnostics into `issues`. */
export function checkWssSpeaker(input: unknown, prefix: string, issues: ValidationIssue[]): void {
  const p = (field: string): string => fieldPath(prefix, field);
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
  checkSpeakerDimensions(input.dimensionsMeters, prefix, issues);
  checkVec3(input.acousticCenterOffset, p('acousticCenterOffset'), issues);
  checkSpeakerDispersion(input.nominalDispersionDeg, prefix, issues);
  checkSpeakerPassband(input.passbandHz, prefix, issues);
  if (!isFiniteNumber(input.sensitivity1W1mDbSpl)) {
    issues.push({ path: p('sensitivity1W1mDbSpl'), message: 'Expected a finite number.' });
  }
  if (!isFiniteNumber(input.maxContinuousSpl1mDb)) {
    issues.push({ path: p('maxContinuousSpl1mDb'), message: 'Expected a finite number.' });
  }
  checkSpeakerBalloon(input.balloon, prefix, issues);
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
