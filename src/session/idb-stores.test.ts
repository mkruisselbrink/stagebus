// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { InMemorySnapshotRepository } from '../state/idb/in-memory-repository.js';
import {
  IdbAssetStore,
  IdbDraftStore,
  cloneReferencedAssets,
  createSessionIdbRepository,
  deleteDraftWithAssetGc,
  pruneExpiredScopedDrafts,
} from './idb-stores.js';
import type { DraftRecord } from './session-types.js';

interface TestDoc {
  readonly id: string;
  readonly assetId: string | null;
}

function makeDraft(
  docId: string,
  updatedAt: string,
  assetId: string | null = null,
): DraftRecord<TestDoc> {
  return {
    docId,
    title: `Draft ${docId}`,
    document: { id: docId, assetId },
    dirty: true,
    fileName: null,
    fileHandle: null,
    lastSavedDiskHash: null,
    updatedAt,
    source: 'local',
  };
}

function createTestRepo() {
  return createSessionIdbRepository({
    dbName: 'sbus-session-test-db',
    dbVersion: 1,
    fallbackMode: 'memory',
    indexedDbFactory: null,
  });
}

describe('IdbDraftStore & IdbAssetStore', () => {
  it('lists drafts sorted by updatedAt descending in memory fallback mode', async () => {
    const repo = createTestRepo();
    expect(repo.isUsingMemoryFallback).toBe(true);

    const draftStore = new IdbDraftStore<TestDoc>(repo);
    await draftStore.putDraft(makeDraft('doc-old', '2026-06-01T10:00:00.000Z'));
    await draftStore.putDraft(makeDraft('doc-new', '2026-06-03T10:00:00.000Z'));
    await draftStore.putDraft(makeDraft('doc-mid', '2026-06-02T10:00:00.000Z'));

    const drafts = await draftStore.listDrafts();
    expect(drafts.map((d) => d.docId)).toEqual(['doc-new', 'doc-mid', 'doc-old']);
    expect((await draftStore.getDraft('doc-mid'))?.title).toBe('Draft doc-mid');
  });

  it('clones referenced assets copy-safely and garbage-collects only unreferenced assets', async () => {
    const repo = createTestRepo();
    const draftStore = new IdbDraftStore<TestDoc>(repo);
    const assetStore = new IdbAssetStore(repo, () => '2026-06-15T12:00:00.000Z');

    const bytes = new Uint8Array([1, 2, 3, 4]);
    await assetStore.putAsset('asset-floor-1', bytes, 'image/png', 'stage.png');

    const originalDraft = makeDraft('doc-1', '2026-06-15T10:00:00.000Z', 'asset-floor-1');
    const sharedDraft = makeDraft('doc-2', '2026-06-15T11:00:00.000Z', 'asset-floor-1');
    await draftStore.putDraft(originalDraft);
    await draftStore.putDraft(sharedDraft);

    const clonedDoc = await cloneReferencedAssets(
      originalDraft.document,
      assetStore,
      (doc) => (doc.assetId ? [doc.assetId] : []),
      (doc, map) => ({
        ...doc,
        id: 'doc-copy',
        assetId: doc.assetId ? (map.get(doc.assetId) ?? doc.assetId) : null,
      }),
    );
    expect(clonedDoc.assetId).toBeTruthy();
    expect(clonedDoc.assetId).not.toBe('asset-floor-1');
    expect((await assetStore.listAssets()).length).toBe(2);

    await deleteDraftWithAssetGc(draftStore, assetStore, 'doc-1', (d) =>
      d.assetId ? [d.assetId] : [],
    );
    expect(await assetStore.getAsset('asset-floor-1')).toBeDefined();

    await deleteDraftWithAssetGc(draftStore, assetStore, 'doc-2', (d) =>
      d.assetId ? [d.assetId] : [],
    );
    expect(await assetStore.getAsset('asset-floor-1')).toBeUndefined();
    expect((await assetStore.listAssets()).map((a) => a.assetId)).toEqual([clonedDoc.assetId]);
  });

  it('skips missing assets gracefully during cloneReferencedAssets for cross-device portability', async () => {
    const repo = createTestRepo();
    const assetStore = new IdbAssetStore(repo);

    const doc: TestDoc = { id: 'doc-remote', assetId: 'missing-asset-id' };
    const cloned = await cloneReferencedAssets(
      doc,
      assetStore,
      (d) => (d.assetId ? [d.assetId] : []),
      (d, map) => ({ ...d, assetId: map.get(d.assetId!) ?? d.assetId }),
    );
    expect(cloned.assetId).toBe('missing-asset-id');
  });

  it('namespaces drafts by scope and treats undefined scope as standalone', async () => {
    const repo = createTestRepo();
    const draftStore = new IdbDraftStore<TestDoc>(repo);
    const assetStore = new IdbAssetStore(repo);

    await assetStore.putAsset('asset-shared', new Uint8Array([1, 2]), 'image/png', 'stage.png');

    await draftStore.putDraft(makeDraft('doc-legacy', '2026-06-01T10:00:00.000Z'));
    await draftStore.putDraft({
      ...makeDraft('doc-standalone', '2026-06-03T10:00:00.000Z', 'asset-shared'),
      scope: 'standalone',
    });
    await draftStore.putDraft({
      ...makeDraft('doc-embedded', '2026-06-04T10:00:00.000Z', 'asset-shared'),
      scope: 'embedded',
    });

    const all = await draftStore.listDrafts();
    expect(all.map((d) => d.docId)).toEqual(['doc-embedded', 'doc-standalone', 'doc-legacy']);

    const standalone = await draftStore.listDraftsByScope('standalone');
    expect(standalone.map((d) => d.docId)).toEqual(['doc-standalone', 'doc-legacy']);

    const embedded = await draftStore.listDraftsByScope('embedded');
    expect(embedded.map((d) => d.docId)).toEqual(['doc-embedded']);

    await deleteDraftWithAssetGc(draftStore, assetStore, 'doc-standalone', (d) =>
      d.assetId ? [d.assetId] : [],
    );
    expect(await assetStore.getAsset('asset-shared')).toBeDefined();
  });

  it('configures extraStores in createSessionIdbRepository and supports direct InMemorySnapshotRepository injection', async () => {
    const repo = createSessionIdbRepository({
      dbName: 'wss-session-db',
      dbVersion: 1,
      extraStores: ['speakers', { name: 'templates', keyPath: 'templateId' }],
      indexedDbFactory: null,
    });
    expect(repo.storeNames).toEqual(['drafts', 'assets', 'speakers', 'templates']);

    await repo.put('speakers', { id: 'spk-1', name: 'Point Source' });
    expect((await repo.get<{ id: string; name: string }>('speakers', 'spk-1'))?.name).toBe(
      'Point Source',
    );

    const memRepo = new InMemorySnapshotRepository({
      stores: [
        { name: 'custom-drafts', keyPath: 'docId' },
        { name: 'custom-assets', keyPath: 'assetId' },
      ],
    });
    const draftStore = new IdbDraftStore<TestDoc, { readonly note: string }>(
      memRepo,
      'custom-drafts',
    );
    const assetStore = new IdbAssetStore(memRepo, {
      storeName: 'custom-assets',
      now: () => '2026-07-01T00:00:00.000Z',
    });

    await assetStore.putAsset('asset-mem', new Uint8Array([7, 8]), 'application/octet-stream');
    await draftStore.putDraft({
      ...makeDraft('mem-1', '2026-07-01T00:00:00.000Z', 'asset-mem'),
      appState: { note: 'ephemeral' },
    });

    const loaded = await draftStore.getDraft('mem-1');
    expect(loaded?.appState).toEqual({ note: 'ephemeral' });
    expect((await assetStore.getAsset('asset-mem'))?.updatedAt).toBe('2026-07-01T00:00:00.000Z');
  });

  it('pruneExpiredScopedDrafts deletes only expired drafts in scope with asset GC and skipDocIds', async () => {
    const memRepo = new InMemorySnapshotRepository({
      stores: [
        { name: 'drafts', keyPath: 'docId' },
        { name: 'assets', keyPath: 'assetId' },
      ],
    });
    const draftStore = new IdbDraftStore<TestDoc>(memRepo);
    const assetStore = new IdbAssetStore(memRepo);

    await assetStore.putAsset('asset-expired-only', new Uint8Array([1]), 'image/png');
    await assetStore.putAsset('asset-shared-fresh', new Uint8Array([2]), 'image/png');

    await draftStore.putDraft({
      ...makeDraft('emb-expired', '2026-06-01T00:00:00.000Z', 'asset-expired-only'),
      scope: 'embedded',
    });
    await draftStore.putDraft({
      ...makeDraft('emb-expired-shared', '2026-06-01T00:00:00.000Z', 'asset-shared-fresh'),
      scope: 'embedded',
    });
    await draftStore.putDraft({
      ...makeDraft('emb-skipped', '2026-06-01T00:00:00.000Z', 'asset-shared-fresh'),
      scope: 'embedded',
    });
    await draftStore.putDraft({
      ...makeDraft('emb-fresh', '2026-06-20T00:00:00.000Z', 'asset-shared-fresh'),
      scope: 'embedded',
    });
    await draftStore.putDraft({
      ...makeDraft('emb-bad-ts', 'not-a-timestamp', 'asset-shared-fresh'),
      scope: 'embedded',
    });
    await draftStore.putDraft({
      ...makeDraft('standalone-old', '2026-06-01T00:00:00.000Z', 'asset-shared-fresh'),
      scope: 'standalone',
    });

    const nowMs = Date.parse('2026-06-21T00:00:00.000Z');
    const maxAgeMs = 14 * 24 * 60 * 60 * 1000;

    // Negative or non-finite maxAgeMs is a no-op
    expect(
      await pruneExpiredScopedDrafts(draftStore, assetStore, 'embedded', -1, { nowMs }),
    ).toEqual([]);
    expect(
      await pruneExpiredScopedDrafts(draftStore, assetStore, 'embedded', Number.NaN, { nowMs }),
    ).toEqual([]);

    const deleted = await pruneExpiredScopedDrafts(draftStore, assetStore, 'embedded', maxAgeMs, {
      nowMs,
      extractAssetIds: (d) => (d.assetId ? [d.assetId] : []),
      skipDocIds: new Set(['emb-skipped']),
    });

    expect([...deleted].sort()).toEqual(['emb-expired', 'emb-expired-shared']);
    expect(await assetStore.getAsset('asset-expired-only')).toBeUndefined();
    expect(await assetStore.getAsset('asset-shared-fresh')).toBeDefined();
    expect(await draftStore.getDraft('emb-skipped')).toBeDefined();
    expect(await draftStore.getDraft('emb-fresh')).toBeDefined();
    expect(await draftStore.getDraft('emb-bad-ts')).toBeDefined();
    expect(await draftStore.getDraft('standalone-old')).toBeDefined();
  });
});
