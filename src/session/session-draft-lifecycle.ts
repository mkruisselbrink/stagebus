// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Domain-agnostic draft creation, IndexedDB autosave persistence, document opening,
 * asset-safe copy/cloning, expired draft pruning, and guarded draft deletion.
 */

import { createId } from '../utils/id.js';
import {
  cloneReferencedAssets,
  deleteDraftWithAssetGc,
  pruneExpiredScopedDrafts,
} from './idb-stores.js';
import { checkBackgroundDiskChange, type SessionDiskDeps } from './session-disk-io.js';
import { createContentHashRevisionStrategy } from './revision-strategy.js';
import type { SessionPresenceTracker } from './session-presence.js';
import type {
  AppFileHandle,
  ConflictPromptState,
  DocLockLease,
  DocumentSessionManagerOptions,
  DraftRecord,
  DraftScope,
  DraftSummary,
  OpenedSessionFile,
  SessionPayload,
  SessionStateSnapshot,
} from './session-types.js';

/** Returns `true` when `draft` belongs to `scope` (treating `undefined` as `'standalone'`). */
export function isDraftInScope<TDoc, TDraftExtras, TPayload extends SessionPayload>(
  draft: DraftRecord<TDoc, TDraftExtras, TPayload>,
  scope: DraftScope,
): boolean {
  return (draft.scope ?? 'standalone') === scope;
}

/** Creates the baseline `'start_picker'` snapshot for a fresh session. */
export function createInitialSessionSnapshot<
  TDoc,
  TMeta = Record<string, unknown>,
  TPayload extends SessionPayload = string,
  TDraftExtras = undefined,
>(): SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras> {
  return {
    status: 'start_picker',
    docId: null,
    document: null,
    appState: undefined,
    title: '',
    dirty: false,
    readOnly: false,
    readOnlyReason: null,
    fileName: null,
    fileHandle: null,
    lastSavedDiskHash: null,
    updatedAt: null,
    source: null,
    conflict: null,
    recentDrafts: [],
    error: null,
    errorCause: null,
    lastSavedAt: null,
  };
}

/** Builds a `DraftRecord` for a newly activated or updated draft. */
export function buildDraftRecord<TDoc, TMeta, TPayload extends SessionPayload, TDraftExtras>(
  docId: string,
  document: TDoc,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
  dirty: boolean,
  fileName: string | null,
  fileHandle: AppFileHandle<TPayload> | null,
  lastSavedDiskHash: string | null,
  updatedAt: string,
  source: DraftRecord<TDoc, TDraftExtras, TPayload>['source'],
  appState?: TDraftExtras,
): DraftRecord<TDoc, TDraftExtras, TPayload> {
  return {
    docId,
    title: deps.codec.getTitle(document),
    document,
    ...(appState !== undefined ? { appState } : {}),
    dirty,
    fileName,
    fileHandle,
    lastSavedDiskHash,
    updatedAt,
    source,
    scope: deps.draftScope,
  };
}

/** Builds a clean `'file'` draft record from reloaded disk contents. */
export function buildReloadedDraftRecord<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  docId: string,
  document: TDoc,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
  fileName: string,
  fileHandle: AppFileHandle<TPayload> | null,
  diskHash: string,
  updatedAt: string,
): DraftRecord<TDoc, TDraftExtras, TPayload> {
  return {
    docId,
    title: deps.codec.getTitle(document),
    document,
    appState: undefined,
    dirty: false,
    fileName,
    fileHandle,
    lastSavedDiskHash: diskHash,
    updatedAt,
    source: 'file',
    scope: deps.draftScope,
  };
}

/** Projects a `DraftRecord` into partial `SessionStateSnapshot` fields. */
export function projectDraftSnapshotFields<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  draft: DraftRecord<TDoc, TDraftExtras, TPayload>,
  readOnly: boolean,
): Partial<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>> {
  return {
    docId: draft.docId,
    document: draft.document,
    appState: draft.appState,
    title: draft.title,
    dirty: draft.dirty,
    readOnly,
    fileName: draft.fileName,
    fileHandle: draft.fileHandle ?? null,
    lastSavedDiskHash: draft.lastSavedDiskHash,
    updatedAt: draft.updatedAt,
    source: draft.source,
  };
}

/** Projects a loaded draft into full `SessionStateSnapshot` patch fields. */
export function buildActivatedDraftPatch<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  draft: DraftRecord<TDoc, TDraftExtras, TPayload>,
  readOnly: boolean,
): Partial<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>> {
  return {
    ...projectDraftSnapshotFields<TDoc, TMeta, TPayload, TDraftExtras>(draft, readOnly),
    status: readOnly ? 'read_only' : 'ready',
    ...(readOnly ? {} : { readOnlyReason: null }),
    conflict: null,
    error: null,
  };
}

/** Clones `sourceDoc` and any referenced assets under fresh `docId` and `assetId`s. */
export async function prepareCopiedDocument<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  sourceDoc: TDoc,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
): Promise<{ readonly newDocId: string; readonly copiedDoc: TDoc }> {
  const newDocId = createId('doc');
  let copiedDoc = deps.codec.prepareCopy ? deps.codec.prepareCopy(sourceDoc, newDocId) : sourceDoc;
  if (deps.assetStore && deps.codec.extractAssetIds && deps.codec.remapAssetIds) {
    const { extractAssetIds, remapAssetIds } = deps.codec;
    copiedDoc = await cloneReferencedAssets(
      copiedDoc,
      deps.assetStore,
      (doc) => extractAssetIds(doc),
      (doc, map) => remapAssetIds(doc, map),
    );
  }
  return { newDocId, copiedDoc };
}

/** Loads an existing draft by `docId` and clones it (plus any referenced assets) into a fresh doc ID. */
export async function prepareClonedDraftById<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  docId: string,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
  transform?: (doc: TDoc) => TDoc,
): Promise<{ readonly newDocId: string; readonly copiedDoc: TDoc } | null> {
  const record = await deps.draftStore.getDraft(docId);
  if (!record || !isDraftInScope(record, deps.draftScope)) return null;
  const cloned = await prepareCopiedDocument(record.document, deps);
  return {
    newDocId: cloned.newDocId,
    copiedDoc: transform ? transform(cloned.copiedDoc) : cloned.copiedDoc,
  };
}

/** Creates, locks, and persists a new IDB draft record for `DocumentSessionManager`. */
export async function performCreateDraft<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
  params: {
    readonly doc: TDoc;
    readonly source: DraftRecord<TDoc, TDraftExtras, TPayload>['source'];
    readonly fileName: string | null;
    readonly fileHandle: AppFileHandle<TPayload> | null;
    readonly lastSavedDiskHash: string | null;
    readonly explicitDocId?: string;
    readonly appState?: TDraftExtras;
  },
): Promise<{
  readonly lease: DocLockLease;
  readonly record: DraftRecord<TDoc, TDraftExtras, TPayload>;
}> {
  const docId = params.explicitDocId ?? createId('doc');
  if (params.explicitDocId) {
    const existing = await deps.draftStore.getDraft(docId);
    if (existing && !isDraftInScope(existing, deps.draftScope)) {
      throw new Error(
        `Draft ID "${docId}" belongs to scope "${existing.scope ?? 'standalone'}" and cannot be overwritten from "${deps.draftScope}".`,
      );
    }
  }
  const lease = await deps.env.acquireDocLock(docId);
  if (!lease.acquired) throw new Error(`Failed to acquire Web Lock for new document "${docId}".`);
  const record = buildDraftRecord(
    docId,
    params.doc,
    deps,
    params.source !== 'file',
    params.fileName,
    params.fileHandle,
    params.lastSavedDiskHash,
    deps.now(),
    params.source,
    params.appState,
  );
  await deps.draftStore.putDraft(record);
  return { lease, record };
}

/** Persists the current active snapshot document (and `appState`) to IDB and returns the timestamp. */
export async function persistActiveSnapshotDraft<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  snapshot: SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
): Promise<string | null> {
  if (!snapshot.docId || !snapshot.document || snapshot.readOnly) return null;
  const updatedAt = deps.now();
  const record = buildDraftRecord(
    snapshot.docId,
    snapshot.document,
    deps,
    snapshot.dirty,
    snapshot.fileName,
    snapshot.fileHandle,
    snapshot.lastSavedDiskHash,
    updatedAt,
    snapshot.source ?? 'local',
    snapshot.appState,
  );
  await deps.draftStore.putDraft(record);
  return updatedAt;
}

/** Lists stored drafts belonging to `deps.draftScope` (treating `undefined` as `'standalone'`). */
export async function listScopedDrafts<TDoc, TMeta, TPayload extends SessionPayload, TDraftExtras>(
  deps: Pick<SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>, 'draftStore' | 'draftScope'>,
): Promise<DraftRecord<TDoc, TDraftExtras, TPayload>[]> {
  if (deps.draftStore.listDraftsByScope) {
    return deps.draftStore.listDraftsByScope(deps.draftScope);
  }
  const all = await deps.draftStore.listDrafts();
  return all.filter((draft) => (draft.scope ?? 'standalone') === deps.draftScope);
}

/** Resolves `openDoc` lock acquisition, missing-draft handling, and background disk checks. */
export async function performOpenDoc<TDoc, TMeta, TPayload extends SessionPayload, TDraftExtras>(
  docId: string,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
): Promise<
  | { readonly kind: 'missing' }
  | {
      readonly kind: 'tab_lock_conflict';
      readonly draft: DraftRecord<TDoc, TDraftExtras, TPayload>;
    }
  | {
      readonly kind: 'disk_conflict';
      readonly draft: DraftRecord<TDoc, TDraftExtras, TPayload>;
      readonly lease: DocLockLease;
      readonly conflict: ConflictPromptState<TDoc, TPayload>;
    }
  | {
      readonly kind: 'ready';
      readonly draft: DraftRecord<TDoc, TDraftExtras, TPayload>;
      readonly lease: DocLockLease;
    }
> {
  const draft = await deps.draftStore.getDraft(docId);
  if (!draft || !isDraftInScope(draft, deps.draftScope)) return { kind: 'missing' };

  await deps.codec.validateDocument?.(draft.document);

  const lease = await deps.env.acquireDocLock(docId);
  if (!lease.acquired) return { kind: 'tab_lock_conflict', draft };

  const externalConflict = await checkBackgroundDiskChange(draft, deps);
  if (externalConflict) {
    return { kind: 'disk_conflict', draft, lease, conflict: externalConflict };
  }
  return { kind: 'ready', draft, lease };
}

/** Deletes a draft from IDB after confirming no sibling tab holds a live lock on `docId`. */
export async function performGuardedDraftDelete<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  docId: string,
  currentDocId: string | null,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
): Promise<{ readonly blocked: boolean }> {
  const targetDraft = await deps.draftStore.getDraft(docId);
  if (!targetDraft || !isDraftInScope(targetDraft, deps.draftScope)) {
    return { blocked: false };
  }
  const openDocIds = await deps.presence.collectOpenDocIds(deps.env);
  if (openDocIds.has(docId) && docId !== currentDocId) {
    return { blocked: true };
  }
  const extract = deps.codec.extractAssetIds;
  const fn = extract ? (doc: TDoc) => extract(doc) : undefined;
  await deleteDraftWithAssetGc(deps.draftStore, deps.assetStore, docId, fn, deps.draftScope);
  return { blocked: false };
}

/**
 * Searches `draftStore` for an existing draft whose `fileHandle` matches `handle`
 * via Chromium's `FileSystemFileHandle.isSameEntry()` guard.
 */
export async function findMatchingDraftByHandle<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
  handle: AppFileHandle<TPayload> | null,
): Promise<DraftRecord<TDoc, TDraftExtras, TPayload> | null> {
  if (!handle || typeof handle.isSameEntry !== 'function') return null;
  const drafts = await listScopedDrafts(deps);
  for (const draft of drafts) {
    if (!draft.fileHandle) continue;
    if (await handle.isSameEntry(draft.fileHandle)) {
      return draft;
    }
  }
  return null;
}

/**
 * Prunes expired `'embedded'` drafts during `boot()` while protecting `urlDocId` and
 * any document currently open in sibling tabs.
 */
export async function pruneExpiredEmbeddedDraftsOnBoot<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
  maxAgeMs: number | undefined,
  urlDocId: string | null,
): Promise<void> {
  if (maxAgeMs === undefined || !Number.isFinite(maxAgeMs) || maxAgeMs < 0) return;
  const openDocIds = await deps.presence.collectOpenDocIds(deps.env);
  const skipDocIds = new Set<string>(openDocIds);
  if (urlDocId) {
    skipDocIds.add(urlDocId);
  }
  const parsedNow = Date.parse(deps.now());
  const nowMs = Number.isFinite(parsedNow) ? parsedNow : Date.now();
  const extract = deps.codec.extractAssetIds;
  await pruneExpiredScopedDrafts(deps.draftStore, deps.assetStore, 'embedded', maxAgeMs, {
    nowMs,
    ...(extract ? { extractAssetIds: (doc: TDoc) => extract(doc) } : {}),
    skipDocIds,
  });
}

/**
 * Starts cross-tab presence tracking and registers visibility, pagehide, and launchQueue
 * lifecycle listeners, returning cleanup callbacks and a launch-handled getter.
 */
export function startSessionEnvironment<TDoc, TMeta, TPayload extends SessionPayload, TDraftExtras>(
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
  handlers: {
    readonly getActiveDocId: () => string | null;
    readonly isReadOnly: () => boolean;
    readonly isStartPicker: () => boolean;
    readonly onTakeoverRequested: () => void;
    readonly onRefreshDrafts: () => void;
    readonly onFlush: () => void;
    readonly onOpenExternalFile: (file: OpenedSessionFile<TPayload>) => void;
  },
): { readonly cleanups: Array<() => void>; readonly wasLaunchHandled: () => boolean } {
  deps.presence.start(deps.env, {
    getActiveDocId: handlers.getActiveDocId,
    isReadOnly: handlers.isReadOnly,
    onTakeoverRequested: handlers.onTakeoverRequested,
    onPresenceChanged: () => {
      if (handlers.isStartPicker()) handlers.onRefreshDrafts();
    },
  });
  const cleanups: Array<() => void> = [
    deps.env.onVisibilityHide(handlers.onFlush),
    deps.env.onPageHide(handlers.onFlush),
  ];
  let launchedHandled = false;
  if (deps.env.consumeLaunchQueue) {
    cleanups.push(
      deps.env.consumeLaunchQueue((files) => {
        if (!files[0]) return;
        launchedHandled = true;
        handlers.onOpenExternalFile(files[0]);
      }),
    );
  }
  return { cleanups, wasLaunchHandled: () => launchedHandled };
}

/** Builds a normalized {@link SessionDiskDeps} bundle from manager options. */
export function createSessionDiskDeps<TDoc, TMeta, TPayload extends SessionPayload, TDraftExtras>(
  options: DocumentSessionManagerOptions<TDoc, TMeta, TPayload, TDraftExtras>,
  presence: SessionPresenceTracker,
): SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras> {
  return {
    codec: options.codec,
    draftStore: options.draftStore,
    assetStore: options.assetStore ?? null,
    env: options.env,
    filePicker: options.filePicker,
    revisionStrategy: options.revisionStrategy ?? createContentHashRevisionStrategy<TPayload>(),
    fileExtension: options.fileExtension ?? '.json',
    draftScope: options.draftScope ?? 'standalone',
    presence,
    now: options.now ?? (() => new Date().toISOString()),
  };
}

/** Collects scoped IDB drafts and live cross-tab presence into `DraftSummary[]`. */
export async function listScopedDraftSummaries<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
  currentDocId: string | null,
): Promise<DraftSummary<TMeta>[]> {
  const [drafts, openDocIds] = await Promise.all([
    listScopedDrafts(deps),
    deps.presence.collectOpenDocIds(deps.env),
  ]);
  return deps.presence.buildDraftSummaries(
    drafts,
    openDocIds,
    currentDocId,
    deps.codec,
    deps.draftScope,
  );
}

/** Builds the start-picker error snapshot patch when a requested local draft ID is missing. */
export function buildMissingDraftPatch<TDoc, TMeta, TPayload extends SessionPayload, TDraftExtras>(
  docId: string,
): Partial<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>> {
  return {
    status: 'start_picker',
    docId: null,
    document: null,
    appState: undefined,
    error: `Draft "${docId}" was not found in local storage.`,
  };
}
