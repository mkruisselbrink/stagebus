// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Structural IndexedDB and snapshot repository contracts and configuration types.
 */

import type { StoragePersistenceError } from './errors.js';

/** Minimal structural contract for an `IDBDatabase` used by custom migrations or mocks. */
export interface IdbDatabaseLike {
  readonly objectStoreNames: { contains(name: string): boolean };
  createObjectStore(name: string, options?: { keyPath?: string | string[] | null }): unknown;
  deleteObjectStore?(name: string): void;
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

/** Per-store schema configuration for IndexedDB and in-memory snapshot repositories. */
export interface IdbStoreConfig {
  readonly name: string;
  /** Inline key path (`'id'` by default), or `null` for out-of-line keys. */
  readonly keyPath?: string | null;
}

/** Structural repository contract shared by IndexedDB and in-memory snapshot repositories. */
export interface SnapshotRepository {
  /** `true` when records are currently stored in volatile in-memory fallback maps. */
  readonly isUsingMemoryFallback: boolean;
  get<T>(storeName: string, key: string): Promise<T | undefined>;
  put<T>(storeName: string, record: T, explicitKey?: string): Promise<void>;
  delete(storeName: string, id: string): Promise<void>;
  getAll<T>(storeName: string): Promise<T[]>;
  clear(storeName: string): Promise<void>;
}

/** Configuration options for in-memory snapshot repositories. */
export interface InMemorySnapshotRepositoryConfig {
  /** Flat list of object store names (all using the repository default `keyPath`). */
  readonly storeNames?: readonly string[];
  /** Object store definitions supporting either store name strings or per-store `{ name, keyPath }` overrides. */
  readonly stores?: readonly (string | IdbStoreConfig)[];
  /** Default key path for stores without an explicit override (`'id'` by default; `null` for out-of-line keys). */
  readonly keyPath?: string | null;
}

/** Configuration options for IndexedDB repository schema, migration, and fallback mode. */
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
  /**
   * Optional synchronous lifecycle hook executed inside `onupgradeneeded` after
   * configured object stores are created. Intended for creating/deleting stores and
   * indexes only (never async work). `transaction` may be `null` in minimal mock factories.
   */
  readonly onUpgrade?: (
    db: IDBDatabase | IdbDatabaseLike,
    oldVersion: number,
    transaction: IDBTransaction | null,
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
