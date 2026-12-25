// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Domain-agnostic conflict evaluation, `same_file` / `tab_lock` / `external_disk_change`
 * patch projection, external merge persistence, read-only fallback, and peer lock takeover.
 */

import type { SessionDiskDeps } from './session-disk-io.js';
import {
  buildDraftRecord,
  buildReloadedDraftRecord,
  findMatchingDraftByHandle,
  isDraftInScope,
  projectDraftSnapshotFields,
} from './session-draft-lifecycle.js';
import type {
  AppFileHandle,
  ConflictPromptState,
  DocLockLease,
  DraftRecord,
  ExternalMergeResult,
  OpenedSessionFile,
  SessionPayload,
  SessionStateSnapshot,
} from './session-types.js';

/** Outcome returned by {@link evaluateExternalFileOpen} for session transition handling. */
export type ExternalFileEvaluation<
  TDoc,
  TDraftExtras = undefined,
  TPayload extends SessionPayload = string,
> =
  | {
      readonly kind: 'create_new';
      readonly parsed: TDoc;
      readonly diskHash: string;
    }
  | {
      readonly kind: 'conflict';
      readonly conflict: ConflictPromptState<TDoc, TPayload>;
      readonly openDocFirst?: string;
    }
  | {
      readonly kind: 'refresh_existing';
      readonly draft: DraftRecord<TDoc, TDraftExtras, TPayload>;
    };

/**
 * Evaluates an opened file against existing IDB drafts and live open tabs
 * to detect `'same_file'` or dirty-draft `'external_disk_change'` conflicts.
 */
export async function evaluateExternalFileOpen<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  file: OpenedSessionFile<TPayload>,
  parsed: TDoc,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
  openDocIds: ReadonlySet<string>,
  currentDocId: string | null,
): Promise<ExternalFileEvaluation<TDoc, TDraftExtras, TPayload>> {
  const diskHash = await deps.revisionStrategy.computeRevision(file.content, file.fileMeta);
  const matched = await findMatchingDraftByHandle(deps, file.handle);
  if (!matched) {
    return { kind: 'create_new', parsed, diskHash };
  }

  const pendingFile = {
    name: file.name,
    content: file.content,
    handle: file.handle,
    diskHash,
    ...(file.fileMeta ? { fileMeta: file.fileMeta } : {}),
    existingDraftDocId: matched.docId,
  };

  if (openDocIds.has(matched.docId) && matched.docId !== currentDocId) {
    return {
      kind: 'conflict',
      conflict: {
        reason: 'same_file',
        docId: matched.docId,
        fileName: file.name,
        conflictingDocument: parsed,
        pendingFile,
        message: `"${file.name}" is already open in another tab.`,
      },
    };
  }

  if (matched.dirty) {
    return {
      kind: 'conflict',
      openDocFirst: matched.docId,
      conflict: {
        reason: 'external_disk_change',
        docId: matched.docId,
        fileName: file.name,
        conflictingDocument: parsed,
        pendingFile,
        message: `"${file.name}" has unsaved local edits. Choose whether to reload from disk or open as a copy.`,
      },
    };
  }

  return {
    kind: 'refresh_existing',
    draft: {
      ...matched,
      title: deps.codec.getTitle(parsed),
      document: parsed,
      appState: undefined,
      dirty: false,
      fileName: file.name,
      fileHandle: file.handle,
      lastSavedDiskHash: diskHash,
      updatedAt: deps.now(),
      source: 'file',
      scope: matched.scope ?? deps.draftScope,
    },
  };
}

/** Parses and evaluates an external file open request against existing drafts and open tabs. */
export async function prepareExternalFileOpen<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  file: OpenedSessionFile<TPayload>,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
  currentDocId: string | null,
): Promise<
  | ExternalFileEvaluation<TDoc, TDraftExtras, TPayload>
  | { readonly kind: 'error'; readonly error: unknown }
> {
  let parsed: TDoc;
  try {
    parsed = await deps.codec.deserialize(file.content);
  } catch (error) {
    return { kind: 'error', error };
  }
  const openIds = await deps.presence.collectOpenDocIds(deps.env);
  return evaluateExternalFileOpen(file, parsed, deps, openIds, currentDocId);
}

/**
 * Safely parses a `PendingDiskFileInfo` (reusing `conflictingDocument` when present)
 * so corrupt disk payloads yield a structured error rather than throwing unhandled rejections.
 */
export async function parseConflictPendingDocument<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  conflict: ConflictPromptState<TDoc, TPayload>,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
): Promise<
  { readonly ok: true; readonly doc: TDoc } | { readonly ok: false; readonly error: unknown }
> {
  const pending = conflict.pendingFile;
  if (!pending) {
    return { ok: false, error: new Error('No pending file payload to parse.') };
  }
  try {
    const doc = conflict.conflictingDocument ?? (await deps.codec.deserialize(pending.content));
    return { ok: true, doc };
  } catch (error) {
    return { ok: false, error };
  }
}

/**
 * Hydrates the authoritative `DraftRecord` after `takeOver()` acquires `targetDocId`'s lock
 * for either a `'tab_lock'` or `'same_file'` conflict.
 */
export async function resolveTakeOverDraftRecord<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  targetDocId: string,
  conflict: ConflictPromptState<TDoc, TPayload> | null,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
): Promise<
  | { readonly kind: 'hydrated'; readonly record: DraftRecord<TDoc, TDraftExtras, TPayload> }
  | {
      readonly kind: 'activate_existing';
      readonly record: DraftRecord<TDoc, TDraftExtras, TPayload>;
    }
  | { readonly kind: 'none' }
  | { readonly kind: 'error'; readonly error: unknown }
> {
  const rawExisting = await deps.draftStore.getDraft(targetDocId);
  const existing =
    rawExisting && isDraftInScope(rawExisting, deps.draftScope) ? rawExisting : undefined;
  if (conflict?.reason === 'same_file' && conflict.pendingFile) {
    const parsed = await parseConflictPendingDocument(conflict, deps);
    if (!parsed.ok) {
      return { kind: 'error', error: parsed.error };
    }
    const pending = conflict.pendingFile;
    if (
      existing?.dirty &&
      deps.revisionStrategy.revisionsMatch(existing.lastSavedDiskHash, pending.diskHash)
    ) {
      const merged: DraftRecord<TDoc, TDraftExtras, TPayload> = {
        ...existing,
        fileName: pending.name,
        fileHandle: pending.handle,
        scope: existing.scope ?? deps.draftScope,
      };
      await deps.draftStore.putDraft(merged);
      return { kind: 'hydrated', record: merged };
    }
    const record = buildReloadedDraftRecord(
      targetDocId,
      parsed.doc,
      deps,
      pending.name,
      pending.handle,
      pending.diskHash,
      deps.now(),
    );
    await deps.draftStore.putDraft(record);
    return { kind: 'hydrated', record };
  }

  if (existing) {
    return { kind: 'activate_existing', record: existing };
  }
  return { kind: 'none' };
}

/** Executes peer lock takeover and hydrates the resulting draft state. */
export async function performTakeOver<TDoc, TMeta, TPayload extends SessionPayload, TDraftExtras>(
  snapshot: SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
): Promise<
  | { readonly kind: 'noop' }
  | { readonly kind: 'error'; readonly error: unknown }
  | {
      readonly kind: 'acquired';
      readonly docId: string;
      readonly lease: DocLockLease;
      readonly record: DraftRecord<TDoc, TDraftExtras, TPayload> | null;
    }
> {
  const conflict = snapshot.conflict;
  const targetDocId = conflict?.docId ?? snapshot.docId;
  if (!targetDocId) return { kind: 'noop' };

  deps.presence.requestTakeover(targetDocId);
  let lease: DocLockLease = { acquired: false, release: () => {} };
  for (let attempt = 0; attempt < 60; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 25));
    lease = await deps.env.acquireDocLock(targetDocId);
    if (lease.acquired) break;
  }
  if (!lease.acquired) {
    return {
      kind: 'error',
      error:
        'Could not take over editing because the other tab did not release its lock in time. Close the other tab or choose Open as Copy.',
    };
  }

  const resolved = await resolveTakeOverDraftRecord(targetDocId, conflict, deps);
  if (resolved.kind === 'error') {
    lease.release();
    return { kind: 'error', error: resolved.error };
  }
  const record =
    resolved.kind === 'hydrated' || resolved.kind === 'activate_existing' ? resolved.record : null;
  return { kind: 'acquired', docId: targetDocId, lease, record };
}

/** Builds the ready snapshot patch after peer lock takeover succeeds. */
export function buildTakeOverPatch<TDoc, TMeta, TPayload extends SessionPayload, TDraftExtras>(
  record: DraftRecord<TDoc, TDraftExtras, TPayload> | null,
): Partial<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>> {
  if (record) {
    return {
      docId: record.docId,
      document: record.document,
      appState: record.appState,
      title: record.title,
      dirty: record.dirty,
      readOnly: false,
      readOnlyReason: null,
      fileName: record.fileName,
      fileHandle: record.fileHandle ?? null,
      lastSavedDiskHash: record.lastSavedDiskHash,
      updatedAt: record.updatedAt,
      source: record.source,
      status: 'ready',
      conflict: null,
      error: null,
    };
  }
  return { status: 'ready', readOnly: false, readOnlyReason: null, conflict: null, error: null };
}

/** Resolves `viewReadOnly` patch state for both `tab_lock` and `same_file` conflicts. */
export async function resolveViewReadOnlyPatch<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  conflict: ConflictPromptState<TDoc, TPayload>,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
): Promise<{
  readonly patch: Partial<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>>;
  readonly replacedDoc: TDoc | null;
}> {
  const pending = conflict.pendingFile;
  if (!pending) {
    return {
      patch: {
        status: 'read_only',
        readOnly: true,
        readOnlyReason: 'duplicate_tab',
        conflict: null,
        error: null,
      },
      replacedDoc: null,
    };
  }
  const parsed = await parseConflictPendingDocument(conflict, deps);
  if (!parsed.ok) {
    return {
      patch: {
        conflict: null,
        error: parsed.error instanceof Error ? parsed.error.message : String(parsed.error),
        errorCause: parsed.error,
      },
      replacedDoc: null,
    };
  }
  return {
    patch: projectPendingReadOnlyPatch<TDoc, TMeta, TPayload, TDraftExtras>(
      conflict.docId,
      parsed.doc,
      deps,
      pending.name,
      pending.handle,
      pending.diskHash,
    ),
    replacedDoc: parsed.doc,
  };
}

/** Projects a pending-file conflict into a read-only `SessionStateSnapshot` patch. */
export function projectPendingReadOnlyPatch<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  docId: string,
  parsed: TDoc,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
  name: string,
  handle: AppFileHandle<TPayload> | null,
  diskHash: string,
): Partial<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>> {
  return {
    status: 'read_only',
    docId,
    document: parsed,
    appState: undefined,
    title: deps.codec.getTitle(parsed),
    dirty: false,
    readOnly: true,
    fileName: name,
    fileHandle: handle,
    lastSavedDiskHash: diskHash,
    updatedAt: deps.now(),
    source: 'file',
    conflict: null,
    error: null,
  };
}

/**
 * Validates and persists a caller-merged document resolving an `'external_disk_change'`
 * conflict, returning the resulting snapshot patch and `ExternalMergeResult`.
 */
export async function performExternalConflictMerge<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  snapshot: SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>,
  deps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>,
  document: TDoc,
  options?: {
    readonly appState?: TDraftExtras;
    readonly appliedCount?: number;
    readonly failedItems?: readonly unknown[];
  },
): Promise<{
  readonly patch: Partial<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>>;
  readonly result: ExternalMergeResult;
}> {
  if (!snapshot.docId || !snapshot.conflict) {
    throw new Error('Cannot resolve external conflict when no active conflict exists.');
  }
  if (snapshot.conflict.reason !== 'external_disk_change') {
    throw new Error(
      `resolveExternalConflictWithDocument requires an "external_disk_change" conflict (received "${snapshot.conflict.reason}").`,
    );
  }

  const pending = snapshot.conflict.pendingFile;
  const fileName = pending?.name ?? snapshot.fileName;
  const fileHandle = pending?.handle ?? snapshot.fileHandle;
  const lastSavedDiskHash = pending?.diskHash ?? snapshot.lastSavedDiskHash;
  const updatedAt = deps.now();
  const title = deps.codec.getTitle(document);
  const source = snapshot.source ?? 'file';

  const record = buildDraftRecord(
    snapshot.docId,
    document,
    deps,
    true,
    fileName,
    fileHandle,
    lastSavedDiskHash,
    updatedAt,
    source,
    options?.appState,
  );
  await deps.draftStore.putDraft(record);

  const failedItems = options?.failedItems;
  const result: ExternalMergeResult = {
    status: failedItems && failedItems.length > 0 ? 'partial' : 'merged',
    ...(options?.appliedCount !== undefined ? { appliedCount: options.appliedCount } : {}),
    ...(failedItems !== undefined ? { failedItems } : {}),
  };

  return {
    patch: {
      status: 'ready',
      document,
      appState: options?.appState,
      title,
      dirty: true,
      readOnly: false,
      readOnlyReason: null,
      fileName,
      fileHandle,
      lastSavedDiskHash,
      updatedAt,
      source,
      conflict: null,
      error: null,
    },
    result,
  };
}

/** Builds the `'conflict'` snapshot patch for a `'tab_lock'` conflict on `openDoc`. */
export function buildTabLockConflictPatch<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(
  draft: DraftRecord<TDoc, TDraftExtras, TPayload>,
): Partial<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>> {
  return {
    ...projectDraftSnapshotFields<TDoc, TMeta, TPayload, TDraftExtras>(draft, true),
    status: 'conflict',
    conflict: {
      reason: 'tab_lock',
      docId: draft.docId,
      fileName: draft.fileName,
      message: `"${draft.title}" is already open in another tab.`,
    },
    error: null,
  };
}

/** Builds the active-conflict snapshot patch when a local draft has a background disk conflict. */
export function buildDiskConflictPatch<TDoc, TMeta, TPayload extends SessionPayload, TDraftExtras>(
  draft: DraftRecord<TDoc, TDraftExtras, TPayload>,
  conflict: ConflictPromptState<TDoc, TPayload>,
): Partial<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>> {
  return {
    ...projectDraftSnapshotFields<TDoc, TMeta, TPayload, TDraftExtras>(draft, false),
    status: 'conflict',
    conflict,
    error: null,
  };
}

/** Builds the ready/read_only snapshot patch when dismissing an external disk-change conflict. */
export function buildExternalConflictDismissPatch<
  TDoc,
  TMeta,
  TPayload extends SessionPayload,
  TDraftExtras,
>(readOnly: boolean): Partial<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>> {
  return {
    status: readOnly ? 'read_only' : 'ready',
    conflict: null,
    error: null,
  };
}
