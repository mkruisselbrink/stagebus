// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Standalone volatile in-memory implementation of {@link SnapshotRepository}.
 */

import {
  buildStoreKeyPathMap,
  getOrCreateMemoryMap,
  resolveRecordKey,
  resolveStoreKeyPath,
} from './idb-transactions.js';
import type {
  IdbStoreConfig,
  InMemorySnapshotRepositoryConfig,
  SnapshotRepository,
} from './types.js';

/**
 * Standalone volatile in-memory {@link SnapshotRepository} implementation for isolated
 * demo/preview sessions and deterministic unit tests without touching `indexedDB`.
 */
export class InMemorySnapshotRepository implements SnapshotRepository {
  public readonly isUsingMemoryFallback = true;
  public readonly storeNames: readonly string[];
  private readonly defaultKeyPath: string | null;
  private readonly storeKeyPaths: Map<string, string | null>;
  private readonly memoryStores = new Map<string, Map<string, unknown>>();

  constructor(config: InMemorySnapshotRepositoryConfig = {}) {
    this.defaultKeyPath = config.keyPath !== undefined ? config.keyPath : 'id';
    const entries: readonly (string | IdbStoreConfig)[] = config.stores ?? config.storeNames ?? [];
    this.storeKeyPaths = buildStoreKeyPathMap(entries, this.defaultKeyPath);
    this.storeNames = Array.from(this.storeKeyPaths.keys());
  }

  private getStoreKeyPath(storeName: string): string | null {
    return resolveStoreKeyPath(this.storeKeyPaths, this.defaultKeyPath, storeName);
  }

  private getMemoryMap(storeName: string): Map<string, unknown> {
    return getOrCreateMemoryMap(this.memoryStores, storeName);
  }

  /** Inserts or updates a single record in `storeName`. */
  public async put<T>(storeName: string, record: T, explicitKey?: string): Promise<void> {
    const kp = this.getStoreKeyPath(storeName);
    const key = resolveRecordKey(record, kp, explicitKey);
    this.getMemoryMap(storeName).set(key, record);
  }

  /** Inserts or updates multiple inline-keyed records in `storeName`. */
  public async putMany<T>(storeName: string, records: readonly T[]): Promise<void> {
    if (records.length === 0) return;
    const map = this.getMemoryMap(storeName);
    const kp = this.getStoreKeyPath(storeName);
    for (const rec of records) {
      map.set(resolveRecordKey(rec, kp), rec);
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
