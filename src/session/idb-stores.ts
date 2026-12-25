// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * IndexedDB persistence stores (`drafts` and `assets`) wrapping `SnapshotRepository`,
 * with reference-counted asset deletion, copy-safe asset cloning, and scoped draft pruning.
 */

import { IdbRepository } from '../state/idb/idb-repository.js';
import type {
  IdbRepositoryConfig,
  IdbStoreConfig,
  SnapshotRepository,
} from '../state/idb/types.js';
import { createId } from '../utils/id.js';
import type {
  AssetRecord,
  DraftRecord,
  DraftScope,
  IdbAssetStoreLike,
  IdbDraftStoreLike,
  SessionPayload,
} from './session-types.js';

/** Default object store name holding `DraftRecord` rows keyed by `'docId'`. */
export const DEFAULT_DRAFTS_STORE = 'drafts' as const;

/** Default object store name holding `AssetRecord` rows keyed by `'assetId'`. */
export const DEFAULT_ASSETS_STORE = 'assets' as const;

/**
 * Configuration options for creating a session `IdbRepository` via
 * {@link createSessionIdbRepository}.
 */
export interface SessionIdbRepositoryOptions extends Partial<
  Pick<
    IdbRepositoryConfig,
    'fallbackMode' | 'indexedDbFactory' | 'onBlocked' | 'onError' | 'strictErrors' | 'onUpgrade'
  >
> {
  readonly dbName: string;
  readonly dbVersion: number;
  readonly draftsStoreName?: string;
  readonly assetsStoreName?: string;
  readonly extraStores?: readonly (string | IdbStoreConfig)[];
}

/**
 * Creates a configured `IdbRepository` with `'drafts'` (`keyPath: 'docId'`),
 * `'assets'` (`keyPath: 'assetId'`), and any optional `extraStores`, defaulting to
 * `'memory'` fallback in headless environments.
 */
export function createSessionIdbRepository(options: SessionIdbRepositoryOptions): IdbRepository {
  const draftsStoreName = options.draftsStoreName ?? DEFAULT_DRAFTS_STORE;
  const assetsStoreName = options.assetsStoreName ?? DEFAULT_ASSETS_STORE;

  const storeMap = new Map<string, IdbStoreConfig>();
  storeMap.set(draftsStoreName, { name: draftsStoreName, keyPath: 'docId' });
  storeMap.set(assetsStoreName, { name: assetsStoreName, keyPath: 'assetId' });

  for (const entry of options.extraStores ?? []) {
    if (typeof entry === 'string') {
      if (!storeMap.has(entry)) {
        storeMap.set(entry, { name: entry, keyPath: 'id' });
      }
    } else {
      storeMap.set(entry.name, entry);
    }
  }

  return new IdbRepository({
    dbName: options.dbName,
    dbVersion: options.dbVersion,
    stores: Array.from(storeMap.values()),
    fallbackMode: options.fallbackMode ?? 'memory',
    ...(Object.prototype.hasOwnProperty.call(options, 'indexedDbFactory')
      ? { indexedDbFactory: options.indexedDbFactory }
      : {}),
    ...(options.onBlocked ? { onBlocked: options.onBlocked } : {}),
    ...(options.onError ? { onError: options.onError } : {}),
    ...(options.strictErrors !== undefined ? { strictErrors: options.strictErrors } : {}),
    ...(options.onUpgrade ? { onUpgrade: options.onUpgrade } : {}),
  });
}

/**
 * Typed wrapper around the drafts object store returning drafts sorted by `updatedAt` descending.
 */
export class IdbDraftStore<
  TDoc,
  TDraftExtras = undefined,
  TPayload extends SessionPayload = string,
> implements IdbDraftStoreLike<TDoc, TDraftExtras, TPayload> {
  private readonly repo: SnapshotRepository;
  private readonly storeName: string;

  constructor(repo: SnapshotRepository, storeName: string = DEFAULT_DRAFTS_STORE) {
    this.repo = repo;
    this.storeName = storeName;
  }

  /** Reads a single draft by `docId`, or `undefined` when absent. */
  public async getDraft(
    docId: string,
  ): Promise<DraftRecord<TDoc, TDraftExtras, TPayload> | undefined> {
    return this.repo.get<DraftRecord<TDoc, TDraftExtras, TPayload>>(this.storeName, docId);
  }

  /** Inserts or updates a draft record in the repository. */
  public async putDraft(record: DraftRecord<TDoc, TDraftExtras, TPayload>): Promise<void> {
    await this.repo.put<DraftRecord<TDoc, TDraftExtras, TPayload>>(this.storeName, record);
  }

  /** Deletes a draft record by `docId`. */
  public async deleteDraft(docId: string): Promise<void> {
    await this.repo.delete(this.storeName, docId);
  }

  /** Lists all stored drafts sorted by `updatedAt` descending (most recent first). */
  public async listDrafts(): Promise<DraftRecord<TDoc, TDraftExtras, TPayload>[]> {
    const all = await this.repo.getAll<DraftRecord<TDoc, TDraftExtras, TPayload>>(this.storeName);
    return [...all].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  /**
   * Lists stored drafts belonging to `scope`, sorted by `updatedAt` descending.
   * Legacy records with `scope === undefined` are treated as `'standalone'`.
   */
  public async listDraftsByScope(
    scope: DraftScope,
  ): Promise<DraftRecord<TDoc, TDraftExtras, TPayload>[]> {
    const all = await this.listDrafts();
    return all.filter((draft) => (draft.scope ?? 'standalone') === scope);
  }
}

/** Configuration options for {@link IdbAssetStore}. */
export interface IdbAssetStoreOptions {
  readonly storeName?: string;
  readonly now?: () => string;
}

/**
 * Typed wrapper around the assets object store for binary assets and copy-safe cloning.
 */
export class IdbAssetStore implements IdbAssetStoreLike {
  private readonly repo: SnapshotRepository;
  private readonly storeName: string;
  private readonly now: () => string;

  constructor(repo: SnapshotRepository, options?: IdbAssetStoreOptions | (() => string)) {
    this.repo = repo;
    if (typeof options === 'function') {
      this.storeName = DEFAULT_ASSETS_STORE;
      this.now = options;
    } else {
      this.storeName = options?.storeName ?? DEFAULT_ASSETS_STORE;
      this.now = options?.now ?? (() => new Date().toISOString());
    }
  }

  /** Stores or overwrites an asset payload under `assetId`. */
  public async putAsset(
    assetId: string,
    data: Blob | Uint8Array,
    mimeType: string,
    fileName?: string,
  ): Promise<AssetRecord> {
    const record: AssetRecord = {
      assetId,
      data,
      mimeType,
      ...(fileName !== undefined ? { fileName } : {}),
      updatedAt: this.now(),
    };
    await this.repo.put<AssetRecord>(this.storeName, record);
    return record;
  }

  /** Reads an asset record by `assetId`, or `undefined` if missing. */
  public async getAsset(assetId: string): Promise<AssetRecord | undefined> {
    return this.repo.get<AssetRecord>(this.storeName, assetId);
  }

  /** Deletes an asset record by `assetId`. */
  public async deleteAsset(assetId: string): Promise<void> {
    await this.repo.delete(this.storeName, assetId);
  }

  /** Lists all asset records currently stored in the assets store. */
  public async listAssets(): Promise<AssetRecord[]> {
    return this.repo.getAll<AssetRecord>(this.storeName);
  }

  /**
   * Clones an existing asset under a fresh `targetAssetId` (or generated ID) so copied
   * drafts own independent asset records.
   */
  public async cloneAsset(
    sourceAssetId: string,
    targetAssetId: string = createId('asset'),
  ): Promise<AssetRecord | undefined> {
    const existing = await this.getAsset(sourceAssetId);
    if (!existing) {
      return undefined;
    }
    const clonedData =
      existing.data instanceof Uint8Array
        ? new Uint8Array(existing.data)
        : typeof existing.data.slice === 'function'
          ? existing.data.slice(0, existing.data.size, existing.mimeType)
          : existing.data;
    return this.putAsset(targetAssetId, clonedData, existing.mimeType, existing.fileName);
  }
}

/**
 * Clones every asset ID referenced by `doc` under fresh IDs and returns the remapped document.
 * Missing assets in local IDB are skipped gracefully so cross-device portability is preserved.
 */
export async function cloneReferencedAssets<TDoc>(
  doc: TDoc,
  assetStore: IdbAssetStoreLike,
  extractAssetIds: (doc: TDoc) => readonly string[],
  remapAssetIds: (doc: TDoc, assetIdMap: ReadonlyMap<string, string>) => TDoc,
): Promise<TDoc> {
  const referencedIds = Array.from(new Set(extractAssetIds(doc)));
  if (referencedIds.length === 0) {
    return doc;
  }

  const assetIdMap = new Map<string, string>();
  for (const oldId of referencedIds) {
    const cloned = await assetStore.cloneAsset(oldId);
    if (cloned) {
      assetIdMap.set(oldId, cloned.assetId);
    }
  }
  return assetIdMap.size > 0 ? remapAssetIds(doc, assetIdMap) : doc;
}

/**
 * Deletes `docId` from `draftStore` and removes any asset IDs that were referenced by
 * that draft ONLY if no remaining draft in `draftStore` still references them.
 */
export async function deleteDraftWithAssetGc<
  TDoc,
  TDraftExtras = undefined,
  TPayload extends SessionPayload = string,
>(
  draftStore: IdbDraftStoreLike<TDoc, TDraftExtras, TPayload>,
  assetStore: IdbAssetStoreLike | null | undefined,
  docId: string,
  extractAssetIds?: (doc: TDoc) => readonly string[],
  expectedScope?: DraftScope,
): Promise<void> {
  const targetDraft = await draftStore.getDraft(docId);
  if (
    expectedScope !== undefined &&
    targetDraft &&
    (targetDraft.scope ?? 'standalone') !== expectedScope
  ) {
    return;
  }
  await draftStore.deleteDraft(docId);

  if (!targetDraft || !assetStore || !extractAssetIds) {
    return;
  }

  const candidateAssetIds = Array.from(new Set(extractAssetIds(targetDraft.document)));
  if (candidateAssetIds.length === 0) {
    return;
  }

  const remainingDrafts = await draftStore.listDrafts();
  const stillReferenced = new Set<string>();
  for (const draft of remainingDrafts) {
    for (const id of extractAssetIds(draft.document)) {
      stillReferenced.add(id);
    }
  }

  for (const candidateId of candidateAssetIds) {
    if (!stillReferenced.has(candidateId)) {
      await assetStore.deleteAsset(candidateId);
    }
  }
}

/** Options configuring {@link pruneExpiredScopedDrafts}. */
export interface PruneExpiredScopedDraftsOptions<TDoc> {
  readonly nowMs?: number;
  readonly extractAssetIds?: (doc: TDoc) => readonly string[];
  readonly skipDocIds?: ReadonlySet<string>;
}

/**
 * Deletes drafts in `scope` whose `(nowMs - Date.parse(draft.updatedAt)) > maxAgeMs`,
 * preserving shared assets via `deleteDraftWithAssetGc` and skipping `skipDocIds` or
 * invalid timestamps. Returns the deleted `docId`s.
 */
export async function pruneExpiredScopedDrafts<
  TDoc,
  TDraftExtras = undefined,
  TPayload extends SessionPayload = string,
>(
  draftStore: IdbDraftStoreLike<TDoc, TDraftExtras, TPayload>,
  assetStore: IdbAssetStoreLike | null | undefined,
  scope: DraftScope,
  maxAgeMs: number,
  options?: PruneExpiredScopedDraftsOptions<TDoc>,
): Promise<readonly string[]> {
  if (!Number.isFinite(maxAgeMs) || maxAgeMs < 0) {
    return [];
  }
  const nowMs = options?.nowMs ?? Date.now();
  const drafts = draftStore.listDraftsByScope
    ? await draftStore.listDraftsByScope(scope)
    : (await draftStore.listDrafts()).filter((d) => (d.scope ?? 'standalone') === scope);

  const deletedDocIds: string[] = [];
  for (const draft of drafts) {
    if (options?.skipDocIds?.has(draft.docId)) {
      continue;
    }
    const updatedMs = Date.parse(draft.updatedAt);
    if (!Number.isFinite(updatedMs)) {
      continue;
    }
    if (nowMs - updatedMs > maxAgeMs) {
      await deleteDraftWithAssetGc(
        draftStore,
        assetStore,
        draft.docId,
        options?.extractAssetIds,
        scope,
      );
      deletedDocIds.push(draft.docId);
    }
  }
  return deletedDocIds;
}
