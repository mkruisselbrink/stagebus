// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Domain-agnostic file-system I/O, permission-guarded disk change detection,
 * save/save-as/overwrite, and reload-from-disk operations for `DocumentSessionManager`.
 */

import { createId } from '../utils/id.js';
import { slugifyFilename } from '../utils/slug.js';
import type { SessionFileMeta, SessionRevisionStrategy } from './revision-strategy.js';
import type { SessionPresenceTracker } from './session-presence.js';
import type {
  AppFileHandle,
  ConflictPromptState,
  DocLockLease,
  DocumentCodec,
  DraftRecord,
  DraftScope,
  FilePickerDriverLike,
  IdbAssetStoreLike,
  IdbDraftStoreLike,
  SessionEnvLike,
  SessionPayload,
  SessionStateSnapshot,
} from './session-types.js';

/** Shared dependency bundle passed by `DocumentSessionManager` to disk, draft, and conflict operations. */
export interface SessionDiskDeps<
  TDoc,
  TMeta = Record<string, unknown>,
  TPayload extends SessionPayload = string,
  TDraftExtras = undefined,
> {
  readonly codec: DocumentCodec<TDoc, TMeta, TPayload>;
  readonly draftStore: IdbDraftStoreLike<TDoc, TDraftExtras, TPayload>;
  readonly assetStore: IdbAssetStoreLike | null;
  readonly env: SessionEnvLike<TPayload>;
  readonly filePicker: FilePickerDriverLike<TPayload>;
  readonly revisionStrategy: SessionRevisionStrategy<TPayload>;
  readonly fileExtension: string;
  readonly draftScope: DraftScope;
  readonly presence: SessionPresenceTracker;
  readonly now: () => string;
}

/** Result of an explicit disk save (`saveToDisk` / `saveAsToDisk` / `overwriteDisk`). */
export type DiskSaveOutcome<TDoc, TPayload extends SessionPayload = string> =
  | { readonly kind: 'cancelled' }
  | { readonly kind: 'conflict'; readonly conflict: ConflictPromptState<TDoc, TPayload> }
  | {
      readonly kind: 'saved';
      readonly fileName: string;
      readonly fileHandle: AppFileHandle<TPayload> | null;
      readonly diskHash: string;
      readonly updatedAt: string;
    };

async function statHandleFileMetaIfReadable<TPayload extends SessionPayload>(
  handle: AppFileHandle<TPayload>,
): Promise<SessionFileMeta | undefined> {
  try {
    if (typeof handle.queryPermission === 'function') {
      const perm = await handle.queryPermission({ mode: 'read' });
      if (perm !== 'granted') return undefined;
    }
    const file = await handle.getFile();
    return {
      name: file.name ?? handle.name,
      lastModified: file.lastModified,
      size: file.size,
    };
  } catch {
    return undefined;
  }
}

async function persistSavedFileDraft<TDoc, TMeta, TPayload extends SessionPayload, TDraftExtras>(
  snapshot: SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
  serialized: TPayload,
  fileName: string,
  fileHandle: AppFileHandle<TPayload> | null,
  writeToStore: boolean,
  fileMeta?: SessionFileMeta,
): Promise<Extract<DiskSaveOutcome<TDoc, TPayload>, { readonly kind: 'saved' }>> {
  let resolvedMeta = fileMeta;
  if (deps.revisionStrategy.kind === 'opaque_etag' && fileHandle && !resolvedMeta) {
    resolvedMeta = await statHandleFileMetaIfReadable(fileHandle);
  }
  const diskHash = await deps.revisionStrategy.computeRevision(serialized, resolvedMeta);
  const updatedAt = deps.now();
  if (writeToStore && snapshot.docId && snapshot.document) {
    await deps.draftStore.putDraft({
      docId: snapshot.docId,
      title: deps.codec.getTitle(snapshot.document),
      document: snapshot.document,
      appState: undefined,
      dirty: false,
      fileName,
      fileHandle,
      lastSavedDiskHash: diskHash,
      updatedAt,
      source: 'file',
      scope: deps.draftScope,
    });
  }
  return { kind: 'saved', fileName, fileHandle, diskHash, updatedAt };
}

/** Executes `saveToDisk` against an existing `fileHandle` or delegates to `performSaveAsToDisk`. */
export async function performSaveToDisk<TDoc, TMeta, TPayload extends SessionPayload, TDraftExtras>(
  snapshot: SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
): Promise<DiskSaveOutcome<TDoc, TPayload>> {
  if (!snapshot.document || !snapshot.docId || snapshot.readOnly) {
    return { kind: 'cancelled' };
  }
  const handle = snapshot.fileHandle;
  if (!handle) {
    return performSaveAsToDisk(snapshot, deps);
  }

  const conflict = await checkExplicitSaveDiskConflict(
    snapshot.docId,
    snapshot.fileName,
    snapshot.lastSavedDiskHash,
    handle,
    deps,
  );
  if (conflict) {
    return { kind: 'conflict', conflict };
  }

  const serialized = await deps.codec.serialize(snapshot.document);
  const written = await deps.filePicker.saveFileToHandle(handle, serialized);
  if (!written) {
    return performSaveAsToDisk(snapshot, deps);
  }

  return persistSavedFileDraft(
    snapshot,
    deps,
    serialized,
    snapshot.fileName ?? handle.name,
    handle,
    true,
  );
}

/** Executes `saveAsToDisk` via `showSaveFilePicker` or browser download fallback. */
export async function performSaveAsToDisk<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  snapshot: SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
): Promise<DiskSaveOutcome<TDoc, TPayload>> {
  if (!snapshot.document || !snapshot.docId) {
    return { kind: 'cancelled' };
  }
  const serialized = await deps.codec.serialize(snapshot.document);
  const suggestedName = `${slugifyFilename(snapshot.title || 'document')}${deps.fileExtension}`;
  const result = await deps.filePicker.saveFileAs(serialized, suggestedName);
  if (!result.saved) {
    return { kind: 'cancelled' };
  }

  const fileName = result.fileName ?? snapshot.fileName ?? suggestedName;
  return persistSavedFileDraft(
    snapshot,
    deps,
    serialized,
    fileName,
    result.handle,
    !snapshot.readOnly,
    result.fileMeta,
  );
}

/** Overwrites the backing `fileHandle` during an external-change conflict resolution. */
export async function performOverwriteDisk<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  snapshot: SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
): Promise<DiskSaveOutcome<TDoc, TPayload>> {
  if (!snapshot.document || !snapshot.docId || !snapshot.fileHandle) {
    return { kind: 'cancelled' };
  }
  const serialized = await deps.codec.serialize(snapshot.document);
  const written = await deps.filePicker.saveFileToHandle(snapshot.fileHandle, serialized);
  if (!written) {
    return { kind: 'cancelled' };
  }

  return persistSavedFileDraft(
    snapshot,
    deps,
    serialized,
    snapshot.fileName ?? snapshot.fileHandle.name,
    snapshot.fileHandle,
    true,
  );
}

/**
 * Requests read permission (only on explicit user interaction) and reads payload +
 * metadata from `handle`. Throws if read permission is denied.
 */
export async function readHandlePayloadWithUserGesture<TPayload extends SessionPayload>(
  handle: AppFileHandle<TPayload>,
  filePicker: FilePickerDriverLike<TPayload>,
): Promise<{ readonly content: TPayload; readonly fileMeta?: SessionFileMeta }> {
  if (typeof handle.queryPermission === 'function') {
    let perm = await handle.queryPermission({ mode: 'read' });
    if (perm !== 'granted' && typeof handle.requestPermission === 'function') {
      perm = await handle.requestPermission({ mode: 'read' });
    }
    if (perm !== 'granted') {
      throw new Error('Read permission was denied for the backing file.');
    }
  }
  return filePicker.readFileFromHandle(handle);
}

/** Reads and parses a file handle on explicit reload, returning the updated `DraftRecord`. */
export async function readReloadedDraftFromHandle<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  docId: string,
  fileName: string | null,
  handle: AppFileHandle<TPayload>,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
): Promise<DraftRecord<TDoc, TDraftExtras, TPayload>> {
  const { content, fileMeta } = await readHandlePayloadWithUserGesture(handle, deps.filePicker);
  const parsed = await deps.codec.deserialize(content);
  const diskHash = await deps.revisionStrategy.computeRevision(content, fileMeta);
  return {
    docId,
    title: deps.codec.getTitle(parsed),
    document: parsed,
    appState: undefined,
    dirty: false,
    fileName: fileName ?? handle.name,
    fileHandle: handle,
    lastSavedDiskHash: diskHash,
    updatedAt: deps.now(),
    source: 'file',
    scope: deps.draftScope,
  };
}

/** Executes `reloadFromDisk()` for either a conflict `pendingFile` or active `fileHandle`. */
export async function performReloadFromDisk<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  snapshot: SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
  acquireOrReuseLease: (docId: string) => Promise<DocLockLease>,
): Promise<
  | { readonly kind: 'noop' }
  | { readonly kind: 'error'; readonly error: unknown }
  | { readonly kind: 'conflict'; readonly conflict: ConflictPromptState<TDoc, TPayload> }
  | { readonly kind: 'reloaded'; readonly record: DraftRecord<TDoc, TDraftExtras, TPayload> }
> {
  const conflict = snapshot.conflict;
  const pending = conflict?.pendingFile;
  if (pending) {
    let doc: TDoc;
    try {
      doc = conflict.conflictingDocument ?? (await deps.codec.deserialize(pending.content));
    } catch (error) {
      return { kind: 'error', error };
    }
    const targetDocId = pending.existingDraftDocId ?? snapshot.docId ?? createId('doc');
    const lease = await acquireOrReuseLease(targetDocId);
    if (!lease.acquired) {
      return {
        kind: 'conflict',
        conflict: {
          reason: 'tab_lock',
          docId: targetDocId,
          fileName: pending.name,
          conflictingDocument: doc,
          message: `"${pending.name}" is locked by another tab.`,
        },
      };
    }
    return {
      kind: 'reloaded',
      record: {
        docId: targetDocId,
        title: deps.codec.getTitle(doc),
        document: doc,
        appState: undefined,
        dirty: false,
        fileName: pending.name,
        fileHandle: pending.handle,
        lastSavedDiskHash: pending.diskHash,
        updatedAt: deps.now(),
        source: 'file',
        scope: deps.draftScope,
      },
    };
  }

  const { fileHandle: handle, docId, fileName } = snapshot;
  if (!handle || !docId) return { kind: 'noop' };
  try {
    const record = await readReloadedDraftFromHandle(docId, fileName, handle, deps);
    return { kind: 'reloaded', record };
  } catch (error) {
    return { kind: 'error', error };
  }
}

async function detectDiskRevisionMismatch<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  docId: string,
  fileName: string | null,
  lastSavedDiskHash: string,
  handle: AppFileHandle<TPayload>,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
  message: string,
): Promise<ConflictPromptState<TDoc, TPayload> | null> {
  const resolvedName = fileName ?? handle.name;
  if (deps.revisionStrategy.kind === 'opaque_etag') {
    const file = await handle.getFile();
    const statMeta: SessionFileMeta = {
      name: file.name ?? handle.name,
      lastModified: file.lastModified,
      size: file.size,
    };
    const statRevision = await deps.revisionStrategy.computeRevision(undefined, statMeta);
    if (deps.revisionStrategy.revisionsMatch(statRevision, lastSavedDiskHash)) {
      return null;
    }
    const { content, fileMeta } = await deps.filePicker.readFileFromHandle(handle);
    const mergedMeta = fileMeta ?? statMeta;
    const diskHash = await deps.revisionStrategy.computeRevision(content, mergedMeta);
    return {
      reason: 'external_disk_change',
      docId,
      fileName: resolvedName,
      pendingFile: {
        name: resolvedName,
        content,
        handle,
        diskHash,
        fileMeta: mergedMeta,
        existingDraftDocId: docId,
      },
      message,
    };
  }

  const { content, fileMeta } = await deps.filePicker.readFileFromHandle(handle);
  const currentRevision = await deps.revisionStrategy.computeRevision(content, fileMeta);
  if (deps.revisionStrategy.revisionsMatch(currentRevision, lastSavedDiskHash)) {
    return null;
  }

  return {
    reason: 'external_disk_change',
    docId,
    fileName: resolvedName,
    pendingFile: {
      name: resolvedName,
      content,
      handle,
      diskHash: currentRevision,
      ...(fileMeta ? { fileMeta } : {}),
      existingDraftDocId: docId,
    },
    message,
  };
}

/**
 * Safely checks whether a persisted `fileHandle` changed on disk during background tab reload.
 * Strictly verifies `queryPermission({ mode: 'read' }) === 'granted'` before calling `getFile()`
 * so Chromium `'prompt'` handles after restart never throw `NotAllowedError`.
 */
export async function checkBackgroundDiskChange<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  draft: DraftRecord<TDoc, TDraftExtras, TPayload>,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
): Promise<ConflictPromptState<TDoc, TPayload> | null> {
  const handle = draft.fileHandle;
  if (!handle || !draft.lastSavedDiskHash) return null;
  if (typeof handle.queryPermission !== 'function') return null;

  const permission = await handle.queryPermission({ mode: 'read' });
  if (permission !== 'granted') {
    return null;
  }

  const fileName = draft.fileName ?? handle.name;
  return detectDiskRevisionMismatch(
    draft.docId,
    draft.fileName,
    draft.lastSavedDiskHash,
    handle,
    deps,
    `"${fileName}" changed on disk since the last save.`,
  );
}

/**
 * Checks on explicit user save whether the backing disk file was modified
 * outside this tab by comparing `lastSavedDiskHash` with the current file revision.
 */
export async function checkExplicitSaveDiskConflict<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  docId: string,
  fileName: string | null,
  lastSavedDiskHash: string | null,
  handle: AppFileHandle<TPayload>,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
): Promise<ConflictPromptState<TDoc, TPayload> | null> {
  if (!lastSavedDiskHash) return null;

  let canRead = typeof handle.queryPermission !== 'function';
  if (!canRead && typeof handle.queryPermission === 'function') {
    let perm = await handle.queryPermission({ mode: 'read' });
    if (perm !== 'granted' && typeof handle.requestPermission === 'function') {
      perm = await handle.requestPermission({ mode: 'read' });
    }
    canRead = perm === 'granted';
  }
  if (!canRead) return null;

  const resolvedName = fileName ?? handle.name;
  return detectDiskRevisionMismatch(
    docId,
    fileName,
    lastSavedDiskHash,
    handle,
    deps,
    `"${resolvedName}" was modified on disk outside this tab.`,
  );
}

/** Projects a `DiskSaveOutcome` `'saved'` patch into `SessionStateSnapshot`. */
export function projectDiskSavedSnapshotPatch<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  outcome: Extract<DiskSaveOutcome<TDoc, TPayload>, { readonly kind: 'saved' }>,
): Partial<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>> {
  return {
    status: 'ready',
    appState: undefined,
    dirty: false,
    readOnly: false,
    readOnlyReason: null,
    fileName: outcome.fileName,
    fileHandle: outcome.fileHandle,
    lastSavedDiskHash: outcome.diskHash,
    updatedAt: outcome.updatedAt,
    lastSavedAt: outcome.updatedAt,
    source: 'file',
    conflict: null,
    error: null,
  };
}
