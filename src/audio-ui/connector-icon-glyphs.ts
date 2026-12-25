// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure SVG inner-markup builders (`viewBox="0 0 24 24"`) for all built-in
 * `stagebus/interconnect` physical connector archetypes and generic fallbacks.
 *
 * Conventions:
 * - Face-on mating view for multi-pin / shaped shells; 45° side-profile for Phone plugs.
 * - Male pins/blades use solid `currentColor` fills; female sockets/slots use hollow outlines.
 * - Optional semantic color accents apply only to powerCON Blue, Grey, and TRUE1 via CSS tokens
 *   with `currentColor` fallback, while distinct mechanical keyways keep monochrome legible.
 */

import type { ConnectorGender } from '../interconnect/types.js';

/** Canonical visual archetype key for physical connector icons. */
export type ConnectorIconArchetype =
  | 'xlr-3'
  | 'xlr-5'
  | 'xlr-combo'
  | 'ta3'
  | 'ta4'
  | 'lemo-3'
  | 'phone-ts-6.35'
  | 'phone-trs-6.35'
  | 'phone-trs-3.5'
  | 'phone-trs-3.5-lock'
  | 'rca'
  | 'speakon-nl4'
  | 'speakon-nl2'
  | 'rj45'
  | 'ethercon'
  | 'toslink'
  | 'sc-duplex'
  | 'opticalcon-duo'
  | 'bnc'
  | 'sma'
  | 'din-5'
  | 'iec-c13-c14'
  | 'nema-5-15'
  | 'nema-5-20'
  | 'nema-l5-20'
  | 'schuko'
  | 'powercon-blue'
  | 'powercon-grey'
  | 'powercon-true1'
  | 'dc-barrel'
  | 'dc-barrel-lock'
  | 'hirose-4'
  | 'usb-a'
  | 'usb-b'
  | 'usb-mini'
  | 'usb-micro'
  | 'usb-c'
  | 'hdmi'
  | 'hdmi-mini'
  | 'hdmi-micro'
  | 'generic';

/** Rendering options passed to archetype glyph builders. */
export interface ConnectorGlyphBuildOptions {
  readonly gender: ConnectorGender;
  readonly monochrome: boolean;
}

type GlyphBuilder = (opts: ConnectorGlyphBuildOptions) => string;

function pin(cx: number, cy: number, r: number, gender: ConnectorGender, stroke = 1.3): string {
  return gender === 'male'
    ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="currentColor" />`
    : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="currentColor" stroke-width="${stroke}" />`;
}

function blade(x: number, y: number, w: number, h: number, gender: ConnectorGender): string {
  return gender === 'male'
    ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="0.4" fill="currentColor" />`
    : `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="0.4" fill="none" stroke="currentColor" stroke-width="1.2" />`;
}

const HEX_LARGE = 'M12 3.2 L19.6 7.6 V16.4 L12 20.8 L4.4 16.4 V7.6 Z';
const HEX_SMALL = 'M12 4.8 L18.2 8.4 V15.6 L12 19.2 L5.8 15.6 V8.4 Z';
const NEMA_DUPLEX_FACE = 'M6.7 4.5 H17.3 A9.2 9.2 0 0 1 17.3 19.5 H6.7 A9.2 9.2 0 0 1 6.7 4.5 Z';

function buildPhonePlug(kind: 'ts-6.35' | 'trs-6.35' | 'trs-3.5' | 'trs-3.5-lock'): string {
  const isMini = kind === 'trs-3.5' || kind === 'trs-3.5-lock';
  const isTrs = kind !== 'ts-6.35';
  const isLock = kind === 'trs-3.5-lock';
  const body = isMini
    ? '<rect x="2.2" y="9.4" width="4.8" height="5.2" rx="1" fill="currentColor" />'
    : '<rect x="1.6" y="8.6" width="5.6" height="6.8" rx="1.1" fill="currentColor" />';
  const collar = isLock
    ? '<rect x="6.8" y="8.8" width="3.1" height="6.4" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.35" /><line x1="8.35" y1="8.9" x2="8.35" y2="15.1" stroke="currentColor" stroke-width="1" />'
    : '';
  const sy = isMini ? 10.8 : 10.2;
  const sh = isMini ? 2.4 : 3.6;
  const sStart = isLock ? 10.2 : isMini ? 7.4 : 7.6;
  const ring1 = isTrs ? 14.3 : 17.2;
  const sleeveW = ring1 - sStart - 0.8;
  const sleeve = `<rect x="${sStart}" y="${sy}" width="${sleeveW.toFixed(1)}" height="${sh}" fill="currentColor" />`;
  const ring = isTrs
    ? `<rect x="${(ring1 + 0.6).toFixed(1)}" y="${sy}" width="2.2" height="${sh}" fill="currentColor" />`
    : '';
  const tipX = isTrs ? 18.2 : 17.8;
  const tipY1 = sy - 0.1;
  const tipY2 = sy + sh + 0.1;
  const tip = `<path d="M${tipX} ${tipY1} L20.4 ${tipY1} L22.2 12 L20.4 ${tipY2} L${tipX} ${tipY2} Z" fill="currentColor" />`;
  return `<g transform="rotate(-45 12 12)">${body}${collar}${sleeve}${ring}${tip}</g>`;
}

function buildPhoneJack(kind: 'ts-6.35' | 'trs-6.35' | 'trs-3.5' | 'trs-3.5-lock'): string {
  if (kind === 'trs-3.5-lock') {
    return [
      '<circle cx="12" cy="12" r="7.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2.4 1.6" />',
      '<circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="1.3" />',
      '<circle cx="12" cy="12" r="2.3" fill="none" stroke="currentColor" stroke-width="1.35" />',
    ].join('');
  }
  const isMini = kind === 'trs-3.5';
  const hex = isMini ? HEX_SMALL : HEX_LARGE;
  const ringR = isMini ? 4.3 : 5.4;
  const boreR = isMini ? 2.1 : 2.9;
  const innerRing =
    kind === 'trs-6.35'
      ? `<circle cx="12" cy="12" r="${ringR}" fill="none" stroke="currentColor" stroke-width="1.2" />`
      : '';
  return [
    `<path d="${hex}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />`,
    innerRing,
    `<circle cx="12" cy="12" r="${boreR}" fill="none" stroke="currentColor" stroke-width="1.4" />`,
  ].join('');
}

function buildPowerconRound(
  variant: 'blue' | 'grey',
  gender: ConnectorGender,
  monochrome: boolean,
): string {
  const accent = monochrome
    ? 'currentColor'
    : variant === 'blue'
      ? 'var(--sbus-conn-powercon-blue, #3b82f6)'
      : 'var(--sbus-conn-powercon-grey, #94a3b8)';
  // Mechanical keying difference: Blue Power-In (Type A) keyway at top (12 o'clock),
  // Grey Power-Out (Type B) keyway at bottom (6 o'clock) + opposite side tab.
  const keyway =
    variant === 'blue'
      ? '<path d="M10.4 3.2 V5.5 H13.6 V3.2" fill="none" stroke="currentColor" stroke-width="1.35" />'
      : '<path d="M10.4 20.8 V18.5 H13.6 V20.8" fill="none" stroke="currentColor" stroke-width="1.35" />';
  const accentRing = `<circle cx="12" cy="12" r="9.2" fill="none" stroke="${accent}" stroke-width="1.8" />`;
  const hub =
    '<circle cx="12" cy="12" r="2.8" fill="none" stroke="currentColor" stroke-width="1.3" />';
  const contacts = [
    pin(12, variant === 'blue' ? 16.5 : 7.5, 1.3, gender, 1.2),
    pin(7.6, 12, 1.3, gender, 1.2),
    pin(16.4, 12, 1.3, gender, 1.2),
  ].join('');
  return `${accentRing}${keyway}${hub}${contacts}`;
}

function buildPowerconTrue1(gender: ConnectorGender, monochrome: boolean): string {
  const accent = monochrome ? 'currentColor' : 'var(--sbus-conn-powercon-true1, #eab308)';
  const pe =
    gender === 'male'
      ? '<rect x="10.2" y="7.5" width="3.6" height="2" rx="0.6" fill="currentColor" />'
      : '<rect x="10.2" y="7.5" width="3.6" height="2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.2" />';
  return [
    // Circular twist-lock housing with yellow locking collar accent and side bayonet wings
    `<circle cx="12" cy="12" r="9.2" fill="none" stroke="${accent}" stroke-width="1.8" />`,
    `<line x1="2.2" y1="10.5" x2="2.2" y2="13.5" stroke="${accent}" stroke-width="1.8" stroke-linecap="round" />`,
    `<line x1="21.8" y1="10.5" x2="21.8" y2="13.5" stroke="${accent}" stroke-width="1.8" stroke-linecap="round" />`,
    // Inner circular contact chamber with top polarization keyway
    '<circle cx="12" cy="12" r="6.2" fill="none" stroke="currentColor" stroke-width="1.25" />',
    // PE (top) + L / N (bottom-left / bottom-right)
    pe,
    pin(9.3, 14.3, 1.35, gender, 1.2),
    pin(14.7, 14.3, 1.35, gender, 1.2),
  ].join('');
}

const GLYPH_BUILDERS: Readonly<Record<ConnectorIconArchetype, GlyphBuilder>> = {
  'xlr-3': ({ gender }) =>
    [
      '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.5" />',
      '<path d="M10.4 3.1 V4.9 H13.6 V3.1" fill="none" stroke="currentColor" stroke-width="1.3" />',
      pin(8.4, 10.6, 1.55, gender),
      pin(15.6, 10.6, 1.55, gender),
      pin(12, 16, 1.55, gender),
    ].join(''),

  'xlr-5': ({ gender }) =>
    [
      '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.5" />',
      '<path d="M10.4 3.1 V4.9 H13.6 V3.1" fill="none" stroke="currentColor" stroke-width="1.3" />',
      pin(7.4, 10.4, 1.2, gender, 1.15),
      pin(8.8, 14.9, 1.2, gender, 1.15),
      pin(12, 17, 1.2, gender, 1.15),
      pin(15.2, 14.9, 1.2, gender, 1.15),
      pin(16.6, 10.4, 1.2, gender, 1.15),
    ].join(''),

  'xlr-combo': () =>
    [
      '<circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="1.5" />',
      '<path d="M10.5 2.9 V4.6 H13.5 V2.9" fill="none" stroke="currentColor" stroke-width="1.25" />',
      '<circle cx="12" cy="12.4" r="2.7" fill="none" stroke="currentColor" stroke-width="1.45" />',
      pin(7.4, 9.2, 1.25, 'female', 1.2),
      pin(16.6, 9.2, 1.25, 'female', 1.2),
      pin(12, 17.8, 1.25, 'female', 1.2),
    ].join(''),

  ta3: ({ gender }) =>
    [
      '<circle cx="12" cy="12" r="7.2" fill="none" stroke="currentColor" stroke-width="1.5" />',
      '<line x1="12" y1="3.4" x2="12" y2="5.1" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />',
      pin(9.3, 10.8, 1.25, gender, 1.15),
      pin(14.7, 10.8, 1.25, gender, 1.15),
      pin(12, 15.1, 1.25, gender, 1.15),
    ].join(''),

  ta4: ({ gender }) =>
    [
      '<circle cx="12" cy="12" r="7.2" fill="none" stroke="currentColor" stroke-width="1.5" />',
      '<line x1="12" y1="3.4" x2="12" y2="5.1" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />',
      pin(9.5, 9.8, 1.15, gender, 1.1),
      pin(14.5, 9.8, 1.15, gender, 1.1),
      pin(9.5, 14.5, 1.15, gender, 1.1),
      pin(14.5, 14.5, 1.15, gender, 1.1),
    ].join(''),

  'lemo-3': ({ gender }) =>
    [
      '<circle cx="12" cy="12" r="8.8" fill="none" stroke="currentColor" stroke-width="1.4" />',
      '<circle cx="12" cy="12" r="6.3" fill="none" stroke="currentColor" stroke-width="1.15" />',
      '<circle cx="12" cy="4.4" r="0.9" fill="currentColor" />',
      pin(9.7, 11, 1.15, gender, 1.1),
      pin(14.3, 11, 1.15, gender, 1.1),
      pin(12, 14.8, 1.15, gender, 1.1),
    ].join(''),

  'phone-ts-6.35': ({ gender }) =>
    gender === 'male' ? buildPhonePlug('ts-6.35') : buildPhoneJack('ts-6.35'),
  'phone-trs-6.35': ({ gender }) =>
    gender === 'male' ? buildPhonePlug('trs-6.35') : buildPhoneJack('trs-6.35'),
  'phone-trs-3.5': ({ gender }) =>
    gender === 'male' ? buildPhonePlug('trs-3.5') : buildPhoneJack('trs-3.5'),
  'phone-trs-3.5-lock': ({ gender }) =>
    gender === 'male' ? buildPhonePlug('trs-3.5-lock') : buildPhoneJack('trs-3.5-lock'),

  rca: ({ gender }) =>
    gender === 'male'
      ? [
          '<circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-dasharray="10.2 3" stroke-dashoffset="1.5" />',
          '<circle cx="12" cy="12" r="2.9" fill="currentColor" />',
        ].join('')
      : [
          '<circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" stroke-width="1.5" />',
          '<circle cx="12" cy="12" r="5.5" fill="none" stroke="currentColor" stroke-width="1.15" />',
          '<circle cx="12" cy="12" r="2.4" fill="none" stroke="currentColor" stroke-width="1.4" />',
        ].join(''),

  'speakon-nl4': ({ gender }) =>
    [
      '<circle cx="12" cy="12" r="9.1" fill="none" stroke="currentColor" stroke-width="1.5" />',
      '<path d="M10.4 3 V5.3 H13.6 V3" fill="none" stroke="currentColor" stroke-width="1.35" />',
      '<circle cx="12" cy="12" r="2.6" fill="none" stroke="currentColor" stroke-width="1.25" />',
      pin(8.1, 8.6, 1.25, gender, 1.15),
      pin(15.9, 8.6, 1.25, gender, 1.15),
      pin(8.1, 15.6, 1.25, gender, 1.15),
      pin(15.9, 15.6, 1.25, gender, 1.15),
    ].join(''),

  'speakon-nl2': ({ gender }) =>
    [
      '<circle cx="12" cy="12" r="9.1" fill="none" stroke="currentColor" stroke-width="1.5" />',
      '<path d="M10.4 3 V5.3 H13.6 V3" fill="none" stroke="currentColor" stroke-width="1.35" />',
      '<circle cx="12" cy="12" r="2.6" fill="none" stroke="currentColor" stroke-width="1.25" />',
      pin(7.3, 12, 1.45, gender, 1.25),
      pin(16.7, 12, 1.45, gender, 1.25),
    ].join(''),

  rj45: ({ gender }) =>
    [
      '<path d="M8.6 4.2 H15.4 V7.2 H19.2 V19 H4.8 V7.2 H8.6 Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />',
      gender === 'male'
        ? '<rect x="7.4" y="13.8" width="9.2" height="3.2" rx="0.5" fill="currentColor" />'
        : '<line x1="8" y1="15.8" x2="8" y2="18.6" stroke="currentColor" stroke-width="1.3" /><line x1="10.7" y1="15.8" x2="10.7" y2="18.6" stroke="currentColor" stroke-width="1.3" /><line x1="13.3" y1="15.8" x2="13.3" y2="18.6" stroke="currentColor" stroke-width="1.3" /><line x1="16" y1="15.8" x2="16" y2="18.6" stroke="currentColor" stroke-width="1.3" />',
    ].join(''),

  ethercon: ({ gender }) =>
    [
      '<circle cx="12" cy="12" r="9.4" fill="none" stroke="currentColor" stroke-width="1.5" />',
      '<path d="M10.5 2.7 V4.3 H13.5 V2.7" fill="none" stroke="currentColor" stroke-width="1.2" />',
      '<path d="M9.8 6.8 H14.2 V8.8 H16.8 V16.8 H7.2 V8.8 H9.8 Z" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round" />',
      gender === 'male'
        ? '<rect x="9" y="13.4" width="6" height="2.2" rx="0.4" fill="currentColor" />'
        : '<line x1="9.5" y1="14.6" x2="9.5" y2="16.5" stroke="currentColor" stroke-width="1.15" /><line x1="12" y1="14.6" x2="12" y2="16.5" stroke="currentColor" stroke-width="1.15" /><line x1="14.5" y1="14.6" x2="14.5" y2="16.5" stroke="currentColor" stroke-width="1.15" />',
    ].join(''),

  toslink: ({ gender }) =>
    [
      '<path d="M5.5 5.2 H18.5 V10.2 H19.8 V13.2 H18.5 V15.6 L15.6 18.8 H8.4 L5.5 15.6 V13.2 H4.2 V10.2 H5.5 Z" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" />',
      pin(12, 12, 2.2, gender, 1.35),
    ].join(''),

  'sc-duplex': ({ gender }) =>
    [
      '<rect x="3.2" y="6.8" width="17.6" height="10.4" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.5" />',
      '<line x1="12" y1="6.8" x2="12" y2="17.2" stroke="currentColor" stroke-width="1.35" />',
      pin(7.6, 12, 1.85, gender, 1.3),
      pin(16.4, 12, 1.85, gender, 1.3),
    ].join(''),

  'opticalcon-duo': ({ gender }) =>
    [
      '<circle cx="12" cy="12" r="9.4" fill="none" stroke="currentColor" stroke-width="1.5" />',
      '<path d="M10.5 2.7 V4.3 H13.5 V2.7" fill="none" stroke="currentColor" stroke-width="1.2" />',
      '<rect x="6" y="8.8" width="12" height="6.4" rx="1.8" fill="none" stroke="currentColor" stroke-width="1.25" />',
      pin(9.1, 12, 1.55, gender, 1.25),
      pin(14.9, 12, 1.55, gender, 1.25),
    ].join(''),

  bnc: ({ gender }) =>
    [
      '<circle cx="12" cy="12" r="7.2" fill="none" stroke="currentColor" stroke-width="1.5" />',
      '<line x1="2.4" y1="12" x2="4.8" y2="12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />',
      '<line x1="19.2" y1="12" x2="21.6" y2="12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />',
      '<circle cx="12" cy="12" r="4.3" fill="none" stroke="currentColor" stroke-width="1.1" />',
      pin(12, 12, 1.75, gender, 1.3),
    ].join(''),

  sma: ({ gender }) =>
    [
      `<path d="${HEX_LARGE}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />`,
      '<circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="1.15" />',
      pin(12, 12, 1.65, gender, 1.3),
    ].join(''),

  'din-5': ({ gender }) =>
    [
      '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.5" />',
      '<path d="M10.4 20.9 V19.1 H13.6 V20.9" fill="none" stroke="currentColor" stroke-width="1.3" />',
      pin(6.5, 13.3, 1.15, gender, 1.1),
      pin(8.1, 8.8, 1.15, gender, 1.1),
      pin(12, 7.1, 1.15, gender, 1.1),
      pin(15.9, 8.8, 1.15, gender, 1.1),
      pin(17.5, 13.3, 1.15, gender, 1.1),
    ].join(''),

  'iec-c13-c14': ({ gender }) =>
    [
      '<path d="M6.8 5.2 H17.2 L20.4 8.6 V18.6 H3.6 V8.6 Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />',
      blade(11, 7.6, 2, 3.8, gender),
      blade(6.8, 12.2, 2, 4, gender),
      blade(15.2, 12.2, 2, 4, gender),
    ].join(''),

  'nema-5-15': ({ gender }) =>
    [
      `<path d="${NEMA_DUPLEX_FACE}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />`,
      blade(7.8, 6.8, 1.9, 5.2, gender),
      blade(14.3, 6.8, 1.9, 5.2, gender),
      gender === 'male'
        ? '<path d="M10.4 16.8 V15.4 A1.6 1.6 0 0 1 13.6 15.4 V16.8 Z" fill="currentColor" />'
        : '<path d="M10.3 17.2 V15.5 A1.7 1.7 0 0 1 13.7 15.5 V17.2 Z" fill="none" stroke="currentColor" stroke-width="1.25" />',
    ].join(''),

  'nema-5-20': ({ gender }) =>
    [
      `<path d="${NEMA_DUPLEX_FACE}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />`,
      gender === 'male'
        ? '<path d="M6.2 9.4 H9.5 M8.5 7 V11.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />'
        : '<path d="M5.8 9.4 H9.4 M8.4 6.9 V11.9" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" />',
      blade(14.5, 6.9, 1.8, 5, gender),
      gender === 'male'
        ? '<path d="M10.4 16.8 V15.4 A1.6 1.6 0 0 1 13.6 15.4 V16.8 Z" fill="currentColor" />'
        : '<path d="M10.3 17.2 V15.5 A1.7 1.7 0 0 1 13.7 15.5 V17.2 Z" fill="none" stroke="currentColor" stroke-width="1.25" />',
    ].join(''),

  'nema-l5-20': ({ gender }) => {
    const sw = gender === 'male' ? '2.1' : '1.45';
    return [
      '<circle cx="12" cy="12" r="9.1" fill="none" stroke="currentColor" stroke-width="1.5" />',
      `<path d="M7.5 8.5 A5.6 5.6 0 0 1 14.5 6.8" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" />`,
      `<path d="M17.2 10.2 A5.6 5.6 0 0 1 14.8 16.8" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" />`,
      `<path d="M10.2 17.3 A5.6 5.6 0 0 1 6.6 12.2 L8.3 12.2" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" />`,
    ].join('');
  },

  schuko: ({ gender }) =>
    [
      '<circle cx="12" cy="12" r="9.1" fill="none" stroke="currentColor" stroke-width="1.5" />',
      '<path d="M10.5 3.1 V5.6 H13.5 V3.1" fill="none" stroke="currentColor" stroke-width="1.35" />',
      '<path d="M10.5 20.9 V18.4 H13.5 V20.9" fill="none" stroke="currentColor" stroke-width="1.35" />',
      pin(8, 12, 1.85, gender, 1.35),
      pin(16, 12, 1.85, gender, 1.35),
    ].join(''),

  'powercon-blue': ({ gender, monochrome }) => buildPowerconRound('blue', gender, monochrome),
  'powercon-grey': ({ gender, monochrome }) => buildPowerconRound('grey', gender, monochrome),
  'powercon-true1': ({ gender, monochrome }) => buildPowerconTrue1(gender, monochrome),

  'dc-barrel': ({ gender }) =>
    [
      '<circle cx="12" cy="12" r="7.8" fill="none" stroke="currentColor" stroke-width="1.8" />',
      '<circle cx="12" cy="12" r="4.8" fill="none" stroke="currentColor" stroke-width="1.2" />',
      pin(12, 12, 1.8, gender, 1.3),
    ].join(''),

  'dc-barrel-lock': ({ gender }) =>
    [
      '<circle cx="12" cy="12" r="7.4" fill="none" stroke="currentColor" stroke-width="1.6" />',
      '<line x1="12" y1="2.4" x2="12" y2="4.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />',
      '<line x1="12" y1="19.6" x2="12" y2="21.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />',
      '<line x1="2.4" y1="12" x2="4.4" y2="12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />',
      '<line x1="19.6" y1="12" x2="21.6" y2="12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />',
      '<circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="1.15" />',
      pin(12, 12, 1.7, gender, 1.3),
    ].join(''),

  'hirose-4': ({ gender }) =>
    [
      '<circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" stroke-width="1.5" />',
      '<path d="M19.2 10.6 H20.8 V13.4 H19.2" fill="none" stroke="currentColor" stroke-width="1.3" />',
      pin(9.3, 9.3, 1.35, gender, 1.2),
      pin(14.7, 9.3, 1.35, gender, 1.2),
      pin(9.3, 14.7, 1.35, gender, 1.2),
      pin(14.7, 14.7, 1.35, gender, 1.2),
    ].join(''),

  'usb-a': ({ gender }) =>
    [
      '<rect x="3" y="7.4" width="18" height="9.2" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.5" />',
      gender === 'male'
        ? '<rect x="5.4" y="9.4" width="13.2" height="2.8" rx="0.4" fill="currentColor" />'
        : '<rect x="5.4" y="9.4" width="13.2" height="2.6" rx="0.4" fill="none" stroke="currentColor" stroke-width="1.25" />',
    ].join(''),

  'usb-b': ({ gender }) =>
    [
      '<path d="M7.6 4.6 H16.4 L19.4 7.6 V19.4 H4.6 V7.6 Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />',
      gender === 'male'
        ? '<rect x="8.6" y="9.8" width="6.8" height="5.4" rx="0.6" fill="currentColor" />'
        : '<rect x="8.6" y="9.8" width="6.8" height="5.4" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.35" />',
    ].join(''),

  'usb-mini': ({ gender }) =>
    [
      '<path d="M4.2 8.2 H19.8 V12 L17.6 13.8 V16.2 H6.4 V13.8 L4.2 12 Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />',
      gender === 'male'
        ? '<rect x="7.8" y="10.8" width="8.4" height="2.2" rx="0.4" fill="currentColor" />'
        : '<line x1="7.8" y1="11.8" x2="16.2" y2="11.8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />',
    ].join(''),

  'usb-micro': ({ gender }) =>
    [
      '<path d="M4.2 9.4 H19.8 V12.4 L17.4 15 H6.6 L4.2 12.4 Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />',
      gender === 'male'
        ? '<rect x="7.8" y="11.2" width="8.4" height="1.8" rx="0.3" fill="currentColor" />'
        : '<line x1="7.8" y1="12" x2="16.2" y2="12" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />',
    ].join(''),

  'usb-c': ({ gender }) =>
    [
      '<rect x="3.4" y="8" width="17.2" height="8" rx="4" fill="none" stroke="currentColor" stroke-width="1.5" />',
      gender === 'male'
        ? '<rect x="6.8" y="10.9" width="10.4" height="2.2" rx="1.1" fill="currentColor" />'
        : '<line x1="7" y1="12" x2="17" y2="12" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />',
    ].join(''),

  hdmi: ({ gender }) =>
    [
      '<path d="M3 8.2 H21 V13.2 L18.2 16 H5.8 L3 13.2 Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />',
      gender === 'male'
        ? '<rect x="6.2" y="10.9" width="11.6" height="2.2" rx="0.4" fill="currentColor" />'
        : '<line x1="6.4" y1="12" x2="17.6" y2="12" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />',
    ].join(''),

  'hdmi-mini': ({ gender }) =>
    [
      '<path d="M5 8.6 H19 V13 L16.8 15.4 H7.2 L5 13 Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />',
      gender === 'male'
        ? '<rect x="7.8" y="11.1" width="8.4" height="1.9" rx="0.3" fill="currentColor" />'
        : '<line x1="8" y1="12" x2="16" y2="12" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" />',
    ].join(''),

  'hdmi-micro': ({ gender }) =>
    [
      '<path d="M6.8 9.2 H17.2 V12.8 L15.4 14.8 H8.6 L6.8 12.8 Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />',
      gender === 'male'
        ? '<rect x="9" y="11.3" width="6" height="1.6" rx="0.3" fill="currentColor" />'
        : '<line x1="9.2" y1="12" x2="14.8" y2="12" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />',
    ].join(''),

  generic: ({ gender }) =>
    [
      '<circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" stroke-width="1.5" />',
      '<circle cx="12" cy="12" r="4.8" fill="none" stroke="currentColor" stroke-width="1.15" stroke-dasharray="2.4 2.2" />',
      pin(12, 12, 2.2, gender, 1.4),
    ].join(''),
};

/** Builds the inner SVG element markup (`viewBox="0 0 24 24"`) for one archetype. */
export function buildConnectorGlyphInnerMarkup(
  archetype: ConnectorIconArchetype,
  options: ConnectorGlyphBuildOptions,
): string {
  return GLYPH_BUILDERS[archetype](options);
}
