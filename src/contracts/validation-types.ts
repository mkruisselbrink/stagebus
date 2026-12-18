// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared runtime validation result types and zero-dependency primitive guards
 * used across `wss` and `patch-manifest` contract validators.
 */

/** Single structured validation diagnostic identifying the failing field path. */
export interface ValidationIssue {
  readonly path: string;
  readonly message: string;
}

/** Discriminated validation outcome returned by contract validators. */
export type ValidationResult<T> =
  | { readonly valid: true; readonly value: T; readonly issues: readonly [] }
  | { readonly valid: false; readonly issues: readonly ValidationIssue[] };

/** Alias for {@link ValidationIssue}. */
export type ContractValidationError = ValidationIssue;

/** Alias for {@link ValidationResult}. */
export type ContractValidationResult<T> = ValidationResult<T>;

/** Returns `true` when `value` is a non-null plain object (not an array). */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Returns `true` when `value` is a finite number. */
export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Returns `true` when `value` is a string containing non-whitespace characters. */
export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** Returns `true` when `value` is an array of finite numbers. */
export function isFiniteNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((item) => isFiniteNumber(item));
}

/** Returns `true` when `value` is a positive integer (`>= 1`). */
export function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

/** Returns `true` when `value` is a non-empty parseable ISO-8601 timestamp string. */
export function isValidIsoTimestamp(value: unknown): value is string {
  if (!isNonEmptyString(value)) return false;
  return !Number.isNaN(Date.parse(value));
}
