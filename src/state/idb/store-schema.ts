// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared IndexedDB and in-memory store key-path schema and record key resolution helpers.
 */

import type { IdbStoreConfig } from './types.js';

/** Builds a store-name to key-path lookup map from store definitions. */
export function buildStoreKeyPathMap(
  entries: readonly (string | IdbStoreConfig)[],
  defaultKeyPath: string | null,
): Map<string, string | null> {
  const storeKeyPaths = new Map<string, string | null>();
  for (const entry of entries) {
    if (typeof entry === 'string') {
      storeKeyPaths.set(entry, defaultKeyPath);
    } else {
      const kp = entry.keyPath !== undefined ? entry.keyPath : defaultKeyPath;
      storeKeyPaths.set(entry.name, kp);
    }
  }
  return storeKeyPaths;
}

/** Resolves the configured key path for `storeName`, falling back to `defaultKeyPath`. */
export function resolveStoreKeyPath(
  storeKeyPaths: ReadonlyMap<string, string | null>,
  defaultKeyPath: string | null,
  storeName: string,
): string | null {
  return storeKeyPaths.has(storeName) ? storeKeyPaths.get(storeName)! : defaultKeyPath;
}

/** Returns (creating if absent) the volatile in-memory map backing `storeName`. */
export function getOrCreateMemoryMap(
  memoryStores: Map<string, Map<string, unknown>>,
  storeName: string,
): Map<string, unknown> {
  let map = memoryStores.get(storeName);
  if (!map) {
    map = new Map();
    memoryStores.set(storeName, map);
  }
  return map;
}

/** Resolves the storage key for `record` using `explicitKey` or the store's `keyPath`. */
export function resolveRecordKey(
  record: unknown,
  keyPath: string | null,
  explicitKey?: string,
): string {
  if (explicitKey !== undefined) {
    return explicitKey;
  }
  if (keyPath !== null) {
    return String((record as Record<string, unknown>)[keyPath] ?? '');
  }
  return '';
}
