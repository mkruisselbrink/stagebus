// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * IndexedDB multi-store persistence repository with inline/out-of-line key support,
 * strict durability/error propagation, and in-memory / no-op fallbacks.
 */

/** Minimal structural contract for an `IDBDatabase` used by custom migrations or mocks. */
export interface IdbDatabaseLike {
  readonly objectStoreNames: { contains(name: string): boolean };
  createObjectStore(name: string, options?: { keyPath?: string | string[] | null }): unknown;
  transaction(
    storeNames: string | string[],
    mode?: IDBTransactionMode,
    options?: IDBTransactionOptions,
  ): IDBTransaction;
  close(): void;
  onclose: ((ev: Event) => unknown) | null;
  onversionchange: ((ev: IDBVersionChangeEvent) => unknown) | null;
}

/** Minimal structural contract for an `IDBFactory` (injectable for deterministic unit tests). */
export interface IdbFactoryLike {
  open(name: string, version?: number): IDBOpenDBRequest;
}

/** Per-store schema configuration for {@link IdbRepository} and {@link InMemorySnapshotRepository}. */
export interface IdbStoreConfig {
  readonly name: string;
  /** Inline key path (`'id'` by default), or `null` for out-of-line keys. */
  readonly keyPath?: string | null;
}

/** Options for {@link StoragePersistenceError}. */
export interface StoragePersistenceErrorOptions {
  readonly cause?: unknown;
  readonly isQuotaExceeded?: boolean;
}

function detectQuotaExceeded(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return typeof err === 'string' && /quota/i.test(err);
  }
  const obj = err as {
    readonly name?: unknown;
    readonly message?: unknown;
    readonly cause?: unknown;
  };
  const name = typeof obj.name === 'string' ? obj.name : '';
  const message = typeof obj.message === 'string' ? obj.message : '';
  if (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    /quota/i.test(name) ||
    /quota/i.test(message)
  ) {
    return true;
  }
  if (obj.cause !== undefined && obj.cause !== err) {
    return detectQuotaExceeded(obj.cause);
  }
  return false;
}

/**
 * Error thrown or reported when persistent IndexedDB storage fails to open,
 * is blocked, aborts a transaction, or exhausts browser storage quota.
 */
export class StoragePersistenceError extends Error {
  /** `true` when the underlying failure indicates browser storage quota exhaustion. */
  public readonly isQuotaExceeded: boolean;

  constructor(message: string, options?: StoragePersistenceErrorOptions) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'StoragePersistenceError';
    this.isQuotaExceeded =
      options?.isQuotaExceeded ?? detectQuotaExceeded(options?.cause ?? message);
  }
}

function toStoragePersistenceError(
  cause: unknown,
  fallbackMessage: string,
): StoragePersistenceError {
  if (cause instanceof StoragePersistenceError) {
    return cause;
  }
  const detail =
    cause instanceof Error && cause.message
      ? cause.message
      : cause &&
          typeof cause === 'object' &&
          typeof (cause as { message?: unknown }).message === 'string'
        ? (cause as { message: string }).message
        : '';
  const message = detail ? `${fallbackMessage}: ${detail}` : fallbackMessage;
  return new StoragePersistenceError(message, { cause });
}

/** Structural repository contract shared by {@link IdbRepository} and {@link InMemorySnapshotRepository}. */
export interface SnapshotRepository {
  /** `true` when records are currently stored in volatile in-memory fallback maps. */
  readonly isUsingMemoryFallback: boolean;
  get<T>(storeName: string, key: string): Promise<T | undefined>;
  put<T>(storeName: string, record: T, explicitKey?: string): Promise<void>;
  delete(storeName: string, id: string): Promise<void>;
  getAll<T>(storeName: string): Promise<T[]>;
  clear(storeName: string): Promise<void>;
}

/** Configuration options for {@link InMemorySnapshotRepository}. */
export interface InMemorySnapshotRepositoryConfig {
  /** Flat list of object store names (all using the repository default `keyPath`). */
  readonly storeNames?: readonly string[];
  /** Object store definitions supporting either store name strings or per-store `{ name, keyPath }` overrides. */
  readonly stores?: readonly (string | IdbStoreConfig)[];
  /** Default key path for stores without an explicit override (`'id'` by default; `null` for out-of-line keys). */
  readonly keyPath?: string | null;
}

/**
 * Standalone volatile in-memory {@link SnapshotRepository} implementation for isolated
 * demo/preview sessions and deterministic unit tests without touching `indexedDB`.
 */
export class InMemorySnapshotRepository implements SnapshotRepository {
  public readonly isUsingMemoryFallback = true;
  public readonly storeNames: readonly string[];
  private readonly defaultKeyPath: string | null;
  private readonly storeKeyPaths = new Map<string, string | null>();
  private readonly memoryStores = new Map<string, Map<string, unknown>>();

  constructor(config: InMemorySnapshotRepositoryConfig = {}) {
    this.defaultKeyPath = config.keyPath !== undefined ? config.keyPath : 'id';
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

  /** Inserts or updates a single record in `storeName`. */
  public async put<T>(storeName: string, record: T, explicitKey?: string): Promise<void> {
    const kp = this.getStoreKeyPath(storeName);
    const key =
      explicitKey !== undefined
        ? explicitKey
        : kp !== null
          ? String((record as Record<string, unknown>)[kp] ?? '')
          : '';
    this.getMemoryMap(storeName).set(key, record);
  }

  /** Inserts or updates multiple inline-keyed records in `storeName`. */
  public async putMany<T>(storeName: string, records: readonly T[]): Promise<void> {
    if (records.length === 0) return;
    const map = this.getMemoryMap(storeName);
    const kp = this.getStoreKeyPath(storeName);
    for (const rec of records) {
      const key = kp !== null ? String((rec as Record<string, unknown>)[kp] ?? '') : '';
      map.set(key, rec);
    }
  }

  /** Deletes the record identified by `id` from `storeName`. */
  public async delete(storeName: string, id: string): Promise<void> {
    this.getMemoryMap(storeName).delete(id);
  }

  /** Retrieves a single record by `key` from `storeName`, or `undefined` if not found. */
  public async get<T>(storeName: string, key: string): Promise<T | undefined> {
    return this.getMemoryMap(storeName).get(key) as T | undefined;
  }

  /** Retrieves all records stored in `storeName`. */
  public async getAll<T>(storeName: string): Promise<T[]> {
    return Array.from(this.getMemoryMap(storeName).values()) as T[];
  }

  /** Retrieves all keys stored in `storeName` as strings. */
  public async getAllKeys(storeName: string): Promise<string[]> {
    return Array.from(this.getMemoryMap(storeName).keys());
  }

  /** Removes all records from `storeName`. */
  public async clear(storeName: string): Promise<void> {
    this.getMemoryMap(storeName).clear();
  }

  /** Removes all records from the specified `storeNames` (or all known stores when omitted). */
  public async clearAll(storeNames?: readonly string[]): Promise<void> {
    const targets = storeNames
      ? [...storeNames]
      : this.storeNames.length > 0
        ? [...this.storeNames]
        : Array.from(this.memoryStores.keys());
    for (const name of targets) {
      this.getMemoryMap(name).clear();
    }
  }
}

/** Configuration options for {@link IdbRepository} database schema, migration, and fallback mode. */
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
   * Behavior when `indexedDB` is unavailable, blocked, or fails to open:
   * - `'memory'` (default): stores records in a per-instance in-memory `Map`
   * - `'noop'`: ignores writes and returns empty results on reads
   * - `'error'`: rejects with {@link StoragePersistenceError}
   */
  readonly fallbackMode?: 'memory' | 'noop' | 'error';
  /** Injectable `IDBFactory` override (pass `null` to simulate unavailable IndexedDB in tests). */
  readonly indexedDbFactory?: IDBFactory | IdbFactoryLike | null;
  /** Optional schema migration hook invoked inside `onupgradeneeded` after creating missing stores. */
  readonly migrate?: (
    db: IDBDatabase | IdbDatabaseLike,
    oldVersion: number,
    newVersion: number | null,
  ) => void;
  /** Optional callback invoked when an `open()` request is blocked by another open connection. */
  readonly onBlocked?: () => void;
  /** Optional callback invoked whenever an open, read, write, or abort error occurs. */
  readonly onError?: (error: StoragePersistenceError) => void;
  /**
   * When `true` (or when `fallbackMode === 'error'`), CRUD operations propagate
   * {@link StoragePersistenceError} instead of swallowing failures. Defaults to `false`.
   */
  readonly strictErrors?: boolean;
}

/** Alias for {@link IdbRepositoryConfig}. */
export type IdbRepositoryOptions = IdbRepositoryConfig;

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
  private readonly storeKeyPaths = new Map<string, string | null>();
  private readonly fallbackMode: 'memory' | 'noop' | 'error';
  private readonly strictErrors: boolean;
  private readonly hasCustomFactory: boolean;
  private readonly customFactory: IDBFactory | IdbFactoryLike | null | undefined;
  private readonly migrateHook?: (
    db: IDBDatabase | IdbDatabaseLike,
    oldVersion: number,
    newVersion: number | null,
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
    this.onBlockedHook = config.onBlocked;
    this.onErrorHook = config.onError;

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
          if (this.migrateHook) {
            const versionEv = ev as
              { readonly oldVersion?: number; readonly newVersion?: number | null } | undefined;
            const oldVersion = typeof versionEv?.oldVersion === 'number' ? versionEv.oldVersion : 0;
            const newVersion =
              versionEv && 'newVersion' in versionEv
                ? (versionEv.newVersion ?? null)
                : this.dbVersion;
            this.migrateHook(db, oldVersion, newVersion);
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

  private openReadwriteTx(db: IDBDatabase, storeNames: string | readonly string[]): IDBTransaction {
    const target = typeof storeNames === 'string' ? storeNames : [...storeNames];
    try {
      return db.transaction(target, 'readwrite', { durability: 'strict' });
    } catch {
      return db.transaction(target, 'readwrite');
    }
  }

  private awaitWriteTx(tx: IDBTransaction, context: string): Promise<void> {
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

  private awaitReadRequest<T>(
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
      await this.awaitWriteTx(tx, `put("${storeName}")`);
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
      await this.awaitWriteTx(tx, `putMany("${storeName}")`);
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
      const tx = this.openReadwriteTx(db, storeName);
      tx.objectStore(storeName).delete(id);
      tx.commit?.();
      await this.awaitWriteTx(tx, `delete("${storeName}")`);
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
      return await this.awaitReadRequest(tx, req, `get("${storeName}")`, (raw) => raw);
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
      return await this.awaitReadRequest(tx, req, `getAll("${storeName}")`, (raw) => raw ?? []);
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
      const keys = await this.awaitReadRequest(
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
      await this.awaitWriteTx(tx, `clear("${storeName}")`);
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
      const tx = this.openReadwriteTx(db, targets);
      for (const name of targets) {
        tx.objectStore(name).clear();
      }
      tx.commit?.();
      await this.awaitWriteTx(tx, 'clearAll()');
    } catch (raw) {
      this.handleOperationError(raw, 'IndexedDB clearAll() failed');
    }
  }
}
