// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure zero-DOM origin normalization and allowlist validation helpers for `stagebus/embed`.
 */

/** Default production host origins permitted to embed SoundTools guest applications. */
export const DEFAULT_EMBED_PRODUCTION_ORIGINS: readonly string[] = [
  'https://manifest.mkrsound.com',
];

/**
 * Parses and normalizes an HTTP/HTTPS origin string (e.g. `'https://manifest.mkrsound.com/'`
 * -> `'https://manifest.mkrsound.com'`). Returns `null` for opaque `'null'` origins,
 * non-HTTP(S) schemes, or malformed URLs.
 */
export function normalizeEmbedOrigin(rawOrigin: string): string | null {
  const trimmed = rawOrigin.trim();
  if (!trimmed || trimmed === 'null') return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.origin || parsed.origin === 'null') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Returns `true` when `rawOrigin` resolves to a loopback HTTP/HTTPS origin
 * (`localhost`, `127.0.0.1`, or `[::1]`).
 */
export function isLocalhostOrigin(rawOrigin: string): boolean {
  const normalized = normalizeEmbedOrigin(rawOrigin);
  if (!normalized) return false;
  try {
    const parsed = new URL(normalized);
    const host = parsed.hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
  } catch {
    return false;
  }
}

/**
 * Validates whether `origin` is permitted to communicate over the embed bridge.
 * Localhost origins are accepted only when `allowLocalhost` is explicitly `true`.
 */
export function isEmbedOriginAllowed(
  origin: string,
  allowlist: readonly string[] = DEFAULT_EMBED_PRODUCTION_ORIGINS,
  allowLocalhost = false,
): boolean {
  const normalized = normalizeEmbedOrigin(origin);
  if (!normalized) return false;
  if (allowLocalhost && isLocalhostOrigin(normalized)) {
    return true;
  }
  for (const allowedEntry of allowlist) {
    const normalizedAllowed = normalizeEmbedOrigin(allowedEntry);
    if (normalizedAllowed && normalizedAllowed === normalized) {
      return true;
    }
  }
  return false;
}
