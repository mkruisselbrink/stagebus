// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Canonical UTC ISO-8601 timestamp normalization helper (`normalizeInstant`).
 */

/**
 * Normalizes a `Date` or date/timestamp string into a canonical UTC ISO-8601 string
 * (`YYYY-MM-DDTHH:MM:SS.sssZ`). Throws an `Error` if the input cannot be parsed as a valid date.
 */
export function normalizeInstant(input: string | Date): string {
  if (typeof input === 'string' && input.trim().length === 0) {
    throw new Error('Invalid ISO timestamp: empty string.');
  }
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid ISO timestamp: "${String(input)}"`);
  }
  return date.toISOString();
}
