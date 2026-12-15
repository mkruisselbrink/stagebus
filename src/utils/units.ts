// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Metric and imperial length and mass conversion helpers.
 */

/** Exact international foot in meters (`1 ft = 0.3048 m`). */
export const METERS_PER_FOOT = 0.3048;

/** Exact international avoirdupois pound in kilograms (`1 lb = 0.45359237 kg`). */
export const KILOGRAMS_PER_POUND = 0.45359237;

/** Converts a length in feet to meters. */
export function feetToMeters(feet: number): number {
  return feet * METERS_PER_FOOT;
}

/** Converts a length in meters to feet. */
export function metersToFeet(meters: number): number {
  return meters / METERS_PER_FOOT;
}

/** Converts a mass in pounds to kilograms. */
export function poundsToKilograms(pounds: number): number {
  return pounds * KILOGRAMS_PER_POUND;
}

/** Converts a mass in kilograms to pounds. */
export function kilogramsToPounds(kilograms: number): number {
  return kilograms / KILOGRAMS_PER_POUND;
}
