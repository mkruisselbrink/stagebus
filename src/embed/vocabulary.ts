// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Canonical readiness capability vocabulary, dynamic wireless token builders,
 * and kind validators aligned with `StageManifest` (`packages/core/src/readiness/vocabulary.ts`).
 */

import type {
  ReadinessCapabilityKind,
  StaticReadinessCapabilityKind,
  WirelessChannelCapabilityKind,
} from './types.js';

/** Metadata for a registered static readiness capability kind. */
export interface ReadinessCapabilityDefinition {
  readonly kind: StaticReadinessCapabilityKind;
  readonly label: string;
  readonly group: 'audio' | 'power' | 'network' | 'stands' | 'consumables' | 'wireless';
}

/** Static canonical readiness capability definitions aligned with `StageManifest`. */
export const READINESS_CAPABILITY_DEFINITIONS: readonly ReadinessCapabilityDefinition[] = [
  { kind: 'xlr-cable', label: 'XLR Cable', group: 'audio' },
  { kind: 'trs-cable', label: 'TRS Cable', group: 'audio' },
  { kind: 'nl4-speaker-cable', label: 'NL4 SpeakON Cable', group: 'audio' },
  { kind: 'adat-toslink', label: 'ADAT Optical Cable', group: 'audio' },
  { kind: 'cat-box-send', label: 'CAT Box (Send End)', group: 'audio' },
  { kind: 'cat-box-return', label: 'CAT Box (Return End)', group: 'audio' },
  { kind: 'shielded-cat6', label: 'Shielded CAT6 / EtherCON', group: 'network' },
  { kind: 'iec-c13-power', label: 'IEC C13 Power Cord', group: 'power' },
  { kind: 'powercon-power', label: 'powerCON Power Cable', group: 'power' },
  { kind: 'power-outlet', label: 'AC Power Outlet', group: 'power' },
  { kind: 'mic-stand', label: 'Mic Stand', group: 'stands' },
  { kind: 'speaker-stand', label: 'Speaker Stand', group: 'stands' },
  { kind: 'aa-battery', label: 'AA Battery', group: 'consumables' },
  { kind: '9v-battery', label: '9V Battery', group: 'consumables' },
];

/** Canonical list of the 14 static readiness capability kind identifiers. */
export const READINESS_CAPABILITY_KINDS: readonly StaticReadinessCapabilityKind[] =
  READINESS_CAPABILITY_DEFINITIONS.map((def) => def.kind);

const STATIC_KIND_MAP = new Map<string, ReadinessCapabilityDefinition>(
  READINESS_CAPABILITY_DEFINITIONS.map((def) => [def.kind, def]),
);

const DYNAMIC_WIRELESS_CAPABILITY_REGEX = /^wireless-(mic-rx|iem-tx):([a-z0-9+-]+):([A-Z0-9-]+)$/;

/**
 * Normalizes a free-text RF band string (e.g. `"Q1-6 (470–526 MHz)"`, `"Band R1-6"`)
 * into a canonical uppercase token (`"Q1-6"`, `"R1-6"`).
 */
export function normalizeWirelessBand(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const stripped = raw
    .trim()
    .replace(/^band\s+/i, '')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .trim();
  if (!stripped) return null;
  return stripped.toUpperCase().replace(/\s+/g, '-');
}

/**
 * Normalizes a wireless system family string (or compatibility group key such as
 * `"sennheiser-ew-d+sennheiser-ew-dx"`) into a lowercase token.
 */
export function normalizeWirelessSystemFamily(raw: string | null | undefined): string {
  if (!raw) return 'any';
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return 'any';
  const parts = trimmed
    .split('+')
    .map((part) =>
      part
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, ''),
    )
    .filter((part) => part.length > 0);
  if (parts.length === 0) return 'any';
  return parts.join('+');
}

/** Returns `true` when `kind` is one of the 14 canonical static readiness capability kinds. */
export function isStaticReadinessCapabilityKind(
  kind: string,
): kind is StaticReadinessCapabilityKind {
  return STATIC_KIND_MAP.has(kind);
}

/** Returns `true` when `kind` matches `wireless-mic-rx:<family>:<BAND>` or `wireless-iem-tx:<family>:<BAND>`. */
export function isWirelessChannelCapabilityKind(
  kind: string,
): kind is WirelessChannelCapabilityKind {
  return DYNAMIC_WIRELESS_CAPABILITY_REGEX.test(kind);
}

/** Returns `true` when `kind` is either a canonical static kind or a valid dynamic wireless channel token. */
export function isKnownReadinessCapabilityKind(kind: string): kind is ReadinessCapabilityKind {
  return isStaticReadinessCapabilityKind(kind) || isWirelessChannelCapabilityKind(kind);
}

/** Builds the canonical dynamic wireless mic-receiver channel token for `(systemFamily, band)`. */
export function wirelessMicRxKind(
  systemFamily: string | null | undefined,
  band: string | null | undefined,
): WirelessChannelCapabilityKind | null {
  const normBand = normalizeWirelessBand(band);
  if (!normBand) return null;
  const family = normalizeWirelessSystemFamily(systemFamily);
  return `wireless-mic-rx:${family}:${normBand}`;
}

/** Builds the canonical dynamic wireless IEM-transmitter channel token for `(systemFamily, band)`. */
export function wirelessIemTxKind(
  systemFamily: string | null | undefined,
  band: string | null | undefined,
): WirelessChannelCapabilityKind | null {
  const normBand = normalizeWirelessBand(band);
  if (!normBand) return null;
  const family = normalizeWirelessSystemFamily(systemFamily);
  return `wireless-iem-tx:${family}:${normBand}`;
}

/** Returns a human-readable label for a static or dynamic readiness capability kind. */
export function getReadinessCapabilityLabel(kind: string, fallbackLabel?: string): string {
  if (fallbackLabel && fallbackLabel.trim().length > 0) {
    return fallbackLabel.trim();
  }
  const staticDef = STATIC_KIND_MAP.get(kind);
  if (staticDef) return staticDef.label;

  const dyn = DYNAMIC_WIRELESS_CAPABILITY_REGEX.exec(kind);
  if (dyn) {
    const roleLabel = dyn[1] === 'mic-rx' ? 'Wireless Mic Receiver' : 'Wireless IEM Transmitter';
    const familyPart = dyn[2] === 'any' ? '' : ` (${dyn[2]})`;
    return `${roleLabel}${familyPart} — Band ${dyn[3]}`;
  }
  return kind;
}
