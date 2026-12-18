// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-dependency runtime validator and TypeScript type guard for `patch-manifest-v1`
 * (`.sm-patch.json`).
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
import type { PatchManifestV1 } from './types.js';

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
      if (!isNonEmptyString(dev.id)) {
        issues.push({ path: `${dp}.id`, message: 'Expected non-empty string.' });
      }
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
      if (!isNonEmptyString(act.id)) {
        issues.push({ path: `${ap}.id`, message: 'Expected non-empty string.' });
      }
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
