// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { IdbRepository, type IdbRepositoryOptions } from './idb-repository.js';

interface MockStoreSchema {
  readonly keyPath: string | null;
  readonly data: Map<string, unknown>;
}

function createMockIndexedDb() {
  const createdStores = new Map<string, MockStoreSchema>();

  const makeRequest = <T>(getValue: () => T) => {
    const req: {
      result?: T;
      error?: unknown;
      onsuccess?: (() => void) | null;
      onerror?: (() => void) | null;
    } = {};
    queueMicrotask(() => {
      req.result = getValue();
      req.onsuccess?.();
    });
    return req;
  };

  const mockDb = {
    objectStoreNames: {
      contains: (name: string) => createdStores.has(name),
    },
    createObjectStore: (name: string, options?: { keyPath?: string }) => {
      createdStores.set(name, {
        keyPath: options?.keyPath ?? null,
        data: new Map(),
      });
    },
    transaction: (storeNames: string | string[], _mode: string) => {
      const names = Array.isArray(storeNames) ? storeNames : [storeNames];
      const tx: {
        oncomplete?: (() => void) | null;
        onerror?: (() => void) | null;
        error?: unknown;
        commit: () => void;
        objectStore: (name: string) => unknown;
      } = {
        commit: () => {
          queueMicrotask(() => {
            tx.oncomplete?.();
          });
        },
        objectStore: (name: string) => {
          if (!names.includes(name)) {
            throw new Error(`Store ${name} not in transaction`);
          }
          const store = createdStores.get(name);
          if (!store) {
            throw new Error(`Unknown store ${name}`);
          }
          return {
            put: (record: unknown, explicitKey?: string) => {
              const key =
                explicitKey !== undefined
                  ? explicitKey
                  : store.keyPath !== null
                    ? String((record as Record<string, unknown>)[store.keyPath] ?? '')
                    : '';
              store.data.set(key, record);
            },
            delete: (key: string) => {
              store.data.delete(key);
            },
            get: (key: string) => makeRequest(() => store.data.get(key)),
            getAll: () => makeRequest(() => Array.from(store.data.values())),
            getAllKeys: () => makeRequest(() => Array.from(store.data.keys())),
            clear: () => {
              store.data.clear();
            },
          };
        },
      };
      return tx;
    },
    close: () => {},
  };

  const factory = {
    open: (_name: string, _version: number) => {
      const req: {
        result: typeof mockDb;
        error?: unknown;
        onupgradeneeded?: (() => void) | null;
        onsuccess?: (() => void) | null;
        onerror?: (() => void) | null;
      } = { result: mockDb };
      queueMicrotask(() => {
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  };

  return { factory, createdStores };
}

describe('IdbRepository', () => {
  const originalIndexedDb = globalThis.indexedDB;

  afterEach(() => {
    Object.defineProperty(globalThis, 'indexedDB', {
      value: originalIndexedDb,
      configurable: true,
      writable: true,
    });
  });

  it('supports in-memory fallback and noop fallback when indexedDB is unavailable', async () => {
    Object.defineProperty(globalThis, 'indexedDB', {
      value: undefined,
      configurable: true,
      writable: true,
    });

    const memRepo = new IdbRepository({
      dbName: 'test-mem',
      dbVersion: 1,
      storeNames: ['items'],
      fallbackMode: 'memory',
    });
    await memRepo.put('items', { id: 'a', value: 1 });
    await memRepo.putMany('items', [
      { id: 'b', value: 2 },
      { id: 'c', value: 3 },
    ]);
    expect(await memRepo.get<{ id: string; value: number }>('items', 'b')).toEqual({
      id: 'b',
      value: 2,
    });
    expect(await memRepo.get('items', 'missing')).toBeUndefined();
    expect(await memRepo.getAllKeys('items')).toEqual(['a', 'b', 'c']);
    expect(await memRepo.getAll('items')).toHaveLength(3);
    await memRepo.delete('items', 'b');
    expect(await memRepo.getAll('items')).toHaveLength(2);
    await memRepo.clear('items');
    expect(await memRepo.getAll('items')).toHaveLength(0);

    const noopRepo = new IdbRepository({
      dbName: 'test-noop',
      dbVersion: 1,
      storeNames: ['items'],
      fallbackMode: 'noop',
    });
    await noopRepo.put('items', { id: 'a', value: 1 });
    expect(await noopRepo.get('items', 'a')).toBeUndefined();
    expect(await noopRepo.getAllKeys('items')).toEqual([]);
    expect(await noopRepo.getAll('items')).toEqual([]);
  });

  it('supports out-of-line keys, per-store config, get(), getAllKeys(), and clearAll() in memory mode', async () => {
    Object.defineProperty(globalThis, 'indexedDB', {
      value: undefined,
      configurable: true,
      writable: true,
    });

    const options: IdbRepositoryOptions = {
      dbName: 'offline-mirror',
      dbVersion: 1,
      stores: ['inline_items', { name: 'kv', keyPath: null }, { name: 'bundles', keyPath: null }],
    };
    const repo = new IdbRepository(options);
    expect(repo.storeNames).toEqual(['inline_items', 'kv', 'bundles']);

    await repo.put('inline_items', { id: 'item-1', label: 'SM58' });
    await repo.put('kv', { syncedAt: '2026-07-01T00:00:00Z' }, 'catalog_snapshot');
    await repo.put('bundles', { title: 'Main Stage' }, 'evt-1');
    await repo.put('bundles', { title: 'Side Stage' }, 'evt-2');

    expect(await repo.get('kv', 'catalog_snapshot')).toEqual({
      syncedAt: '2026-07-01T00:00:00Z',
    });
    expect(await repo.getAllKeys('bundles')).toEqual(['evt-1', 'evt-2']);

    await repo.clearAll(['kv']);
    expect(await repo.get('kv', 'catalog_snapshot')).toBeUndefined();
    expect(await repo.getAllKeys('bundles')).toEqual(['evt-1', 'evt-2']);

    await repo.clearAll();
    expect(await repo.getAllKeys('inline_items')).toEqual([]);
    expect(await repo.getAllKeys('bundles')).toEqual([]);
  });

  it('creates inline and out-of-line object stores and executes CRUD + clearAll against indexedDB', async () => {
    const { factory, createdStores } = createMockIndexedDb();
    Object.defineProperty(globalThis, 'indexedDB', {
      value: factory,
      configurable: true,
      writable: true,
    });

    const repo = new IdbRepository({
      dbName: 'real-idb-test',
      dbVersion: 1,
      keyPath: null,
      stores: [{ name: 'projects', keyPath: 'id' }, 'kv', 'bundles'],
    });

    await repo.put('projects', { id: 'p1', name: 'Arena' });
    await repo.put('kv', { v: 42 }, 'settings');
    await repo.put('bundles', { event: 'e1' }, 'e1');

    expect(createdStores.get('projects')?.keyPath).toBe('id');
    expect(createdStores.get('kv')?.keyPath).toBeNull();
    expect(createdStores.get('bundles')?.keyPath).toBeNull();

    expect(await repo.get('projects', 'p1')).toEqual({ id: 'p1', name: 'Arena' });
    expect(await repo.get('kv', 'settings')).toEqual({ v: 42 });
    expect(await repo.getAllKeys('bundles')).toEqual(['e1']);

    await repo.clearAll();
    expect(await repo.getAllKeys('projects')).toEqual([]);
    expect(await repo.getAllKeys('kv')).toEqual([]);
    expect(await repo.getAllKeys('bundles')).toEqual([]);
  });
});
