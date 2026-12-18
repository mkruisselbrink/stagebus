// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared key-path, in-memory map, and IndexedDB transaction promise utilities.
 */

import { toStoragePersistenceError } from './errors.js';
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

/** Opens a `readwrite` transaction preferring `durability: 'strict'` when supported. */
export function openReadwriteTx(
  db: IDBDatabase,
  storeNames: string | readonly string[],
): IDBTransaction {
  const target = typeof storeNames === 'string' ? storeNames : [...storeNames];
  try {
    return db.transaction(target, 'readwrite', { durability: 'strict' });
  } catch {
    return db.transaction(target, 'readwrite');
  }
}

/** Awaits completion of a write transaction, rejecting with {@link StoragePersistenceError} on error or abort. */
export function awaitWriteTx(tx: IDBTransaction, context: string): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const fail = (reason: unknown, fallback: string) => {
      if (settled) return;
      settled = true;
      reject(toStoragePersistenceError(reason, fallback));
    };
    tx.oncomplete = done;
    tx.onerror = () => fail(tx.error, `IndexedDB ${context} failed`);
    tx.onabort = () => fail(tx.error, `IndexedDB ${context} aborted`);
  });
}

/** Awaits completion of a read request within `tx` and maps its result. */
export function awaitReadRequest<T>(
  tx: IDBTransaction,
  req: IDBRequest<T>,
  context: string,
  mapResult: (raw: T) => T,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const fail = (reason: unknown, fallback: string) => {
      if (settled) return;
      settled = true;
      reject(toStoragePersistenceError(reason, fallback));
    };
    req.onsuccess = () => {
      if (settled) return;
      settled = true;
      resolve(mapResult(req.result));
    };
    req.onerror = () => fail(req.error ?? tx.error, `IndexedDB ${context} failed`);
    tx.onerror = () => fail(tx.error ?? req.error, `IndexedDB ${context} failed`);
    tx.onabort = () => fail(tx.error ?? req.error, `IndexedDB ${context} aborted`);
  });
}
