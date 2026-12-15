// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * IndexedDB multi-store persistence repository with inline/out-of-line key support
 * and in-memory / no-op fallbacks.
 */

/** Per-store schema configuration for {@link IdbRepository}. */
export interface IdbStoreConfig {
  readonly name: string;
  /** Inline key path (`'id'` by default), or `null` for out-of-line keys. */
  readonly keyPath?: string | null;
}

/** Configuration options for {@link IdbRepository} database schema and fallback mode. */
export interface IdbRepositoryConfig {
  readonly dbName: string;
  readonly dbVersion: number;
  /** Flat list of object store names (all using the repository default `keyPath`). */
  readonly storeNames?: readonly string[];
  /**
   * Object store definitions supporting either store name strings or per-store
   * `{ name, keyPath }` overrides (`keyPath: null` creates an out-of-line key store).
   */
  readonly stores?: readonly (string | IdbStoreConfig)[];
  /** Default key path for stores without an explicit override (`'id'` by default; `null` for out-of-line keys). */
  readonly keyPath?: string | null;
  /**
   * Behavior when `indexedDB` is unavailable or fails to open:
   * - `'memory'` (default): stores records in a per-instance in-memory `Map`
   * - `'noop'`: ignores writes and returns empty results on reads
   */
  readonly fallbackMode?: 'memory' | 'noop';
}

/** Alias for {@link IdbRepositoryConfig}. */
export type IdbRepositoryOptions = IdbRepositoryConfig;

/**
 * Multi-store `IndexedDB` CRUD wrapper with automatic environment detection,
 * inline or out-of-line key support, and configurable in-memory / no-op fallback
 * for headless Node tests or restricted contexts.
 */
export class IdbRepository {
  public readonly dbName: string;
  public readonly dbVersion: number;
  public readonly storeNames: readonly string[];
  private readonly defaultKeyPath: string | null;
  private readonly storeKeyPaths = new Map<string, string | null>();
  private readonly fallbackMode: 'memory' | 'noop';

  private cachedDbPromise: Promise<IDBDatabase | null> | null = null;
  private resolvedDb: IDBDatabase | null = null;
  private cachedIndexedDbRef: IDBFactory | undefined = undefined;
  private readonly memoryStores = new Map<string, Map<string, unknown>>();

  constructor(config: IdbRepositoryConfig) {
    this.dbName = config.dbName;
    this.dbVersion = config.dbVersion;
    this.defaultKeyPath = config.keyPath !== undefined ? config.keyPath : 'id';
    this.fallbackMode = config.fallbackMode ?? 'memory';

    const entries: readonly (string | IdbStoreConfig)[] = config.stores ?? config.storeNames ?? [];
    for (const entry of entries) {
      if (typeof entry === 'string') {
        this.storeKeyPaths.set(entry, this.defaultKeyPath);
      } else {
        const kp = entry.keyPath !== undefined ? entry.keyPath : this.defaultKeyPath;
        this.storeKeyPaths.set(entry.name, kp);
      }
    }
    this.storeNames = Array.from(this.storeKeyPaths.keys());
  }

  private getStoreKeyPath(storeName: string): string | null {
    return this.storeKeyPaths.has(storeName)
      ? this.storeKeyPaths.get(storeName)!
      : this.defaultKeyPath;
  }

  private getMemoryMap(storeName: string): Map<string, unknown> {
    let map = this.memoryStores.get(storeName);
    if (!map) {
      map = new Map();
      this.memoryStores.set(storeName, map);
    }
    return map;
  }

  private openDatabase(): Promise<IDBDatabase | null> {
    const currentIdb = typeof indexedDB !== 'undefined' ? indexedDB : undefined;
    if (!currentIdb) {
      this.cachedDbPromise = null;
      this.resolvedDb = null;
      this.cachedIndexedDbRef = undefined;
      return Promise.resolve(null);
    }
    if (this.cachedDbPromise && this.cachedIndexedDbRef === currentIdb) {
      return this.cachedDbPromise;
    }

    this.resolvedDb = null;
    this.cachedIndexedDbRef = currentIdb;
    const promise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const req = currentIdb.open(this.dbName, this.dbVersion);
        req.onupgradeneeded = () => {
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
        };
        req.onsuccess = () => {
          const db = req.result;
          this.resolvedDb = db;
          db.onclose = () => {
            if (this.cachedDbPromise === promise) {
              this.cachedDbPromise = null;
              this.resolvedDb = null;
            }
          };
          db.onversionchange = () => {
            db.close();
            if (this.cachedDbPromise === promise) {
              this.cachedDbPromise = null;
              this.resolvedDb = null;
            }
          };
          resolve(db);
        };
        req.onerror = () => {
          if (this.cachedDbPromise === promise) {
            this.cachedDbPromise = null;
            this.resolvedDb = null;
          }
          resolve(null);
        };
      } catch {
        resolve(null);
      }
    });

    this.cachedDbPromise = promise;
    return promise;
  }

  private openReadwriteTx(db: IDBDatabase, storeNames: string | readonly string[]): IDBTransaction {
    const target = typeof storeNames === 'string' ? storeNames : [...storeNames];
    try {
      return db.transaction(target, 'readwrite', { durability: 'strict' });
    } catch {
      return db.transaction(target, 'readwrite');
    }
  }

  private getReadyDbSync(): IDBDatabase | null {
    const currentIdb = typeof indexedDB !== 'undefined' ? indexedDB : undefined;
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
        const key =
          explicitKey !== undefined
            ? explicitKey
            : kp !== null
              ? String((record as Record<string, unknown>)[kp] ?? '')
              : '';
        this.getMemoryMap(storeName).set(key, record);
      }
      return;
    }

    try {
      const tx = this.openReadwriteTx(db, storeName);
      const store = tx.objectStore(storeName);
      if (explicitKey !== undefined) {
        store.put(record, explicitKey);
      } else {
        store.put(record);
      }
      tx.commit?.();
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Ignore write failures in restricted environments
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
          const key = kp !== null ? String((rec as Record<string, unknown>)[kp] ?? '') : '';
          map.set(key, rec);
        }
      }
      return;
    }

    try {
      const tx = this.openReadwriteTx(db, storeName);
      const store = tx.objectStore(storeName);
      for (const rec of records) {
        store.put(rec);
      }
      tx.commit?.();
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Ignore write failures in restricted environments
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
      const tx = this.openReadwriteTx(db, storeName);
      tx.objectStore(storeName).delete(id);
      tx.commit?.();
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Ignore delete failures in restricted environments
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
      const req = tx.objectStore(storeName).get(key);
      return await new Promise<T | undefined>((resolve, reject) => {
        req.onsuccess = () => resolve(req.result as T | undefined);
        req.onerror = () => reject(req.error);
      });
    } catch {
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
      const req = tx.objectStore(storeName).getAll();
      return await new Promise<T[]>((resolve, reject) => {
        req.onsuccess = () => resolve((req.result as T[]) ?? []);
        req.onerror = () => reject(req.error);
      });
    } catch {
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
      const req = tx.objectStore(storeName).getAllKeys();
      return await new Promise<string[]>((resolve, reject) => {
        req.onsuccess = () => resolve(((req.result as unknown[]) ?? []).map(String));
        req.onerror = () => reject(req.error);
      });
    } catch {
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
      const tx = this.openReadwriteTx(db, storeName);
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
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Ignore clear failures in restricted environments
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
      const tx = this.openReadwriteTx(db, targets);
      for (const name of targets) {
        tx.objectStore(name).clear();
      }
      tx.commit?.();
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Ignore clear failures in restricted environments
    }
  }
}
