// Copyright (C) 2026 WebSoundTools Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure URL query string parsing, formatting, and browser history synchronization helpers.
 */

/** Parses a URL search string (with or without a leading `?`) into `URLSearchParams`. */
export function parseSearchParams(search: string): URLSearchParams {
  return new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
}

/** Formats `URLSearchParams` as a `?`-prefixed query string, or an empty string if empty. */
export function formatQueryString(params: URLSearchParams): string {
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

/** Synchronizes `window.location.search` via `history.pushState` or `history.replaceState` when changed. */
export function syncBrowserQueryString(
  queryString: string,
  mode: 'push' | 'replace' = 'replace',
): void {
  if (typeof window === 'undefined' || !window.history || !window.location) {
    return;
  }
  const normalized =
    queryString.length > 0 && !queryString.startsWith('?') ? `?${queryString}` : queryString;
  const currentSearch = window.location.search || '';
  if (normalized === currentSearch) {
    return;
  }
  const nextUrl = `${window.location.pathname}${normalized}${window.location.hash || ''}`;
  if (mode === 'push') {
    window.history.pushState(null, '', nextUrl);
  } else {
    window.history.replaceState(null, '', nextUrl);
  }
}
