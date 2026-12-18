// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Headless state management, IndexedDB persistence, localStorage helpers, and URL query sync (`stagebus/state`).
 */

export * from './reactive-undo-store.js';
export { StoragePersistenceError, type StoragePersistenceErrorOptions } from './idb/errors.js';
export type {
  IdbDatabaseLike,
  IdbFactoryLike,
  IdbRepositoryConfig,
  IdbRepositoryOptions,
  IdbStoreConfig,
  InMemorySnapshotRepositoryConfig,
  SnapshotRepository,
} from './idb/types.js';
export { InMemorySnapshotRepository } from './idb/in-memory-repository.js';
export { IdbRepository } from './idb/idb-repository.js';
export * from './workspace-autosave.js';
export * from './debounced-autosave.js';
export * from './url-search-sync.js';
