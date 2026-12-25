// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Public `stagebus/session` entry point (`noDomGlobals`-clean): multi-tab offline
 * document session manager, IndexedDB draft/asset stores, payload hashing, and
 * pluggable revision strategies.
 */

export { DEFAULT_AUTOSAVE_DELAY_MS, DocumentSessionManager } from './document-session-manager.js';
export { computePayloadHash } from './hash.js';
export {
  DEFAULT_ASSETS_STORE,
  DEFAULT_DRAFTS_STORE,
  IdbAssetStore,
  IdbDraftStore,
  cloneReferencedAssets,
  createSessionIdbRepository,
  deleteDraftWithAssetGc,
  pruneExpiredScopedDrafts,
  type IdbAssetStoreOptions,
  type PruneExpiredScopedDraftsOptions,
  type SessionIdbRepositoryOptions,
} from './idb-stores.js';
export {
  createContentHashRevisionStrategy,
  createOpaqueEtagRevisionStrategy,
  type SessionFileMeta,
  type SessionRevisionStrategy,
} from './revision-strategy.js';
export {
  DEFAULT_SESSION_CHANNEL,
  SessionPresenceTracker,
  type SessionPresenceCallbacks,
} from './session-presence.js';
export type {
  AppBinaryFileHandle,
  AppFileHandle,
  AppTextFileHandle,
  AssetRecord,
  ConflictPromptState,
  ConflictReason,
  DocLockLease,
  DocumentCodec,
  DocumentReplacedReason,
  DocumentSessionManagerOptions,
  DraftRecord,
  DraftScope,
  DraftSource,
  DraftSummary,
  ExternalMergeResult,
  FilePickerDriverLike,
  IdbAssetStoreLike,
  IdbDraftStoreLike,
  OpenedSessionFile,
  PayloadFileHandleBase,
  PendingDiskFileInfo,
  ReadOnlyReason,
  SaveAsResult,
  SessionBroadcastMessage,
  SessionChannelHandle,
  SessionEnvLike,
  SessionPayload,
  SessionStateListener,
  SessionStateSnapshot,
  SessionStatus,
} from './session-types.js';
