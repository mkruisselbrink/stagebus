// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * IndexedDB `readwrite` transaction opening and promise wrappers with strict error propagation.
 */

import { toStoragePersistenceError } from './errors.js';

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
