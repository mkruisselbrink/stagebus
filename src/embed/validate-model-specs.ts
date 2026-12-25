// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-DOM runtime validators for `HostAssetDescriptor` (including optional `sha256`),
 * `EmbedModelContext` on model-scoped `init` messages, and `'apply-model-specs'` RPC payloads.
 */

import {
  isFiniteNumber,
  isFiniteNumberArray,
  isNonEmptyString,
  isRecord,
  type ValidationIssue,
} from '../contracts/validation-types.js';

const VALID_SCOPES = new Set<string>(['event', 'model']);
const VALID_SPEAKER_CATEGORIES = new Set<string>(['point-source', 'subwoofer']);
const VALID_BALLOON_SYMMETRIES = new Set<string>(['axial', 'quadrant', 'none']);

const MAX_ON_AXIS_POINTS = 4096;
const MAX_POLAR_SLICES = 64;
const MAX_POLAR_ANGLES = 721;

function isNonNegInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isPositiveFinite(value: unknown): value is number {
  return isFiniteNumber(value) && value > 0;
}

function isNonNegFinite(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

function pushIssue(issues: ValidationIssue[], path: string, message: string): void {
  issues.push({ path, message });
}

function checkEnum(
  obj: Record<string, unknown>,
  key: string,
  allowed: ReadonlySet<string>,
  path: string,
  issues: ValidationIssue[],
): void {
  const val = obj[key];
  if (typeof val !== 'string' || !allowed.has(val)) {
    pushIssue(issues, `${path}.${key}`, `Expected one of: ${Array.from(allowed).join(', ')}.`);
  }
}

function checkPolarSlices(value: unknown, path: string, issues: ValidationIssue[]): void {
  if (!Array.isArray(value)) {
    pushIssue(issues, path, 'Expected an array.');
    return;
  }
  if (value.length > MAX_POLAR_SLICES) {
    pushIssue(issues, path, `Expected at most ${MAX_POLAR_SLICES} polar slices.`);
    return;
  }
  value.forEach((slice, idx) => {
    const sp = `${path}[${idx}]`;
    if (!isRecord(slice)) {
      pushIssue(issues, sp, 'Expected object.');
      return;
    }
    if (!isPositiveFinite(slice.frequencyHz)) {
      pushIssue(issues, `${sp}.frequencyHz`, 'Expected positive finite number.');
    }
    const angles = isFiniteNumberArray(slice.anglesDeg) ? slice.anglesDeg : null;
    const atten = isFiniteNumberArray(slice.attenuationDb) ? slice.attenuationDb : null;
    if (!angles || angles.length === 0 || angles.length > MAX_POLAR_ANGLES) {
      pushIssue(
        issues,
        `${sp}.anglesDeg`,
        `Expected non-empty finite number array (1..${MAX_POLAR_ANGLES}).`,
      );
    }
    if (!atten || atten.length === 0 || atten.length > MAX_POLAR_ANGLES) {
      pushIssue(
        issues,
        `${sp}.attenuationDb`,
        `Expected non-empty finite number array (1..${MAX_POLAR_ANGLES}).`,
      );
    }
    if (angles && atten && angles.length !== atten.length) {
      pushIssue(
        issues,
        `${sp}.attenuationDb`,
        'anglesDeg and attenuationDb must have equal length.',
      );
    }
  });
}

function checkAcousticProfileSummary(
  value: unknown,
  path: string,
  issues: ValidationIssue[],
): void {
  if (!isRecord(value)) {
    pushIssue(issues, path, 'Expected object.');
    return;
  }
  if (value.summaryVersion !== 1) {
    pushIssue(issues, `${path}.summaryVersion`, 'Expected summaryVersion 1.');
  }
  for (const k of ['speakerId', 'name', 'manufacturer'] as const) {
    if (!isNonEmptyString(value[k])) {
      pushIssue(issues, `${path}.${k}`, 'Expected non-empty string.');
    }
  }
  checkEnum(value, 'category', VALID_SPEAKER_CATEGORIES, path, issues);
  checkEnum(value, 'symmetry', VALID_BALLOON_SYMMETRIES, path, issues);

  if (!isRecord(value.dimensionsMeters)) {
    pushIssue(issues, `${path}.dimensionsMeters`, 'Expected object.');
  } else {
    for (const k of ['width', 'height', 'depth'] as const) {
      if (!isPositiveFinite(value.dimensionsMeters[k])) {
        pushIssue(issues, `${path}.dimensionsMeters.${k}`, 'Expected positive finite number.');
      }
    }
  }

  if (!isRecord(value.nominalDispersionDeg)) {
    pushIssue(issues, `${path}.nominalDispersionDeg`, 'Expected object.');
  } else {
    for (const k of ['horizontal', 'vertical'] as const) {
      if (!isNonNegFinite(value.nominalDispersionDeg[k])) {
        pushIssue(
          issues,
          `${path}.nominalDispersionDeg.${k}`,
          'Expected non-negative finite number.',
        );
      }
    }
  }

  if (!isRecord(value.passbandHz)) {
    pushIssue(issues, `${path}.passbandHz`, 'Expected object.');
  } else {
    const lowOk = isPositiveFinite(value.passbandHz.low3dB);
    const highOk = isPositiveFinite(value.passbandHz.high3dB);
    if (!lowOk) {
      pushIssue(issues, `${path}.passbandHz.low3dB`, 'Expected positive finite number.');
    }
    if (!highOk) {
      pushIssue(issues, `${path}.passbandHz.high3dB`, 'Expected positive finite number.');
    }
    if (
      lowOk &&
      highOk &&
      (value.passbandHz.low3dB as number) > (value.passbandHz.high3dB as number)
    ) {
      pushIssue(issues, `${path}.passbandHz`, 'Expected low3dB <= high3dB.');
    }
  }

  for (const k of ['sensitivity1W1mDbSpl', 'maxContinuousSpl1mDb'] as const) {
    if (!isFiniteNumber(value[k])) {
      pushIssue(issues, `${path}.${k}`, 'Expected finite number.');
    }
  }

  if (!isRecord(value.onAxis)) {
    pushIssue(issues, `${path}.onAxis`, 'Expected object.');
  } else {
    const freqs = isFiniteNumberArray(value.onAxis.frequenciesHz)
      ? value.onAxis.frequenciesHz
      : null;
    const mag = isFiniteNumberArray(value.onAxis.magDb) ? value.onAxis.magDb : null;
    if (!freqs || freqs.length === 0 || freqs.length > MAX_ON_AXIS_POINTS) {
      pushIssue(
        issues,
        `${path}.onAxis.frequenciesHz`,
        `Expected non-empty finite number array (1..${MAX_ON_AXIS_POINTS}).`,
      );
    } else if (!freqs.every((f) => f > 0)) {
      pushIssue(
        issues,
        `${path}.onAxis.frequenciesHz`,
        'Expected all frequenciesHz values to be > 0.',
      );
    }
    if (!mag || mag.length === 0 || mag.length > MAX_ON_AXIS_POINTS) {
      pushIssue(
        issues,
        `${path}.onAxis.magDb`,
        `Expected non-empty finite number array (1..${MAX_ON_AXIS_POINTS}).`,
      );
    }
    if (freqs && mag && freqs.length !== mag.length) {
      pushIssue(issues, `${path}.onAxis.magDb`, 'frequenciesHz and magDb must have equal length.');
    }
  }

  checkPolarSlices(value.horizontalPolar, `${path}.horizontalPolar`, issues);
  checkPolarSlices(value.verticalPolar, `${path}.verticalPolar`, issues);
}

/** Validates an unknown payload against {@link HostAssetDescriptor}, including optional `sha256`. */
export function checkAssetDescriptor(item: unknown, path: string, issues: ValidationIssue[]): void {
  if (!isRecord(item)) {
    pushIssue(issues, path, 'Expected object.');
    return;
  }
  for (const k of ['assetId', 'kind', 'filename', 'mimeType'] as const) {
    if (!isNonEmptyString(item[k])) {
      pushIssue(issues, `${path}.${k}`, 'Expected non-empty string.');
    }
  }
  if (!isNonNegInt(item.byteLength)) {
    pushIssue(issues, `${path}.byteLength`, 'Expected non-negative integer.');
  }
  if (item.sha256 !== undefined && !isNonEmptyString(item.sha256)) {
    pushIssue(issues, `${path}.sha256`, 'Expected non-empty string.');
  }
}

/** Validates optional `scope` and `modelContext` fields on an `init` protocol message. */
export function checkInitModelContext(
  msg: Record<string, unknown>,
  issues: ValidationIssue[],
): void {
  if (msg.scope !== undefined) {
    if (typeof msg.scope !== 'string' || !VALID_SCOPES.has(msg.scope)) {
      pushIssue(issues, 'init.scope', 'Expected one of: event, model.');
    }
  }
  if (msg.scope === 'model' && msg.modelContext === undefined) {
    pushIssue(issues, 'init.modelContext', 'Expected modelContext when scope is "model".');
    return;
  }
  if (msg.modelContext === undefined) {
    return;
  }

  const mcPath = 'init.modelContext';
  if (!isRecord(msg.modelContext)) {
    pushIssue(issues, mcPath, 'Expected object.');
    return;
  }
  const mc = msg.modelContext;
  for (const k of ['modelId', 'modelName'] as const) {
    if (!isNonEmptyString(mc[k])) {
      pushIssue(issues, `${mcPath}.${k}`, 'Expected non-empty string.');
    }
  }
  if (mc.manufacturer !== undefined && !isNonEmptyString(mc.manufacturer)) {
    pushIssue(issues, `${mcPath}.manufacturer`, 'Expected non-empty string.');
  }
  if (mc.wssBuiltinSpeakerId != null && !isNonEmptyString(mc.wssBuiltinSpeakerId)) {
    pushIssue(issues, `${mcPath}.wssBuiltinSpeakerId`, 'Expected non-empty string or null.');
  }
  if (typeof mc.canApplySpecs !== 'boolean') {
    pushIssue(issues, `${mcPath}.canApplySpecs`, 'Expected boolean.');
  }
  if (!Array.isArray(mc.attachments)) {
    pushIssue(issues, `${mcPath}.attachments`, 'Expected an array.');
  } else {
    mc.attachments.forEach((att, idx) =>
      checkAssetDescriptor(att, `${mcPath}.attachments[${idx}]`, issues),
    );
  }
}

/** Validates the payload object of an `'apply-model-specs'` RPC request. */
export function checkApplyModelSpecsPayload(
  payload: Record<string, unknown>,
  path: string,
  issues: ValidationIssue[],
): void {
  if (!isNonEmptyString(payload.modelId)) {
    pushIssue(issues, `${path}.modelId`, 'Expected non-empty string.');
  }
  if (payload.attachmentId !== undefined && !isNonEmptyString(payload.attachmentId)) {
    pushIssue(issues, `${path}.attachmentId`, 'Expected non-empty string.');
  }
  checkAcousticProfileSummary(payload.summary, `${path}.summary`, issues);
}
