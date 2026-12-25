// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Domain-agnostic multi-tab document session lifecycle manager (`DocumentSessionManager`):
 * bare `/` Start Picker, `?doc=<uuid>` per-tab URL binding, non-blocking Web Locks,
 * `BroadcastChannel` presence, 400 ms IDB crash-recovery autosave, pluggable revision
 * strategies, and partial-merge external conflict resolution.
 */

import { DebouncedAutosave } from '../state/debounced-autosave.js';
import {
  buildDiskConflictPatch,
  buildExternalConflictDismissPatch,
  buildTabLockConflictPatch,
  buildTakeOverPatch,
  performExternalConflictMerge,
  performTakeOver,
  prepareExternalFileOpen,
  resolveViewReadOnlyPatch,
} from './session-conflict-resolution.js';
import {
  performOverwriteDisk,
  performReloadFromDisk,
  performSaveAsToDisk,
  performSaveToDisk,
  projectDiskSavedSnapshotPatch,
  type DiskSaveOutcome,
  type SessionDiskDeps,
} from './session-disk-io.js';
import {
  buildActivatedDraftPatch,
  buildMissingDraftPatch,
  createInitialSessionSnapshot,
  createSessionDiskDeps,
  listScopedDraftSummaries,
  performCreateDraft,
  performGuardedDraftDelete,
  performOpenDoc,
  persistActiveSnapshotDraft,
  prepareClonedDraftById,
  prepareCopiedDocument,
  pruneExpiredEmbeddedDraftsOnBoot,
  startSessionEnvironment,
} from './session-draft-lifecycle.js';
import { DEFAULT_SESSION_CHANNEL, SessionPresenceTracker } from './session-presence.js';
import type {
  AppFileHandle,
  DocLockLease,
  DocumentReplacedReason,
  DocumentSessionManagerOptions,
  DraftSource,
  DraftSummary,
  ExternalMergeResult,
  OpenedSessionFile,
  SessionPayload,
  SessionStateListener,
  SessionStateSnapshot,
} from './session-types.js';

/** Default debounce delay (ms) for silent IndexedDB crash-recovery writes. */
export const DEFAULT_AUTOSAVE_DELAY_MS = 400;

/**
 * Coordinates multi-tab offline document sessions over IndexedDB, Web Locks,
 * `BroadcastChannel`, and File System Access handles without domain coupling.
 */
export class DocumentSessionManager<
  TDoc,
  TMeta = Record<string, unknown>,
  TPayload extends SessionPayload = string,
  TDraftExtras = undefined,
> {
  private readonly autosave: DebouncedAutosave;
  private readonly presence: SessionPresenceTracker;
  private readonly diskDeps: SessionDiskDeps<TDoc, TMeta, TPayload, TDraftExtras>;
  private readonly listeners = new Set<SessionStateListener<TDoc, TMeta, TPayload, TDraftExtras>>();
  private readonly cleanupCallbacks: Array<() => void> = [];
  private readonly pruneEmbeddedDraftsMaxAgeMs?: number;
  private readonly onDocumentReplaced?: (doc: TDoc | null, reason: DocumentReplacedReason) => void;

  private snapshot = createInitialSessionSnapshot<TDoc, TMeta, TPayload, TDraftExtras>();
  private currentLease: DocLockLease | null = null;
  private transitionChain: Promise<unknown> = Promise.resolve();
  private booted = false;
  private disposed = false;

  constructor(options: DocumentSessionManagerOptions<TDoc, TMeta, TPayload, TDraftExtras>) {
    this.presence = new SessionPresenceTracker(options.channelName ?? DEFAULT_SESSION_CHANNEL);
    this.diskDeps = createSessionDiskDeps(options, this.presence);
    this.pruneEmbeddedDraftsMaxAgeMs = options.pruneEmbeddedDraftsMaxAgeMs;
    this.onDocumentReplaced = options.onDocumentReplaced;
    this.autosave = new DebouncedAutosave({
      delayMs: options.autosaveDelayMs ?? DEFAULT_AUTOSAVE_DELAY_MS,
      save: () => this.persistCurrentDraft(),
      onError: (err) => this.setError(err),
    });
  }

  /** Returns the latest immutable session snapshot. */
  public getSnapshot(): SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras> {
    return this.snapshot;
  }

  /** Subscribes to session state changes; returns an unsubscribe callback. */
  public subscribe(
    listener: SessionStateListener<TDoc, TMeta, TPayload, TDraftExtras>,
  ): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  /** Initializes environment hooks, `BroadcastChannel`, `launchQueue`, and initial route state. */
  public boot(): Promise<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>> {
    return this.runTransition(async () => {
      if (this.booted || this.disposed) return this.snapshot;
      this.booted = true;
      const { cleanups, wasLaunchHandled } = startSessionEnvironment(this.diskDeps, {
        getActiveDocId: () => this.snapshot.docId,
        isReadOnly: () => this.snapshot.readOnly,
        isStartPicker: () => this.snapshot.status === 'start_picker',
        onTakeoverRequested: () => void this.yieldLockToPeer(),
        onRefreshDrafts: () => void this.refreshDrafts(),
        onFlush: () => void this.flushNow(),
        onOpenExternalFile: (file) => void this.openExternalFile(file),
      });
      this.cleanupCallbacks.push(...cleanups);
      if (wasLaunchHandled()) return this.snapshot;

      const urlDocId = this.diskDeps.env.getDocIdFromUrl();
      await pruneExpiredEmbeddedDraftsOnBoot(
        this.diskDeps,
        this.pruneEmbeddedDraftsMaxAgeMs,
        urlDocId,
      );
      if (urlDocId) return this.openDocInternal(urlDocId);
      await this.refreshDrafts();
      return this.snapshot;
    });
  }

  /** Refreshes the Start / Recent Documents list from IDB with live `openInOtherTab` flags. */
  public async refreshDrafts(): Promise<readonly DraftSummary<TMeta>[]> {
    const recentDrafts = await listScopedDraftSummaries(this.diskDeps, this.snapshot.docId);
    this.patchSnapshot({ recentDrafts });
    return recentDrafts;
  }

  /** Creates a brand-new blank document (via `codec.createEmpty`) and binds this tab to it. */
  public newDoc(
    title?: string,
  ): Promise<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>> {
    return this.runActiveTransition(async () => {
      if (!this.diskDeps.codec.createEmpty) {
        throw new Error('DocumentCodec.createEmpty is required to create a blank document.');
      }
      return this.createAndActivateDraft(this.diskDeps.codec.createEmpty(title), 'local', 'new');
    });
  }

  /** Activates a caller-provided template document as a fresh local draft and binds `?doc=<uuid>`. */
  public openFromTemplate(
    doc: TDoc,
  ): Promise<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>> {
    return this.runActiveTransition(() => this.createAndActivateDraft(doc, 'template', 'template'));
  }

  /** Opens an existing IDB draft by `docId`, guarding against duplicate tabs and disk changes. */
  public openDoc(
    docId: string,
  ): Promise<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>> {
    return this.runActiveTransition(() => this.openDocInternal(docId));
  }

  /** Clones an existing IDB draft (including any referenced assets) into a fresh local draft. */
  public cloneDraft(
    docId: string,
    transform?: (doc: TDoc) => TDoc,
  ): Promise<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>> {
    return this.runActiveTransition(async () => {
      const cloned = await prepareClonedDraftById(docId, this.diskDeps, transform);
      if (!cloned) {
        this.setError('That local draft could not be found.');
        return this.snapshot;
      }
      return this.createAndActivateDraft(cloned.copiedDoc, 'local', 'copy', {
        explicitDocId: cloned.newDocId,
      });
    });
  }

  /** Opens a file via `FilePickerDriverLike` and runs duplicate-file detection. */
  public async openFileFromPicker(): Promise<
    SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>
  > {
    const file = await this.diskDeps.filePicker.openFile();
    return file ? this.openExternalFile(file) : this.snapshot;
  }

  /** Opens a file provided externally (picker or PWA `launchQueue`), guarding against same-file conflicts. */
  public openExternalFile(
    file: OpenedSessionFile<TPayload>,
  ): Promise<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>> {
    return this.runActiveTransition(async () => {
      const outcome = await prepareExternalFileOpen(file, this.diskDeps, this.snapshot.docId);
      if (outcome.kind === 'error') {
        this.setError(outcome.error);
        return this.snapshot;
      }
      if (outcome.kind === 'create_new') {
        return this.createAndActivateDraft(outcome.parsed, 'file', 'file', {
          fileName: file.name,
          fileHandle: file.handle,
          lastSavedDiskHash: outcome.diskHash,
        });
      }
      if (outcome.kind === 'conflict') {
        if (outcome.openDocFirst) await this.openDocInternal(outcome.openDocFirst);
        if (this.snapshot.status !== 'conflict') {
          this.patchSnapshot({ status: 'conflict', conflict: outcome.conflict, error: null });
        }
        return this.snapshot;
      }
      await this.diskDeps.draftStore.putDraft(outcome.draft);
      if (outcome.draft.docId !== this.snapshot.docId) {
        return this.openDocInternal(outcome.draft.docId);
      }
      this.patchSnapshot(buildActivatedDraftPatch(outcome.draft, this.snapshot.readOnly));
      this.onDocumentReplaced?.(outcome.draft.document, 'file');
      return this.snapshot;
    });
  }

  /**
   * Records an edit to the active document (optionally setting or clearing `appState`)
   * and schedules a debounced IDB draft save. Preserves `snapshot.appState` when called
   * with 1 argument; sets or clears `snapshot.appState` when called with 2 arguments.
   */
  public updateDocument(document: TDoc, ...appStateArgs: [] | [TDraftExtras | undefined]): void {
    this.applyReadyEdit({
      document,
      ...(appStateArgs.length > 0 ? { appState: appStateArgs[0] } : {}),
      title: this.diskDeps.codec.getTitle(document),
    });
  }

  /** Updates or clears `appState` (`TDraftExtras`), marks dirty, and schedules debounced autosave. */
  public updateAppState(appState: TDraftExtras | undefined): void {
    this.applyReadyEdit({ appState });
  }

  /** Immediately flushes any pending debounced IDB crash-recovery write. */
  public async flushNow(): Promise<void> {
    if (this.autosave.pending) await this.autosave.flush();
    else if (this.snapshot.status === 'ready' && !this.snapshot.readOnly && this.snapshot.docId) {
      await this.persistCurrentDraft();
    }
  }

  /** Explicitly saves the active document to its backing file (or prompts Save As). */
  public saveToDisk(): Promise<boolean> {
    return this.runDiskSave(true, () => performSaveToDisk(this.snapshot, this.diskDeps));
  }

  /** Saves the active document to a new file (or downloads in fallback browsers). */
  public saveAsToDisk(): Promise<boolean> {
    return this.runDiskSave(true, () => performSaveAsToDisk(this.snapshot, this.diskDeps));
  }

  /** Resolves an external disk change conflict by overwriting the disk file with the active document. */
  public overwriteDisk(): Promise<boolean> {
    return this.runDiskSave(false, () => performOverwriteDisk(this.snapshot, this.diskDeps));
  }

  /**
   * Resolves an `'external_disk_change'` conflict by persisting a caller-merged document,
   * cancelling autosave, re-basing `lastSavedDiskHash`, and firing `onDocumentReplaced(doc, 'merge')`.
   */
  public resolveExternalConflictWithDocument(
    document: TDoc,
    options?: {
      readonly appState?: TDraftExtras;
      readonly appliedCount?: number;
      readonly failedItems?: readonly unknown[];
    },
  ): Promise<ExternalMergeResult> {
    return this.runTransition(async () => {
      if (this.disposed) return { status: 'merged', appliedCount: 0, failedItems: [] };
      this.autosave.cancel();
      const { patch, result } = await performExternalConflictMerge(
        this.snapshot,
        this.diskDeps,
        document,
        options,
      );
      this.patchSnapshot(patch);
      this.onDocumentReplaced?.(document, 'merge');
      await this.refreshDrafts();
      return result;
    });
  }

  /** Resolves an active conflict by cloning into a fresh `docId` (and cloning referenced assets). */
  public openAsCopy(): Promise<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>> {
    return this.runActiveTransition(async () => {
      const sourceDoc = this.snapshot.conflict?.conflictingDocument ?? this.snapshot.document;
      if (!sourceDoc) return this.snapshot;
      const { newDocId, copiedDoc } = await prepareCopiedDocument(sourceDoc, this.diskDeps);
      return this.createAndActivateDraft(copiedDoc, 'local', 'copy', { explicitDocId: newDocId });
    });
  }

  /** Resolves a conflict by opening the document in read-only mode without acquiring the edit lock. */
  public viewReadOnly(): Promise<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>> {
    return this.runActiveTransition(() => this.viewReadOnlyInternal());
  }

  /** Requests the current lock holder tab to yield and acquires the edit lock for this tab. */
  public takeOver(): Promise<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>> {
    return this.runActiveTransition(async () => {
      await this.releaseCurrentLock();
      const res = await performTakeOver(this.snapshot, this.diskDeps);
      if (res.kind !== 'acquired') {
        if (res.kind === 'error') this.setError(res.error);
        return this.snapshot;
      }
      this.currentLease = res.lease;
      return this.activateBoundDoc(res.docId, buildTakeOverPatch(res.record), 'takeover');
    });
  }

  /** Reloads document contents from `fileHandle` (or `pendingFile`) and clears local conflict/dirty flags. */
  public reloadFromDisk(): Promise<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>> {
    return this.runActiveTransition(async () => {
      const res = await performReloadFromDisk(this.snapshot, this.diskDeps, (id) =>
        this.acquireOrReuseLease(id),
      );
      if (res.kind !== 'reloaded') {
        if (res.kind === 'error') this.setError(res.error);
        else if (res.kind === 'conflict')
          this.patchSnapshot({ status: 'conflict', conflict: res.conflict });
        return this.snapshot;
      }
      await this.diskDeps.draftStore.putDraft(res.record);
      return this.activateBoundDoc(
        res.record.docId,
        buildActivatedDraftPatch(res.record, false),
        'reload',
      );
    });
  }

  /**
   * Dismisses an `external_disk_change` conflict while keeping the tab in `'ready'` mode
   * with local unsaved edits intact. Falls back cleanly for non-disk conflicts.
   */
  public dismissConflict(): Promise<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>> {
    return this.runActiveTransition(async () => {
      if (!this.snapshot.conflict) return this.snapshot;
      if (this.snapshot.conflict.reason === 'external_disk_change' && this.snapshot.document) {
        this.patchSnapshot(buildExternalConflictDismissPatch(this.snapshot.readOnly));
        return this.snapshot;
      }
      return this.snapshot.document ? this.viewReadOnlyInternal() : this.returnToPickerInternal();
    });
  }

  /** Deletes a draft from IDB using reference-counted asset cleanup. */
  public deleteDraft(docId: string): Promise<void> {
    return this.runTransition(async () => {
      if (this.disposed) return;
      if (docId === this.snapshot.docId) await this.returnToPickerInternal();
      const { blocked } = await performGuardedDraftDelete(
        docId,
        this.snapshot.docId,
        this.diskDeps,
      );
      if (blocked) {
        this.patchSnapshot({
          error: 'Close the other tab editing this document before deleting its local draft.',
        });
      }
      await this.refreshDrafts();
    });
  }

  /** Flushes pending autosave, releases the active doc lock, and returns to the Start Picker. */
  public returnToPicker(): Promise<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>> {
    return this.runActiveTransition(() => this.returnToPickerInternal());
  }

  /** Releases locks, cancels autosave timers, closes `BroadcastChannel`, and unregisters listeners. */
  public dispose(): Promise<void> {
    return this.runTransition(async () => {
      if (this.disposed) return;
      await this.releaseCurrentLock();
      this.disposed = true;
      for (const cleanup of this.cleanupCallbacks.splice(0)) cleanup();
      this.presence.close();
      this.listeners.clear();
    });
  }

  private runTransition<R>(fn: () => Promise<R>): Promise<R> {
    const next = this.transitionChain.then(fn, fn);
    this.transitionChain = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  private runActiveTransition(
    fn: () => Promise<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>>,
  ) {
    return this.runTransition(() => (this.disposed ? Promise.resolve(this.snapshot) : fn()));
  }

  private runDiskSave(flushFirst: boolean, fn: () => Promise<DiskSaveOutcome<TDoc, TPayload>>) {
    return this.runTransition(async () => {
      if (this.disposed) return false;
      if (flushFirst) await this.flushNow();
      return this.applyDiskSaveOutcome(await fn());
    });
  }

  private applyReadyEdit(
    patch: Partial<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>>,
  ): void {
    if (this.snapshot.status !== 'ready' || this.snapshot.readOnly || !this.snapshot.docId) return;
    this.patchSnapshot({ ...patch, dirty: true, updatedAt: this.diskDeps.now(), error: null });
    this.autosave.schedule();
  }

  private async openDocInternal(docId: string) {
    const hadDocument = this.snapshot.document !== null;
    await this.releaseCurrentLock();
    const res = await performOpenDoc(docId, this.diskDeps);
    if (res.kind === 'missing') {
      this.diskDeps.env.replaceDocQueryParam(null);
      this.diskDeps.env.clearTabDocId();
      await this.refreshDrafts();
      this.patchSnapshot(buildMissingDraftPatch(docId));
      if (hadDocument) this.onDocumentReplaced?.(null, 'close');
      return this.snapshot;
    }
    if (res.kind !== 'ready') {
      this.bindTabDoc(docId);
      if (res.kind === 'tab_lock_conflict') {
        this.patchSnapshot(buildTabLockConflictPatch(res.draft));
      } else {
        this.currentLease = res.lease;
        this.presence.announceOpened(docId);
        this.patchSnapshot(buildDiskConflictPatch(res.draft, res.conflict));
      }
      this.onDocumentReplaced?.(res.draft.document, 'open');
      return this.snapshot;
    }
    this.currentLease = res.lease;
    return this.activateBoundDoc(docId, buildActivatedDraftPatch(res.draft, false), 'open');
  }

  private async viewReadOnlyInternal() {
    const conflict = this.snapshot.conflict;
    if (!conflict) return this.snapshot;
    await this.releaseCurrentLock();
    const { patch, replacedDoc } = await resolveViewReadOnlyPatch(conflict, this.diskDeps);
    this.patchSnapshot(patch);
    if (replacedDoc !== null) this.onDocumentReplaced?.(replacedDoc, 'file');
    return this.snapshot;
  }

  private async returnToPickerInternal() {
    const hadActive = this.snapshot.document !== null || this.snapshot.docId !== null;
    await this.releaseCurrentLock();
    this.diskDeps.env.replaceDocQueryParam(null);
    this.diskDeps.env.clearTabDocId();
    this.patchSnapshot({
      ...createInitialSessionSnapshot<TDoc, TMeta, TPayload, TDraftExtras>(),
      recentDrafts: this.snapshot.recentDrafts,
    });
    if (hadActive) this.onDocumentReplaced?.(null, 'close');
    await this.refreshDrafts();
    return this.snapshot;
  }

  private applyDiskSaveOutcome(outcome: DiskSaveOutcome<TDoc, TPayload>): boolean {
    if (outcome.kind === 'cancelled') return false;
    if (outcome.kind === 'conflict') {
      this.patchSnapshot({ status: 'conflict', conflict: outcome.conflict });
      return false;
    }
    if (!this.snapshot.readOnly) this.patchSnapshot(projectDiskSavedSnapshotPatch(outcome));
    return true;
  }

  private async createAndActivateDraft(
    doc: TDoc,
    source: DraftSource,
    reason: DocumentReplacedReason,
    opts: {
      readonly fileName?: string | null;
      readonly fileHandle?: AppFileHandle<TPayload> | null;
      readonly lastSavedDiskHash?: string | null;
      readonly explicitDocId?: string;
    } = {},
  ) {
    await this.releaseCurrentLock();
    const { lease, record } = await performCreateDraft(this.diskDeps, {
      doc,
      source,
      fileName: opts.fileName ?? null,
      fileHandle: opts.fileHandle ?? null,
      lastSavedDiskHash: opts.lastSavedDiskHash ?? null,
      explicitDocId: opts.explicitDocId,
    });
    this.currentLease = lease;
    return this.activateBoundDoc(record.docId, buildActivatedDraftPatch(record, false), reason);
  }

  private async activateBoundDoc(
    docId: string,
    patch: Partial<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>>,
    reason: DocumentReplacedReason,
  ) {
    this.bindTabDoc(docId);
    this.presence.announceOpened(docId);
    this.patchSnapshot(patch);
    if (this.snapshot.document !== null) this.onDocumentReplaced?.(this.snapshot.document, reason);
    await this.refreshDrafts();
    return this.snapshot;
  }

  private async persistCurrentDraft(): Promise<void> {
    const updatedAt = await persistActiveSnapshotDraft(this.snapshot, this.diskDeps);
    if (updatedAt) this.patchSnapshot({ updatedAt, lastSavedAt: updatedAt });
  }

  private async acquireOrReuseLease(docId: string): Promise<DocLockLease> {
    if (this.snapshot.docId === docId && this.currentLease?.acquired) return this.currentLease;
    await this.releaseCurrentLock();
    const lease = await this.diskDeps.env.acquireDocLock(docId);
    if (lease.acquired) this.currentLease = lease;
    return lease;
  }

  private bindTabDoc(docId: string): void {
    this.diskDeps.env.replaceDocQueryParam(docId);
    this.diskDeps.env.setTabDocId(docId);
  }

  private async releaseCurrentLock(): Promise<void> {
    const hadLease = this.currentLease !== null;
    if (hadLease || (this.snapshot.status === 'ready' && !this.snapshot.readOnly)) {
      await this.flushNow();
    }
    this.autosave.cancel();
    const prevDocId = this.snapshot.docId;
    if (this.currentLease) {
      this.currentLease.release();
      this.currentLease = null;
    }
    if (hadLease && prevDocId) this.presence.announceClosed(prevDocId);
  }

  private yieldLockToPeer(): Promise<void> {
    return this.runTransition(async () => {
      if (this.disposed) return;
      await this.releaseCurrentLock();
      this.patchSnapshot({
        status: 'read_only',
        readOnly: true,
        readOnlyReason: 'taken_over',
        conflict: null,
      });
    });
  }

  private setError(err: unknown): void {
    this.patchSnapshot({
      error: err instanceof Error ? err.message : String(err),
      errorCause: err,
    });
  }

  private patchSnapshot(
    patch: Partial<SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>>,
  ): void {
    const nextPatch =
      patch.error === null && !('errorCause' in patch) ? { ...patch, errorCause: null } : patch;
    this.snapshot = { ...this.snapshot, ...nextPatch };
    for (const listener of this.listeners) listener(this.snapshot);
  }
}
