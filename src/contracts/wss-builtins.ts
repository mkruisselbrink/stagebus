// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Lightweight built-in `WebSpeakerSim` speaker catalog metadata and acoustic summaries
 * shared across `WebSpeakerSim` and `StageManifest` (without balloon arrays).
 */

import type { WssBuiltinSpeakerInfo } from './wss-types.js';

/**
 * Canonical built-in `WebSpeakerSim` parametric loudspeaker catalog entries.
 * Synchronized with `WebSpeakerSim/src/library/builtin-speakers.ts`.
 */
export const WSS_BUILTIN_SPEAKERS: readonly WssBuiltinSpeakerInfo[] = [
  {
    id: 'builtin-top-8-90x70',
    name: 'Compact 8" 2-Way Active Top (90°×70°)',
    manufacturer: 'Built-in Library',
    category: 'point-source',
    description: 'Compact 8-inch + 1-inch front-fill / distributed delay enclosure.',
    dimensionsMeters: { width: 0.25, height: 0.43, depth: 0.25 },
    nominalDispersionDeg: { horizontal: 90, vertical: 70 },
    passbandHz: { low3dB: 65, high3dB: 20000 },
    sensitivity1W1mDbSpl: 95,
    maxContinuousSpl1mDb: 125,
    hornControlHz: 1400,
  },
  {
    id: 'builtin-top-10-90x60',
    name: 'Standard 10" 2-Way Active Top (90°×60°)',
    manufacturer: 'Built-in Library',
    category: 'point-source',
    description: 'Versatile 10-inch + 1.4-inch active loudspeaker for small clubs and fills.',
    dimensionsMeters: { width: 0.31, height: 0.53, depth: 0.31 },
    nominalDispersionDeg: { horizontal: 90, vertical: 60 },
    passbandHz: { low3dB: 58, high3dB: 20000 },
    sensitivity1W1mDbSpl: 97,
    maxContinuousSpl1mDb: 128,
    hornControlHz: 1150,
  },
  {
    id: 'builtin-top-12-90x60',
    name: 'High-Output 12" 2-Way Active Top (90°×60°)',
    manufacturer: 'Built-in Library',
    category: 'point-source',
    description: '12-inch + 1.4-inch constant-directivity horn main PA enclosure.',
    dimensionsMeters: { width: 0.37, height: 0.62, depth: 0.36 },
    nominalDispersionDeg: { horizontal: 90, vertical: 60 },
    passbandHz: { low3dB: 50, high3dB: 20000 },
    sensitivity1W1mDbSpl: 99,
    maxContinuousSpl1mDb: 132,
    hornControlHz: 950,
  },
  {
    id: 'builtin-top-15-60x40',
    name: 'Long-Throw 15" 2-Way Active Top (60°×40°)',
    manufacturer: 'Built-in Library',
    category: 'point-source',
    description: 'Narrow-dispersion 15-inch + 3-inch voice-coil compression driver long-throw top.',
    dimensionsMeters: { width: 0.44, height: 0.71, depth: 0.43 },
    nominalDispersionDeg: { horizontal: 60, vertical: 40 },
    passbandHz: { low3dB: 45, high3dB: 20000 },
    sensitivity1W1mDbSpl: 100,
    maxContinuousSpl1mDb: 135,
    hornControlHz: 800,
  },
  {
    id: 'builtin-sub-15-reflex',
    name: 'Compact 15" Bass-Reflex Subwoofer',
    manufacturer: 'Built-in Library',
    category: 'subwoofer',
    description: 'Portable 15-inch direct-radiating active subwoofer.',
    dimensionsMeters: { width: 0.46, height: 0.56, depth: 0.58 },
    passbandHz: { low3dB: 40, high3dB: 120 },
    sensitivity1W1mDbSpl: 96,
    maxContinuousSpl1mDb: 130,
  },
  {
    id: 'builtin-sub-18-reflex',
    name: 'Touring 18" Bass-Reflex Subwoofer',
    manufacturer: 'Built-in Library',
    category: 'subwoofer',
    description: 'High-excursion 18-inch bass-reflex subwoofer for live music and arrays.',
    dimensionsMeters: { width: 0.56, height: 0.69, depth: 0.7 },
    passbandHz: { low3dB: 34, high3dB: 115 },
    sensitivity1W1mDbSpl: 98,
    maxContinuousSpl1mDb: 135,
  },
  {
    id: 'builtin-sub-218-reflex',
    name: 'High-SPL Dual-18" Bass-Reflex Subwoofer',
    manufacturer: 'Built-in Library',
    category: 'subwoofer',
    description: 'Touring dual-18-inch ground-stack subwoofer for outdoor stages and arenas.',
    dimensionsMeters: { width: 1.18, height: 0.58, depth: 0.78 },
    passbandHz: { low3dB: 30, high3dB: 105 },
    sensitivity1W1mDbSpl: 101,
    maxContinuousSpl1mDb: 141,
  },
];

const BUILTIN_SPEAKER_BY_ID = new Map<string, WssBuiltinSpeakerInfo>(
  WSS_BUILTIN_SPEAKERS.map((entry) => [entry.id, entry]),
);

/** Looks up a lightweight built-in `WebSpeakerSim` speaker summary by ID. */
export function getWssBuiltinSpeakerById(id: string): WssBuiltinSpeakerInfo | undefined {
  return BUILTIN_SPEAKER_BY_ID.get(id);
}
