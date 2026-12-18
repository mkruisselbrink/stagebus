// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * URL- and filename-safe lowercase slug normalization helpers (`slugify`, `slugifyFilename`).
 */

/**
 * Converts an arbitrary display string into a lowercase ASCII hyphen-separated slug.
 * Strips diacritics, collapses non-alphanumeric runs to `-`, and trims leading/trailing hyphens.
 * Returns `fallback` (default `''`) when the input contains no alphanumeric characters.
 */
export function slugify(input: string, fallback = ''): string {
  const slug = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback;
}

/**
 * Normalizes a user-authored trace or project title into a clean kebab-case file slug.
 * Delegates to {@link slugify} with a default fallback of `'export'`.
 */
export function slugifyFilename(name: string, fallback = 'export'): string {
  return slugify(name, fallback);
}
