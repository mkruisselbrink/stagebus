// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  IdbRepository,
  InMemorySnapshotRepository,
  StoragePersistenceError,
  type IdbFactoryLike,
  type IdbRepositoryOptions,
  type SnapshotRepository,
} from './idb-repository.js';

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

  it('detects quota errors in StoragePersistenceError and preserves cause', () => {
    const domQuota = new DOMException('Disk full', 'QuotaExceededError');
    const err1 = new StoragePersistenceError('Write failed', { cause: domQuota });
    expect(err1.isQuotaExceeded).toBe(true);
    expect(err1.cause).toBe(domQuota);

    const ffQuota = Object.assign(new Error('Storage limit'), {
      name: 'NS_ERROR_DOM_QUOTA_REACHED',
    });
    expect(new StoragePersistenceError('Write failed', { cause: ffQuota }).isQuotaExceeded).toBe(
      true,
    );

    const msgQuota = new Error('Exceeded storage QUOTA limit');
    expect(new StoragePersistenceError('Write failed', { cause: msgQuota }).isQuotaExceeded).toBe(
      true,
    );

    const generic = new Error('Permission denied');
    expect(new StoragePersistenceError('Write failed', { cause: generic }).isQuotaExceeded).toBe(
      false,
    );
  });

  it('provides standalone InMemorySnapshotRepository implementing SnapshotRepository', async () => {
    const repo: SnapshotRepository = new InMemorySnapshotRepository({
      stores: ['docs', { name: 'kv', keyPath: null }],
    });
    expect(repo.isUsingMemoryFallback).toBe(true);

    await repo.put('docs', { id: 'd1', name: 'Ledger' });
    await repo.put('kv', { version: 2 }, 'meta');
    expect(await repo.get('docs', 'd1')).toEqual({ id: 'd1', name: 'Ledger' });
    expect(await repo.get('kv', 'meta')).toEqual({ version: 2 });
    expect(await repo.getAll('docs')).toEqual([{ id: 'd1', name: 'Ledger' }]);

    await repo.delete('docs', 'd1');
    expect(await repo.getAll('docs')).toEqual([]);

    await repo.clear('kv');
    expect(await repo.get('kv', 'meta')).toBeUndefined();
  });

  it('supports injectable indexedDbFactory, migrate hook, and isUsingMemoryFallback', async () => {
    const { factory } = createMockIndexedDb();
    const migrate = vi.fn((db: { createObjectStore: (name: string) => void }) => {
      db.createObjectStore('migrated_extra');
    });

    const nullFactoryRepo = new IdbRepository({
      dbName: 'null-factory',
      dbVersion: 1,
      storeNames: ['items'],
      indexedDbFactory: null,
    });
    expect(nullFactoryRepo.isUsingMemoryFallback).toBe(true);
    await nullFactoryRepo.put('items', { id: '1' });
    expect(await nullFactoryRepo.get('items', '1')).toEqual({ id: '1' });

    const repo = new IdbRepository({
      dbName: 'injected-idb',
      dbVersion: 2,
      storeNames: ['items'],
      indexedDbFactory: factory as unknown as IdbFactoryLike,
      migrate,
    });
    await repo.put('items', { id: 'x', ok: true });
    expect(repo.isUsingMemoryFallback).toBe(false);
    expect(migrate).toHaveBeenCalledTimes(1);
    expect(migrate).toHaveBeenCalledWith(expect.anything(), 0, 2);
  });

  it('rejects with StoragePersistenceError in fallbackMode: "error" when unavailable or open fails', async () => {
    const errors: StoragePersistenceError[] = [];
    const unavailableRepo = new IdbRepository({
      dbName: 'strict-unavailable',
      dbVersion: 1,
      storeNames: ['items'],
      fallbackMode: 'error',
      indexedDbFactory: null,
      onError: (err) => errors.push(err),
    });
    expect(unavailableRepo.isUsingMemoryFallback).toBe(false);
    await expect(unavailableRepo.put('items', { id: '1' })).rejects.toBeInstanceOf(
      StoragePersistenceError,
    );
    expect(errors).toHaveLength(1);

    const failingFactory: IdbFactoryLike = {
      open: () => {
        const req: {
          error?: unknown;
          onerror?: (() => void) | null;
        } = {};
        queueMicrotask(() => {
          req.error = new DOMException('Open denied', 'SecurityError');
          req.onerror?.();
        });
        return req as unknown as IDBOpenDBRequest;
      },
    };
    const openFailRepo = new IdbRepository({
      dbName: 'strict-open-fail',
      dbVersion: 1,
      storeNames: ['items'],
      fallbackMode: 'error',
      indexedDbFactory: failingFactory,
    });
    await expect(openFailRepo.get('items', '1')).rejects.toThrow(/Open denied/);
  });

  it('handles req.onblocked, invokes onBlocked, and resets cached promise for retries', async () => {
    const { factory: workingFactory } = createMockIndexedDb();
    let attempts = 0;
    const blockingFactory: IdbFactoryLike = {
      open: (name, version) => {
        attempts += 1;
        if (attempts === 1) {
          const req: { onblocked?: (() => void) | null } = {};
          queueMicrotask(() => req.onblocked?.());
          return req as unknown as IDBOpenDBRequest;
        }
        return (workingFactory as unknown as IdbFactoryLike).open(name, version);
      },
    };

    const onBlocked = vi.fn();
    const onError = vi.fn();
    const repo = new IdbRepository({
      dbName: 'blocked-db',
      dbVersion: 1,
      storeNames: ['items'],
      fallbackMode: 'error',
      indexedDbFactory: blockingFactory,
      onBlocked,
      onError,
    });

    await expect(repo.put('items', { id: '1' })).rejects.toBeInstanceOf(StoragePersistenceError);
    expect(onBlocked).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);

    // Cached promise was cleared on block, so next call retries and succeeds.
    await repo.put('items', { id: '1', ok: true });
    expect(await repo.get('items', '1')).toEqual({ id: '1', ok: true });
  });

  it('handles tx.onabort on read and write transactions without hanging and propagates QuotaExceededError when strict', async () => {
    const quotaError = new DOMException('Quota exceeded', 'QuotaExceededError');
    const abortingFactory: IdbFactoryLike = {
      open: () => {
        const mockDb = {
          objectStoreNames: { contains: () => true },
          createObjectStore: () => {},
          close: () => {},
          transaction: (_stores: string | string[], mode: string) => {
            const tx: {
              error?: unknown;
              oncomplete?: (() => void) | null;
              onerror?: (() => void) | null;
              onabort?: (() => void) | null;
              commit: () => void;
              objectStore: () => unknown;
            } = {
              error: quotaError,
              commit: () => {
                queueMicrotask(() => {
                  tx.onabort?.();
                });
              },
              objectStore: () => ({
                put: () => {},
                delete: () => {},
                clear: () => {},
                get: () => {
                  const req = {};
                  if (mode === 'readonly') {
                    queueMicrotask(() => {
                      tx.onabort?.();
                    });
                  }
                  return req;
                },
                getAll: () => {
                  const req = {};
                  if (mode === 'readonly') {
                    queueMicrotask(() => {
                      tx.onabort?.();
                    });
                  }
                  return req;
                },
              }),
            };
            return tx;
          },
        };
        const req: { result: typeof mockDb; onsuccess?: (() => void) | null } = { result: mockDb };
        queueMicrotask(() => req.onsuccess?.());
        return req as unknown as IDBOpenDBRequest;
      },
    };

    const reported: StoragePersistenceError[] = [];
    const strictRepo = new IdbRepository({
      dbName: 'abort-strict',
      dbVersion: 1,
      storeNames: ['items'],
      indexedDbFactory: abortingFactory,
      strictErrors: true,
      onError: (err) => reported.push(err),
    });

    await expect(strictRepo.put('items', { id: '1' })).rejects.toSatisfy(
      (err: unknown) => err instanceof StoragePersistenceError && err.isQuotaExceeded,
    );
    await expect(strictRepo.get('items', '1')).rejects.toBeInstanceOf(StoragePersistenceError);
    expect(reported).toHaveLength(2);
    expect(reported[0]?.isQuotaExceeded).toBe(true);

    // Non-strict repo still reports via onError and resolves instead of hanging.
    const lenientReported: StoragePersistenceError[] = [];
    const lenientRepo = new IdbRepository({
      dbName: 'abort-lenient',
      dbVersion: 1,
      storeNames: ['items'],
      indexedDbFactory: abortingFactory,
      onError: (err) => lenientReported.push(err),
    });
    await expect(lenientRepo.put('items', { id: '1' })).resolves.toBeUndefined();
    await expect(lenientRepo.getAll('items')).resolves.toEqual([]);
    expect(lenientReported).toHaveLength(2);
  });
});
