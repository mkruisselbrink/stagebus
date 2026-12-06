// Copyright (C) 2026 WebSoundTools Contributors
// SPDX-License-Identifier: MIT

/**
 * Safe `localStorage` JSON read, write, and removal helpers for workspace autosave state.
 */

/** Minimal synchronous key-value storage interface compatible with `window.localStorage`. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Resolves the explicit storage override or falls back to `localStorage` when accessible. */
export function resolveDefaultLocalStorage(
  storage?: Partial<StorageLike> | null,
): Partial<StorageLike> | null {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** Reads and JSON-parses `storageKey` from storage, returning `null` if missing or invalid. */
export function readStorageJson<T>(
  storageKey: string,
  storage?: Pick<StorageLike, 'getItem'> | null,
): T | null {
  const target = resolveDefaultLocalStorage(storage);
  if (!target || typeof target.getItem !== 'function') return null;
  try {
    const raw = target.getItem(storageKey);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** Serializes `value` as JSON and writes it to `storageKey`, returning whether the write succeeded. */
export function writeStorageJson(
  storageKey: string,
  value: unknown,
  storage?: Pick<StorageLike, 'setItem'> | null,
): boolean {
  const target = resolveDefaultLocalStorage(storage);
  if (!target || typeof target.setItem !== 'function') return false;
  try {
    target.setItem(storageKey, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Removes `storageKey` from storage, ignoring restricted-context errors. */
export function removeStorageKey(
  storageKey: string,
  storage?: Pick<StorageLike, 'removeItem'> | null,
): void {
  const target = resolveDefaultLocalStorage(storage);
  if (!target || typeof target.removeItem !== 'function') return;
  try {
    target.removeItem(storageKey);
  } catch {
    // Ignore storage removal errors
  }
}
