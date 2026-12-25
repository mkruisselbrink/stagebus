// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * IndexedDB multi-store persistence repository with inline/out-of-line key support,
 * strict durability/error propagation, and in-memory / no-op fallbacks.
 */

import { StoragePersistenceError, toStoragePersistenceError } from './errors.js';
import {
  buildStoreKeyPathMap,
  getOrCreateMemoryMap,
  resolveRecordKey,
  resolveStoreKeyPath,
} from './store-schema.js';
import { awaitReadRequest, awaitWriteTx, openReadwriteTx } from './tx-promises.js';
import type {
  IdbDatabaseLike,
  IdbFactoryLike,
  IdbRepositoryConfig,
  IdbStoreConfig,
  SnapshotRepository,
} from './types.js';

/**
 * Multi-store `IndexedDB` CRUD wrapper with automatic environment detection,
 * inline or out-of-line key support, strict transaction durability, abort/blocked
 * handling, and configurable in-memory / no-op / error fallback modes.
 */
export class IdbRepository implements SnapshotRepository {
  public readonly dbName: string;
  public readonly dbVersion: number;
  public readonly storeNames: readonly string[];
  private readonly defaultKeyPath: string | null;
  private readonly storeKeyPaths: Map<string, string | null>;
  private readonly fallbackMode: 'memory' | 'noop' | 'error';
  private readonly strictErrors: boolean;
  private readonly hasCustomFactory: boolean;
  private readonly customFactory: IDBFactory | IdbFactoryLike | null | undefined;
  private readonly migrateHook?: (
    db: IDBDatabase | IdbDatabaseLike,
    oldVersion: number,
    newVersion: number | null,
  ) => void;
  private readonly onUpgradeHook?: (
    db: IDBDatabase | IdbDatabaseLike,
    oldVersion: number,
    transaction: IDBTransaction | null,
  ) => void;
  private readonly onBlockedHook?: () => void;
  private readonly onErrorHook?: (error: StoragePersistenceError) => void;

  private cachedDbPromise: Promise<IDBDatabase | null> | null = null;
  private resolvedDb: IDBDatabase | null = null;
  private cachedIndexedDbRef: IDBFactory | IdbFactoryLike | undefined = undefined;
  private usingMemoryFallbackFlag = false;
  private readonly memoryStores = new Map<string, Map<string, unknown>>();

  constructor(config: IdbRepositoryConfig) {
    this.dbName = config.dbName;
    this.dbVersion = config.dbVersion;
    this.defaultKeyPath = config.keyPath !== undefined ? config.keyPath : 'id';
    this.fallbackMode = config.fallbackMode ?? 'memory';
    this.strictErrors = Boolean(config.strictErrors || this.fallbackMode === 'error');
    this.hasCustomFactory = Object.prototype.hasOwnProperty.call(config, 'indexedDbFactory');
    this.customFactory = config.indexedDbFactory;
    this.migrateHook = config.migrate;
    this.onUpgradeHook = config.onUpgrade;
    this.onBlockedHook = config.onBlocked;
    this.onErrorHook = config.onError;

    const entries: readonly (string | IdbStoreConfig)[] = config.stores ?? config.storeNames ?? [];
    this.storeKeyPaths = buildStoreKeyPathMap(entries, this.defaultKeyPath);
    this.storeNames = Array.from(this.storeKeyPaths.keys());
  }

  /** `true` when this repository is currently operating in volatile in-memory fallback mode. */
  public get isUsingMemoryFallback(): boolean {
    if (this.fallbackMode !== 'memory') {
      return false;
    }
    if (this.getReadyDbSync()) {
      return false;
    }
    return this.usingMemoryFallbackFlag || !this.resolveIndexedDbFactory();
  }

  private resolveIndexedDbFactory(): IDBFactory | IdbFactoryLike | undefined {
    if (this.hasCustomFactory) {
      return this.customFactory ?? undefined;
    }
    return typeof indexedDB !== 'undefined' ? indexedDB : undefined;
  }

  private getStoreKeyPath(storeName: string): string | null {
    return resolveStoreKeyPath(this.storeKeyPaths, this.defaultKeyPath, storeName);
  }

  private getMemoryMap(storeName: string): Map<string, unknown> {
    return getOrCreateMemoryMap(this.memoryStores, storeName);
  }

  private handleOperationError(cause: unknown, fallbackMessage: string): void {
    const err = toStoragePersistenceError(cause, fallbackMessage);
    this.onErrorHook?.(err);
    if (this.strictErrors) {
      throw err;
    }
  }

  private openDatabase(): Promise<IDBDatabase | null> {
    const currentIdb = this.resolveIndexedDbFactory();
    if (!currentIdb) {
      this.cachedDbPromise = null;
      this.resolvedDb = null;
      this.cachedIndexedDbRef = undefined;
      if (this.fallbackMode === 'memory') {
        this.usingMemoryFallbackFlag = true;
      }
      if (this.fallbackMode === 'error') {
        const err = new StoragePersistenceError(
          `IndexedDB is unavailable while opening "${this.dbName}"`,
        );
        this.onErrorHook?.(err);
        return Promise.reject(err);
      }
      return Promise.resolve(null);
    }
    if (this.cachedDbPromise && this.cachedIndexedDbRef === currentIdb) {
      return this.cachedDbPromise;
    }

    this.resolvedDb = null;
    this.cachedIndexedDbRef = currentIdb;
    const promise = new Promise<IDBDatabase | null>((resolve, reject) => {
      let settled = false;
      const clearIfCurrent = () => {
        if (this.cachedDbPromise === promise) {
          this.cachedDbPromise = null;
          this.resolvedDb = null;
        }
      };
      const failOpen = (err: StoragePersistenceError) => {
        if (settled) return;
        settled = true;
        clearIfCurrent();
        this.onErrorHook?.(err);
        if (this.fallbackMode === 'error') {
          reject(err);
        } else {
          if (this.fallbackMode === 'memory') {
            this.usingMemoryFallbackFlag = true;
          }
          resolve(null);
        }
      };

      try {
        const req = currentIdb.open(this.dbName, this.dbVersion);
        req.onupgradeneeded = (ev) => {
          try {
            const db = req.result;
            for (const storeName of this.storeNames) {
              if (!db.objectStoreNames.contains(storeName)) {
                const kp = this.getStoreKeyPath(storeName);
                if (kp !== null) {
                  db.createObjectStore(storeName, { keyPath: kp });
                } else {
                  db.createObjectStore(storeName);
                }
              }
            }
            const versionEv = ev as
              | {
                  readonly oldVersion?: number;
                  readonly newVersion?: number | null;
                  readonly target?: { readonly transaction?: IDBTransaction | null } | null;
                }
              | undefined;
            const oldVersion = typeof versionEv?.oldVersion === 'number' ? versionEv.oldVersion : 0;
            const newVersion =
              versionEv && 'newVersion' in versionEv
                ? (versionEv.newVersion ?? null)
                : this.dbVersion;
            const transaction = versionEv?.target?.transaction ?? req.transaction ?? null;
            this.migrateHook?.(db, oldVersion, newVersion);
            this.onUpgradeHook?.(db, oldVersion, transaction);
          } catch (err) {
            try {
              req.transaction?.abort();
            } catch {
              // Ignore abort errors when transaction is already inactive
            }
            failOpen(
              toStoragePersistenceError(err, `Failed to upgrade IndexedDB "${this.dbName}"`),
            );
          }
        };
        req.onsuccess = () => {
          if (settled) return;
          settled = true;
          const db = req.result;
          this.resolvedDb = db;
          this.usingMemoryFallbackFlag = false;
          db.onclose = () => {
            clearIfCurrent();
          };
          db.onversionchange = () => {
            db.close();
            clearIfCurrent();
          };
          resolve(db);
        };
        req.onblocked = () => {
          clearIfCurrent();
          this.onBlockedHook?.();
          failOpen(
            new StoragePersistenceError(
              `IndexedDB open request for "${this.dbName}" was blocked by another connection`,
            ),
          );
        };
        req.onerror = () => {
          failOpen(
            toStoragePersistenceError(req.error, `Failed to open IndexedDB "${this.dbName}"`),
          );
        };
      } catch (raw) {
        failOpen(toStoragePersistenceError(raw, `Failed to open IndexedDB "${this.dbName}"`));
      }
    });

    this.cachedDbPromise = promise;
    return promise;
  }

  private getReadyDbSync(): IDBDatabase | null {
    const currentIdb = this.resolveIndexedDbFactory();
    if (currentIdb && this.resolvedDb && this.cachedIndexedDbRef === currentIdb) {
      return this.resolvedDb;
    }
    return null;
  }

  /**
   * Inserts or updates a single record in `storeName`.
   * Pass `explicitKey` when writing to an out-of-line key store (`keyPath: null`).
   */
  public async put<T>(storeName: string, record: T, explicitKey?: string): Promise<void> {
    const db = this.getReadyDbSync() ?? (await this.openDatabase());
    if (!db) {
      if (this.fallbackMode === 'memory') {
        const kp = this.getStoreKeyPath(storeName);
        this.getMemoryMap(storeName).set(resolveRecordKey(record, kp, explicitKey), record);
      }
      return;
    }

    try {
      const tx = openReadwriteTx(db, storeName);
      const store = tx.objectStore(storeName);
      if (explicitKey !== undefined) {
        store.put(record, explicitKey);
      } else {
        store.put(record);
      }
      tx.commit?.();
      await awaitWriteTx(tx, `put("${storeName}")`);
    } catch (raw) {
      this.handleOperationError(raw, `IndexedDB put("${storeName}") failed`);
    }
  }

  /** Inserts or updates multiple inline-keyed records in `storeName` within a single transaction. */
  public async putMany<T>(storeName: string, records: readonly T[]): Promise<void> {
    if (records.length === 0) return;
    const db = this.getReadyDbSync() ?? (await this.openDatabase());
    if (!db) {
      if (this.fallbackMode === 'memory') {
        const map = this.getMemoryMap(storeName);
        const kp = this.getStoreKeyPath(storeName);
        for (const rec of records) {
          map.set(resolveRecordKey(rec, kp), rec);
        }
      }
      return;
    }

    try {
      const tx = openReadwriteTx(db, storeName);
      const store = tx.objectStore(storeName);
      for (const rec of records) {
        store.put(rec);
      }
      tx.commit?.();
      await awaitWriteTx(tx, `putMany("${storeName}")`);
    } catch (raw) {
      this.handleOperationError(raw, `IndexedDB putMany("${storeName}") failed`);
    }
  }

  /** Deletes the record identified by `id` from `storeName`. */
  public async delete(storeName: string, id: string): Promise<void> {
    const db = this.getReadyDbSync() ?? (await this.openDatabase());
    if (!db) {
      if (this.fallbackMode === 'memory') {
        this.getMemoryMap(storeName).delete(id);
      }
      return;
    }

    try {
      const tx = openReadwriteTx(db, storeName);
      tx.objectStore(storeName).delete(id);
      tx.commit?.();
      await awaitWriteTx(tx, `delete("${storeName}")`);
    } catch (raw) {
      this.handleOperationError(raw, `IndexedDB delete("${storeName}") failed`);
    }
  }

  /** Retrieves a single record by `key` from `storeName`, or `undefined` if not found. */
  public async get<T>(storeName: string, key: string): Promise<T | undefined> {
    const db = await this.openDatabase();
    if (!db) {
      if (this.fallbackMode === 'memory') {
        return this.getMemoryMap(storeName).get(key) as T | undefined;
      }
      return undefined;
    }

    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key) as IDBRequest<T | undefined>;
      return await awaitReadRequest(tx, req, `get("${storeName}")`, (raw) => raw);
    } catch (raw) {
      this.handleOperationError(raw, `IndexedDB get("${storeName}") failed`);
      return undefined;
    }
  }

  /** Retrieves all records stored in `storeName`. */
  public async getAll<T>(storeName: string): Promise<T[]> {
    const db = await this.openDatabase();
    if (!db) {
      if (this.fallbackMode === 'memory') {
        return Array.from(this.getMemoryMap(storeName).values()) as T[];
      }
      return [];
    }

    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll() as IDBRequest<T[]>;
      return await awaitReadRequest(tx, req, `getAll("${storeName}")`, (raw) => raw ?? []);
    } catch (raw) {
      this.handleOperationError(raw, `IndexedDB getAll("${storeName}") failed`);
      return [];
    }
  }

  /** Retrieves all keys stored in `storeName` as strings. */
  public async getAllKeys(storeName: string): Promise<string[]> {
    const db = await this.openDatabase();
    if (!db) {
      if (this.fallbackMode === 'memory') {
        return Array.from(this.getMemoryMap(storeName).keys());
      }
      return [];
    }

    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAllKeys() as IDBRequest<unknown[]>;
      const keys = await awaitReadRequest(
        tx,
        req,
        `getAllKeys("${storeName}")`,
        (raw) => raw ?? [],
      );
      return keys.map(String);
    } catch (raw) {
      this.handleOperationError(raw, `IndexedDB getAllKeys("${storeName}") failed`);
      return [];
    }
  }

  /** Removes all records from `storeName`. */
  public async clear(storeName: string): Promise<void> {
    const db = this.getReadyDbSync() ?? (await this.openDatabase());
    if (!db) {
      if (this.fallbackMode === 'memory') {
        this.getMemoryMap(storeName).clear();
      }
      return;
    }

    try {
      const tx = openReadwriteTx(db, storeName);
      const store = tx.objectStore(storeName);
      if (typeof store.clear === 'function') {
        store.clear();
        tx.commit?.();
      } else {
        const kp = this.getStoreKeyPath(storeName);
        const req = store.getAll();
        req.onsuccess = () => {
          const items = (req.result as Array<Record<string, unknown>>) ?? [];
          for (const item of items) {
            const key = kp !== null ? item[kp] : undefined;
            if (typeof key === 'string') {
              store.delete(key);
            }
          }
          tx.commit?.();
        };
      }
      await awaitWriteTx(tx, `clear("${storeName}")`);
    } catch (raw) {
      this.handleOperationError(raw, `IndexedDB clear("${storeName}") failed`);
    }
  }

  /**
   * Removes all records from the specified `storeNames` (or all configured stores
   * when omitted) within a single transaction.
   */
  public async clearAll(storeNames?: readonly string[]): Promise<void> {
    const targets = storeNames ? [...storeNames] : [...this.storeNames];
    if (targets.length === 0) return;

    const db = this.getReadyDbSync() ?? (await this.openDatabase());
    if (!db) {
      if (this.fallbackMode === 'memory') {
        for (const name of targets) {
          this.getMemoryMap(name).clear();
        }
      }
      return;
    }

    try {
      const tx = openReadwriteTx(db, targets);
      for (const name of targets) {
        tx.objectStore(name).clear();
      }
      tx.commit?.();
      await awaitWriteTx(tx, 'clearAll()');
    } catch (raw) {
      this.handleOperationError(raw, 'IndexedDB clearAll() failed');
    }
  }
}
