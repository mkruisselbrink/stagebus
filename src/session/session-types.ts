// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Domain-agnostic session, draft, asset, revision, and environment contracts for
 * multi-tab offline document storage (`noDomGlobals`-clean).
 */

import type { BinaryFileHandleLike, TextFileHandleLike } from '../utils/file-picker/types.js';
import type { SessionFileMeta, SessionRevisionStrategy } from './revision-strategy.js';

/** Supported serialized document payload types for session storage and file I/O. */
export type SessionPayload = string | Uint8Array;

/** Origin classification for an IndexedDB document draft. */
export type DraftSource = 'local' | 'file' | 'template';

/** Storage namespace isolating standalone documents from embedded host recovery drafts. */
export type DraftScope = 'standalone' | 'embedded';

/** Lifecycle mode of the active tab's document session. */
export type SessionStatus = 'start_picker' | 'ready' | 'conflict' | 'read_only';

/** Cause of an active session conflict prompt requiring user resolution. */
export type ConflictReason = 'tab_lock' | 'same_file' | 'external_disk_change';

/** Why the current tab entered Read-Only viewing mode. */
export type ReadOnlyReason = 'duplicate_tab' | 'taken_over' | null;

/** Lifecycle reason supplied to `onDocumentReplaced` when the active document changes. */
export type DocumentReplacedReason =
  'new' | 'template' | 'open' | 'file' | 'reload' | 'copy' | 'takeover' | 'merge' | 'close';

/** Base File System Access handle type matched to `TPayload`. */
export type PayloadFileHandleBase<TPayload extends SessionPayload> = [TPayload] extends [string]
  ? TextFileHandleLike
  : [TPayload] extends [Uint8Array]
    ? BinaryFileHandleLike
    : TextFileHandleLike | BinaryFileHandleLike;

/**
 * Extended file handle contract including Chromium's `isSameEntry` handle identity check.
 */
export type AppFileHandle<TPayload extends SessionPayload = string> =
  PayloadFileHandleBase<TPayload> & {
    readonly isSameEntry?: (other: AppFileHandle<TPayload>) => Promise<boolean>;
  };

/** Text file handle with optional `isSameEntry` support. */
export type AppTextFileHandle = AppFileHandle<string>;

/** Binary file handle with optional `isSameEntry` support. */
export type AppBinaryFileHandle = AppFileHandle<Uint8Array>;

/**
 * IndexedDB draft row stored in the `'drafts'` object store (keyPath `'docId'`).
 */
export interface DraftRecord<
  TDoc,
  TDraftExtras = undefined,
  TPayload extends SessionPayload = string,
> {
  readonly docId: string;
  readonly title: string;
  readonly document: TDoc;
  readonly appState?: TDraftExtras;
  readonly dirty: boolean;
  readonly fileName: string | null;
  readonly fileHandle?: AppFileHandle<TPayload> | null;
  readonly lastSavedDiskHash: string | null;
  readonly updatedAt: string;
  readonly source: DraftSource;
  readonly scope?: DraftScope;
}

/**
 * Lightweight draft summary projected for the Start / Recent Documents picker.
 */
export interface DraftSummary<TMeta = Record<string, unknown>> {
  readonly docId: string;
  readonly title: string;
  readonly dirty: boolean;
  readonly fileName: string | null;
  readonly updatedAt: string;
  readonly source: DraftSource;
  readonly scope?: DraftScope;
  readonly openInOtherTab: boolean;
  readonly metadata?: TMeta;
}

/**
 * Binary asset record stored in the `'assets'` object store (keyPath `'assetId'`).
 */
export interface AssetRecord {
  readonly assetId: string;
  readonly data: Blob | Uint8Array;
  readonly mimeType: string;
  readonly fileName?: string;
  readonly updatedAt: string;
}

/**
 * Domain-agnostic serialization, validation, metadata, and asset-reference codec for `TDoc`.
 */
export interface DocumentCodec<
  TDoc,
  TMeta = Record<string, unknown>,
  TPayload extends SessionPayload = string,
> {
  serialize(doc: TDoc): Promise<TPayload> | TPayload;
  deserialize(raw: TPayload): Promise<TDoc> | TDoc;
  /** Optional structural/schema validator invoked when opening persisted drafts. */
  validateDocument?(doc: TDoc): Promise<void> | void;
  getTitle(doc: TDoc): string;
  /** Optional domain metadata projected onto `DraftSummary.metadata`. */
  extractMetadata?(doc: TDoc): TMeta;
  createEmpty?(title?: string): TDoc;
  /** Returns all asset IDs currently referenced by `doc` for copy/GC safety. */
  extractAssetIds?(doc: TDoc): readonly string[];
  /** Returns a copy of `doc` with referenced asset IDs remapped according to `assetIdMap`. */
  remapAssetIds?(doc: TDoc, assetIdMap: ReadonlyMap<string, string>): TDoc;
  /** Optional hook to assign a new document ID/title when cloning a draft (`openAsCopy`). */
  prepareCopy?(doc: TDoc, newDocId: string): TDoc;
}

/**
 * Pending file payload attached to a `'same_file'` or `'external_disk_change'` conflict.
 */
export interface PendingDiskFileInfo<TPayload extends SessionPayload = string> {
  readonly name: string;
  readonly content: TPayload;
  readonly handle: AppFileHandle<TPayload> | null;
  readonly diskHash: string;
  readonly fileMeta?: SessionFileMeta;
  readonly existingDraftDocId?: string | null;
}

/**
 * Active conflict details surfaced when another tab holds a document lock or disk state diverged.
 */
export interface ConflictPromptState<TDoc, TPayload extends SessionPayload = string> {
  readonly reason: ConflictReason;
  readonly docId: string;
  readonly message: string;
  readonly fileName?: string | null;
  readonly conflictingDocument?: TDoc | null;
  readonly pendingFile?: PendingDiskFileInfo<TPayload> | null;
}

/**
 * Outcome returned by `DocumentSessionManager.resolveExternalConflictWithDocument`.
 */
export interface ExternalMergeResult {
  readonly status: 'merged' | 'partial';
  readonly appliedCount?: number;
  readonly failedItems?: readonly unknown[];
}

/**
 * Immutable snapshot of `DocumentSessionManager` state emitted to UI subscribers.
 */
export interface SessionStateSnapshot<
  TDoc,
  TMeta = Record<string, unknown>,
  TPayload extends SessionPayload = string,
  TDraftExtras = undefined,
> {
  readonly status: SessionStatus;
  readonly docId: string | null;
  readonly document: TDoc | null;
  readonly appState: TDraftExtras | undefined;
  readonly title: string;
  readonly dirty: boolean;
  readonly readOnly: boolean;
  readonly readOnlyReason?: ReadOnlyReason;
  readonly fileName: string | null;
  readonly fileHandle: AppFileHandle<TPayload> | null;
  readonly lastSavedDiskHash: string | null;
  readonly updatedAt: string | null;
  readonly source: DraftSource | null;
  readonly conflict: ConflictPromptState<TDoc, TPayload> | null;
  readonly recentDrafts: readonly DraftSummary<TMeta>[];
  readonly error: string | null;
  readonly errorCause?: unknown;
  readonly lastSavedAt: string | null;
}

/** Listener invoked whenever `SessionStateSnapshot` changes. */
export type SessionStateListener<
  TDoc,
  TMeta = Record<string, unknown>,
  TPayload extends SessionPayload = string,
  TDraftExtras = undefined,
> = (snapshot: SessionStateSnapshot<TDoc, TMeta, TPayload, TDraftExtras>) => void;

/**
 * Persistence contract for the `'drafts'` IndexedDB object store.
 */
export interface IdbDraftStoreLike<
  TDoc,
  TDraftExtras = undefined,
  TPayload extends SessionPayload = string,
> {
  getDraft(docId: string): Promise<DraftRecord<TDoc, TDraftExtras, TPayload> | undefined>;
  putDraft(record: DraftRecord<TDoc, TDraftExtras, TPayload>): Promise<void>;
  deleteDraft(docId: string): Promise<void>;
  listDrafts(): Promise<DraftRecord<TDoc, TDraftExtras, TPayload>[]>;
  listDraftsByScope?(scope: DraftScope): Promise<DraftRecord<TDoc, TDraftExtras, TPayload>[]>;
}

/**
 * Persistence contract for the `'assets'` IndexedDB object store.
 */
export interface IdbAssetStoreLike {
  putAsset(
    assetId: string,
    data: Blob | Uint8Array,
    mimeType: string,
    fileName?: string,
  ): Promise<AssetRecord>;
  getAsset(assetId: string): Promise<AssetRecord | undefined>;
  deleteAsset(assetId: string): Promise<void>;
  listAssets(): Promise<AssetRecord[]>;
  cloneAsset(sourceAssetId: string, targetAssetId?: string): Promise<AssetRecord | undefined>;
}

/** Non-blocking document lock acquisition result with explicit release hook. */
export interface DocLockLease {
  readonly acquired: boolean;
  release(): void;
}

/** Cross-tab broadcast message protocol for session presence and lock handoff. */
export type SessionBroadcastMessage =
  | { readonly kind: 'ping'; readonly senderId: string }
  | { readonly kind: 'pong'; readonly senderId: string; readonly docId: string | null }
  | { readonly kind: 'doc_opened'; readonly senderId: string; readonly docId: string }
  | { readonly kind: 'doc_closed'; readonly senderId: string; readonly docId: string }
  | { readonly kind: 'takeover_request'; readonly senderId: string; readonly docId: string };

/** Minimal cross-tab broadcast channel abstraction. */
export interface SessionChannelHandle {
  postMessage(message: SessionBroadcastMessage): void;
  close(): void;
}

/** Opened file payload with optional File System Access handle and file metadata. */
export interface OpenedSessionFile<TPayload extends SessionPayload = string> {
  readonly name: string;
  readonly content: TPayload;
  readonly handle: AppFileHandle<TPayload> | null;
  readonly fileMeta?: SessionFileMeta;
}

/** Outcome of a Save As operation distinguishing cancel from browser download fallback. */
export interface SaveAsResult<TPayload extends SessionPayload = string> {
  readonly saved: boolean;
  readonly handle: AppFileHandle<TPayload> | null;
  readonly fileName: string | null;
  readonly fileMeta?: SessionFileMeta;
}

/**
 * Headless environment abstraction for URL query params, `sessionStorage`, Web Locks,
 * `BroadcastChannel`, lifecycle flush hooks, and PWA `launchQueue`.
 */
export interface SessionEnvLike<TPayload extends SessionPayload = string> {
  getDocIdFromUrl(): string | null;
  replaceDocQueryParam(docId: string | null): void;
  getTabDocId(): string | null;
  setTabDocId(docId: string): void;
  clearTabDocId(): void;
  acquireDocLock(docId: string): Promise<DocLockLease>;
  queryOpenDocIds(): Promise<ReadonlySet<string>>;
  openBroadcastChannel(
    channelName: string,
    onMessage: (message: SessionBroadcastMessage) => void,
  ): SessionChannelHandle | null;
  onVisibilityHide(callback: () => void): () => void;
  onPageHide(callback: () => void): () => void;
  consumeLaunchQueue?(onFiles: (files: readonly OpenedSessionFile<TPayload>[]) => void): () => void;
}

/**
 * File open/save/read abstraction wrapping text or binary file pickers.
 */
export interface FilePickerDriverLike<TPayload extends SessionPayload = string> {
  openFile(): Promise<OpenedSessionFile<TPayload> | null>;
  saveFileToHandle(handle: AppFileHandle<TPayload>, content: TPayload): Promise<boolean>;
  saveFileAs(content: TPayload, suggestedName: string): Promise<SaveAsResult<TPayload>>;
  readFileFromHandle(
    handle: AppFileHandle<TPayload>,
  ): Promise<{ readonly content: TPayload; readonly fileMeta?: SessionFileMeta }>;
}

/** Constructor options for `DocumentSessionManager`. */
export interface DocumentSessionManagerOptions<
  TDoc,
  TMeta = Record<string, unknown>,
  TPayload extends SessionPayload = string,
  TDraftExtras = undefined,
> {
  readonly codec: DocumentCodec<TDoc, TMeta, TPayload>;
  readonly draftStore: IdbDraftStoreLike<TDoc, TDraftExtras, TPayload>;
  readonly assetStore?: IdbAssetStoreLike | null;
  readonly env: SessionEnvLike<TPayload>;
  readonly filePicker: FilePickerDriverLike<TPayload>;
  readonly revisionStrategy?: SessionRevisionStrategy<TPayload>;
  readonly channelName?: string;
  readonly autosaveDelayMs?: number;
  readonly fileExtension?: string;
  readonly draftScope?: DraftScope;
  readonly pruneEmbeddedDraftsMaxAgeMs?: number;
  readonly onDocumentReplaced?: (doc: TDoc | null, reason: DocumentReplacedReason) => void;
  readonly now?: () => string;
}
