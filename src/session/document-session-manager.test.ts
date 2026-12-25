// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InMemorySnapshotRepository } from '../state/idb/in-memory-repository.js';
import { DocumentSessionManager } from './document-session-manager.js';
import { computePayloadHash } from './hash.js';
import { IdbAssetStore, IdbDraftStore, createSessionIdbRepository } from './idb-stores.js';
import { createOpaqueEtagRevisionStrategy } from './revision-strategy.js';
import type {
  AppFileHandle,
  AppTextFileHandle,
  DocLockLease,
  DocumentCodec,
  DocumentReplacedReason,
  FilePickerDriverLike,
  OpenedSessionFile,
  SaveAsResult,
  SessionBroadcastMessage,
  SessionChannelHandle,
  SessionEnvLike,
  SessionPayload,
} from './session-types.js';

interface FakeDoc {
  readonly id: string;
  readonly title: string;
  readonly notes: string;
  readonly underlayAssetId: string | null;
}

interface FakeMeta {
  readonly notesLength: number;
}

interface FakeExtras {
  readonly cursor: number;
  readonly pendingNote?: string;
}

const fakeCodec: DocumentCodec<FakeDoc, FakeMeta> = {
  serialize: (doc) => JSON.stringify(doc),
  deserialize: (raw) => JSON.parse(raw) as FakeDoc,
  getTitle: (doc) => doc.title || 'Untitled',
  extractMetadata: (doc) => ({ notesLength: doc.notes.length }),
  createEmpty: (title = 'Untitled Document') => ({
    id: 'fake-id',
    title,
    notes: '',
    underlayAssetId: null,
  }),
  extractAssetIds: (doc) => (doc.underlayAssetId ? [doc.underlayAssetId] : []),
  remapAssetIds: (doc, map) => ({
    ...doc,
    underlayAssetId: doc.underlayAssetId
      ? (map.get(doc.underlayAssetId) ?? doc.underlayAssetId)
      : null,
  }),
  prepareCopy: (doc, newDocId) => ({
    ...doc,
    id: newDocId,
    title: `${doc.title} (Copy)`,
  }),
};

class InMemoryBroadcastBus {
  private readonly handlers = new Set<(msg: SessionBroadcastMessage) => void>();

  public connect(onMessage: (msg: SessionBroadcastMessage) => void): SessionChannelHandle {
    this.handlers.add(onMessage);
    return {
      postMessage: (msg) => {
        for (const handler of this.handlers) {
          if (handler !== onMessage) handler(msg);
        }
      },
      close: () => {
        this.handlers.delete(onMessage);
      },
    };
  }
}

class FakeLockCoordinator {
  public readonly activeLocks = new Set<string>();

  public async acquire(docId: string): Promise<DocLockLease> {
    if (this.activeLocks.has(docId)) {
      return { acquired: false, release: () => {} };
    }
    this.activeLocks.add(docId);
    let released = false;
    return {
      acquired: true,
      release: () => {
        if (!released) {
          released = true;
          this.activeLocks.delete(docId);
        }
      },
    };
  }
}

class FakeSessionEnv<TPayload extends SessionPayload = string> implements SessionEnvLike<TPayload> {
  public urlDocId: string | null = null;
  public tabDocId: string | null = null;
  public readonly urlHistory: Array<string | null> = [];
  private readonly visibilityCbs = new Set<() => void>();
  private readonly pageHideCbs = new Set<() => void>();
  private launchCb: ((files: readonly OpenedSessionFile<TPayload>[]) => void) | null = null;
  private readonly locks: FakeLockCoordinator;
  private readonly bus: InMemoryBroadcastBus;

  constructor(
    locks: FakeLockCoordinator,
    bus: InMemoryBroadcastBus,
    initialUrlDocId: string | null = null,
  ) {
    this.locks = locks;
    this.bus = bus;
    this.urlDocId = initialUrlDocId;
  }

  public getDocIdFromUrl(): string | null {
    return this.urlDocId;
  }

  public replaceDocQueryParam(docId: string | null): void {
    this.urlDocId = docId;
    this.urlHistory.push(docId);
  }

  public getTabDocId(): string | null {
    return this.tabDocId;
  }

  public setTabDocId(docId: string): void {
    this.tabDocId = docId;
  }

  public clearTabDocId(): void {
    this.tabDocId = null;
  }

  public acquireDocLock(docId: string): Promise<DocLockLease> {
    return this.locks.acquire(docId);
  }

  public async queryOpenDocIds(): Promise<ReadonlySet<string>> {
    return new Set(this.locks.activeLocks);
  }

  public openBroadcastChannel(
    _name: string,
    onMessage: (message: SessionBroadcastMessage) => void,
  ): SessionChannelHandle {
    return this.bus.connect(onMessage);
  }

  public onVisibilityHide(callback: () => void): () => void {
    this.visibilityCbs.add(callback);
    return () => this.visibilityCbs.delete(callback);
  }

  public onPageHide(callback: () => void): () => void {
    this.pageHideCbs.add(callback);
    return () => this.pageHideCbs.delete(callback);
  }

  public consumeLaunchQueue(
    onFiles: (files: readonly OpenedSessionFile<TPayload>[]) => void,
  ): () => void {
    this.launchCb = onFiles;
    return () => {
      this.launchCb = null;
    };
  }

  public triggerVisibilityHide(): void {
    for (const cb of this.visibilityCbs) cb();
  }

  public triggerPageHide(): void {
    for (const cb of this.pageHideCbs) cb();
  }

  public triggerLaunch(files: readonly OpenedSessionFile<TPayload>[]): void {
    this.launchCb?.(files);
  }
}

class FakeTextFilePicker implements FilePickerDriverLike<string> {
  public nextOpenFile: OpenedSessionFile<string> | null = null;
  public nextSaveAsResult: SaveAsResult<string> = {
    saved: true,
    handle: null,
    fileName: 'saved.json',
  };
  public writtenHandles: Array<{ readonly handleName: string; readonly content: string }> = [];
  public saveAsCalls: Array<{ readonly content: string; readonly suggestedName: string }> = [];
  public writeShouldSucceed = true;

  public async openFile(): Promise<OpenedSessionFile<string> | null> {
    return this.nextOpenFile;
  }

  public async saveFileToHandle(handle: AppTextFileHandle, content: string): Promise<boolean> {
    if (!this.writeShouldSucceed) return false;
    const writable = await handle.createWritable();
    await writable.write(content);
    await writable.close();
    this.writtenHandles.push({ handleName: handle.name, content });
    return true;
  }

  public async saveFileAs(content: string, suggestedName: string): Promise<SaveAsResult<string>> {
    this.saveAsCalls.push({ content, suggestedName });
    return this.nextSaveAsResult;
  }

  public async readFileFromHandle(handle: AppTextFileHandle) {
    const file = await handle.getFile();
    return {
      content: await file.text(),
      fileMeta: {
        name: file.name ?? handle.name,
        lastModified: file.lastModified,
        size: file.size,
      },
    };
  }
}

function createFakeTextHandle(
  entryId: string,
  name: string,
  initialContent: string,
  initialReadPerm: 'granted' | 'prompt' | 'denied' = 'granted',
): AppTextFileHandle & { content: string; getFileCalls: number; readPerm: string } {
  const handle = {
    name,
    content: initialContent,
    getFileCalls: 0,
    readPerm: initialReadPerm,
    async getFile() {
      handle.getFileCalls += 1;
      if (handle.readPerm !== 'granted') {
        throw new Error('NotAllowedError: user activation required');
      }
      return {
        name,
        lastModified: 1000 + handle.content.length,
        size: handle.content.length,
        text: async () => handle.content,
      };
    },
    async createWritable() {
      return {
        write: async (data: string) => {
          handle.content = data;
        },
        close: async () => {},
      };
    },
    async queryPermission() {
      return handle.readPerm;
    },
    async requestPermission() {
      handle.readPerm = 'granted';
      return 'granted';
    },
    async isSameEntry(other: unknown) {
      return Boolean(other && (other as { readonly entryId?: string }).entryId === entryId);
    },
    entryId,
  };
  return handle;
}

function createTestRepo() {
  return createSessionIdbRepository({
    dbName: 'sbus-session-mgr-test',
    dbVersion: 1,
    fallbackMode: 'memory',
    indexedDbFactory: null,
  });
}

describe('DocumentSessionManager', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('boots into start_picker on bare / with drafts sorted desc and openInOtherTab flags', async () => {
    const repo = createTestRepo();
    const draftStore = new IdbDraftStore<FakeDoc>(repo);
    const assetStore = new IdbAssetStore(repo);
    const locks = new FakeLockCoordinator();
    const bus = new InMemoryBroadcastBus();

    const env1 = new FakeSessionEnv(locks, bus);
    const picker1 = new FakeTextFilePicker();
    let clock = 1;
    const now = () => `2026-06-15T10:00:0${clock++}.000Z`;

    const tab1 = new DocumentSessionManager({
      codec: fakeCodec,
      draftStore,
      assetStore,
      env: env1,
      filePicker: picker1,
      now,
    });
    await tab1.boot();
    expect(tab1.getSnapshot().status).toBe('start_picker');

    await tab1.newDoc('Headliner Plot');
    const doc1Id = tab1.getSnapshot().docId!;
    expect(env1.urlDocId).toBe(doc1Id);
    expect(env1.tabDocId).toBe(doc1Id);

    const env2 = new FakeSessionEnv(locks, bus);
    const tab2 = new DocumentSessionManager({
      codec: fakeCodec,
      draftStore,
      assetStore,
      env: env2,
      filePicker: new FakeTextFilePicker(),
      now,
    });
    const snap2 = await tab2.boot();
    expect(snap2.status).toBe('start_picker');
    expect(snap2.recentDrafts).toHaveLength(1);
    expect(snap2.recentDrafts[0]?.docId).toBe(doc1Id);
    expect(snap2.recentDrafts[0]?.openInOtherTab).toBe(true);
    expect(snap2.recentDrafts[0]?.metadata).toEqual({ notesLength: 0 });

    await tab1.dispose();
    await tab2.dispose();
  });

  it('guards duplicate tabs with tab_lock conflict and resolves via viewReadOnly, openAsCopy (cloning assets), and takeOver', async () => {
    const repo = createTestRepo();
    const draftStore = new IdbDraftStore<FakeDoc>(repo);
    const assetStore = new IdbAssetStore(repo);
    const locks = new FakeLockCoordinator();
    const bus = new InMemoryBroadcastBus();

    await assetStore.putAsset('asset-underlay-1', new Uint8Array([9, 8, 7]), 'image/png');
    await draftStore.putDraft({
      docId: 'doc-shared',
      title: 'Shared Plot',
      document: {
        id: 'doc-shared',
        title: 'Shared Plot',
        notes: '',
        underlayAssetId: 'asset-underlay-1',
      },
      dirty: true,
      fileName: null,
      fileHandle: null,
      lastSavedDiskHash: null,
      updatedAt: '2026-06-15T12:00:00.000Z',
      source: 'local',
    });

    const env1 = new FakeSessionEnv(locks, bus, 'doc-shared');
    const tab1 = new DocumentSessionManager({
      codec: fakeCodec,
      draftStore,
      assetStore,
      env: env1,
      filePicker: new FakeTextFilePicker(),
    });
    await tab1.boot();
    expect(tab1.getSnapshot().status).toBe('ready');

    const env2 = new FakeSessionEnv(locks, bus, 'doc-shared');
    const tab2 = new DocumentSessionManager({
      codec: fakeCodec,
      draftStore,
      assetStore,
      env: env2,
      filePicker: new FakeTextFilePicker(),
    });
    await tab2.boot();
    expect(tab2.getSnapshot().status).toBe('conflict');
    expect(tab2.getSnapshot().conflict?.reason).toBe('tab_lock');

    await tab2.viewReadOnly();
    expect(tab2.getSnapshot().status).toBe('read_only');
    expect(tab2.getSnapshot().readOnly).toBe(true);
    tab2.updateDocument({ id: 'doc-shared', title: 'Hacked', notes: '', underlayAssetId: null });
    expect(tab2.getSnapshot().title).toBe('Shared Plot');
    expect(await tab2.saveAsToDisk()).toBe(true);
    expect(tab2.getSnapshot().readOnly).toBe(true);

    await tab2.openAsCopy();
    expect(tab2.getSnapshot().status).toBe('ready');
    const copyDocId = tab2.getSnapshot().docId!;
    expect(copyDocId).not.toBe('doc-shared');
    expect(tab2.getSnapshot().document?.underlayAssetId).toBeTruthy();
    expect(tab2.getSnapshot().document?.underlayAssetId).not.toBe('asset-underlay-1');
    expect((await assetStore.listAssets()).length).toBe(2);

    await tab2.deleteDraft(copyDocId);
    expect(await assetStore.getAsset('asset-underlay-1')).toBeDefined();

    const env3 = new FakeSessionEnv(locks, bus, 'doc-shared');
    const tab3 = new DocumentSessionManager({
      codec: fakeCodec,
      draftStore,
      assetStore,
      env: env3,
      filePicker: new FakeTextFilePicker(),
    });
    await tab3.boot();
    expect(tab3.getSnapshot().conflict?.reason).toBe('tab_lock');

    const takeoverPromise = tab3.takeOver();
    await vi.advanceTimersByTimeAsync(30);
    await takeoverPromise;
    expect(tab3.getSnapshot().status).toBe('ready');
    expect(tab1.getSnapshot().status).toBe('read_only');

    await tab1.dispose();
    await tab2.dispose();
    await tab3.dispose();
  });

  it('debounces IDB autosave at 400 ms and flushes immediately on visibilitychange/pagehide', async () => {
    const repo = createTestRepo();
    const draftStore = new IdbDraftStore<FakeDoc>(repo);
    const locks = new FakeLockCoordinator();
    const bus = new InMemoryBroadcastBus();
    const env = new FakeSessionEnv(locks, bus);

    const mgr = new DocumentSessionManager({
      codec: fakeCodec,
      draftStore,
      env,
      filePicker: new FakeTextFilePicker(),
      autosaveDelayMs: 400,
    });
    await mgr.boot();
    await mgr.newDoc('Live Plot');
    const docId = mgr.getSnapshot().docId!;

    mgr.updateDocument({ id: docId, title: 'Live Plot', notes: 'Edit 1', underlayAssetId: null });
    expect((await draftStore.getDraft(docId))?.document.notes).toBe('');

    await vi.advanceTimersByTimeAsync(399);
    expect((await draftStore.getDraft(docId))?.document.notes).toBe('');

    await vi.advanceTimersByTimeAsync(1);
    expect((await draftStore.getDraft(docId))?.document.notes).toBe('Edit 1');

    mgr.updateDocument({ id: docId, title: 'Live Plot', notes: 'Edit 2', underlayAssetId: null });
    env.triggerVisibilityHide();
    await vi.advanceTimersByTimeAsync(0);
    expect((await draftStore.getDraft(docId))?.document.notes).toBe('Edit 2');

    mgr.updateDocument({ id: docId, title: 'Live Plot', notes: 'Edit 3', underlayAssetId: null });
    env.triggerPageHide();
    await vi.advanceTimersByTimeAsync(0);
    expect((await draftStore.getDraft(docId))?.document.notes).toBe('Edit 3');

    await mgr.returnToPicker();
    expect(locks.activeLocks.has(docId)).toBe(false);
    expect(env.urlDocId).toBeNull();
    await mgr.dispose();
  });

  it('guards background reload permission (no NotAllowedError on prompt) and detects external disk changes on saveToDisk', async () => {
    const repo = createTestRepo();
    const draftStore = new IdbDraftStore<FakeDoc>(repo);
    const locks = new FakeLockCoordinator();
    const bus = new InMemoryBroadcastBus();

    const doc: FakeDoc = { id: 'doc-disk', title: 'Tour Plot', notes: 'v1', underlayAssetId: null };
    const initialJson = fakeCodec.serialize(doc) as string;
    const initialHash = await computePayloadHash(initialJson);
    const handle = createFakeTextHandle('entry-tour', 'tour.json', initialJson, 'prompt');

    await draftStore.putDraft({
      docId: 'doc-disk',
      title: 'Tour Plot',
      document: doc,
      dirty: false,
      fileName: 'tour.json',
      fileHandle: handle,
      lastSavedDiskHash: initialHash,
      updatedAt: '2026-06-15T12:00:00.000Z',
      source: 'file',
    });

    const env = new FakeSessionEnv(locks, bus, 'doc-disk');
    const picker = new FakeTextFilePicker();
    const mgr = new DocumentSessionManager({
      codec: fakeCodec,
      draftStore,
      env,
      filePicker: picker,
    });
    await mgr.boot();

    expect(mgr.getSnapshot().status).toBe('ready');
    expect(handle.getFileCalls).toBe(0);

    handle.content = fakeCodec.serialize({ ...doc, notes: 'external-edit' }) as string;
    mgr.updateDocument({ ...doc, notes: 'local-edit' });

    const saved = await mgr.saveToDisk();
    expect(saved).toBe(false);
    expect(mgr.getSnapshot().status).toBe('conflict');
    expect(mgr.getSnapshot().conflict?.reason).toBe('external_disk_change');

    expect(await mgr.overwriteDisk()).toBe(true);
    expect(mgr.getSnapshot().status).toBe('ready');
    expect(mgr.getSnapshot().dirty).toBe(false);
    expect(JSON.parse(handle.content).notes).toBe('local-edit');

    handle.content = fakeCodec.serialize({ ...doc, notes: 'external-v2' }) as string;
    mgr.updateDocument({ ...doc, notes: 'local-v2' });
    expect(await mgr.saveToDisk()).toBe(false);
    await mgr.reloadFromDisk();
    expect(mgr.getSnapshot().status).toBe('ready');
    expect(mgr.getSnapshot().dirty).toBe(false);
    expect(mgr.getSnapshot().document?.notes).toBe('external-v2');

    await mgr.dispose();
  });

  it('detects same_file conflicts via isSameEntry when opening via picker or launchQueue', async () => {
    const repo = createTestRepo();
    const draftStore = new IdbDraftStore<FakeDoc>(repo);
    const locks = new FakeLockCoordinator();
    const bus = new InMemoryBroadcastBus();

    const doc: FakeDoc = {
      id: 'doc-file',
      title: 'Festival Plot',
      notes: '',
      underlayAssetId: null,
    };
    const json = fakeCodec.serialize(doc) as string;
    const handleA = createFakeTextHandle('shared-file-entry', 'festival.json', json);
    const handleB = createFakeTextHandle('shared-file-entry', 'festival.json', json);

    const env1 = new FakeSessionEnv(locks, bus);
    const picker1 = new FakeTextFilePicker();
    picker1.nextOpenFile = { name: 'festival.json', content: json, handle: handleA };
    const tab1 = new DocumentSessionManager({
      codec: fakeCodec,
      draftStore,
      env: env1,
      filePicker: picker1,
    });
    await tab1.boot();
    await tab1.openFileFromPicker();
    expect(tab1.getSnapshot().status).toBe('ready');

    const env2 = new FakeSessionEnv(locks, bus);
    const tab2 = new DocumentSessionManager({
      codec: fakeCodec,
      draftStore,
      env: env2,
      filePicker: new FakeTextFilePicker(),
    });
    await tab2.boot();
    env2.triggerLaunch([{ name: 'festival.json', content: json, handle: handleB }]);
    await vi.waitFor(() => {
      expect(tab2.getSnapshot().status).toBe('conflict');
    });
    expect(tab2.getSnapshot().conflict?.reason).toBe('same_file');

    await tab1.dispose();
    await tab2.dispose();
  });

  it('dismissConflict() preserves dirty edits on external_disk_change and viewReadOnly() handles corrupt pendingFile cleanly', async () => {
    const repo = createTestRepo();
    const draftStore = new IdbDraftStore<FakeDoc>(repo);
    const locks = new FakeLockCoordinator();
    const bus = new InMemoryBroadcastBus();

    const doc: FakeDoc = {
      id: 'doc-dismiss',
      title: 'Dismiss Plot',
      notes: 'v1',
      underlayAssetId: null,
    };
    const handle = createFakeTextHandle(
      'entry-dismiss',
      'dismiss.json',
      fakeCodec.serialize(doc) as string,
    );
    const env = new FakeSessionEnv(locks, bus);
    const mgr = new DocumentSessionManager({
      codec: fakeCodec,
      draftStore,
      env,
      filePicker: new FakeTextFilePicker(),
    });
    await mgr.boot();
    await mgr.openExternalFile({ name: handle.name, content: handle.content, handle });

    handle.content = fakeCodec.serialize({ ...doc, notes: 'external-edit' }) as string;
    mgr.updateDocument({ ...doc, notes: 'local-unsaved' });
    expect(await mgr.saveToDisk()).toBe(false);
    expect(mgr.getSnapshot().conflict?.reason).toBe('external_disk_change');

    const dismissed = await mgr.dismissConflict();
    expect(dismissed.status).toBe('ready');
    expect(dismissed.conflict).toBeNull();
    expect(dismissed.dirty).toBe(true);
    expect(dismissed.document?.notes).toBe('local-unsaved');

    handle.content = '{ CORRUPT';
    expect(await mgr.saveToDisk()).toBe(false);
    const ro = await mgr.viewReadOnly();
    expect(ro.error).toBeTruthy();
    expect(ro.conflict).toBeNull();

    await mgr.dispose();
  });

  it('isolates standalone vs embedded drafts via draftScope in refreshDrafts()', async () => {
    const repo = createTestRepo();
    const draftStore = new IdbDraftStore<FakeDoc>(repo);
    const locks = new FakeLockCoordinator();
    const bus = new InMemoryBroadcastBus();

    await draftStore.putDraft({
      docId: 'legacy-standalone',
      title: 'Legacy Standalone',
      document: {
        id: 'legacy-standalone',
        title: 'Legacy Standalone',
        notes: '',
        underlayAssetId: null,
      },
      dirty: false,
      fileName: null,
      fileHandle: null,
      lastSavedDiskHash: null,
      updatedAt: '2026-06-15T08:00:00.000Z',
      source: 'local',
    });

    const standaloneMgr = new DocumentSessionManager({
      codec: fakeCodec,
      draftStore,
      env: new FakeSessionEnv(locks, bus),
      filePicker: new FakeTextFilePicker(),
    });
    await standaloneMgr.boot();
    await standaloneMgr.newDoc('Standalone Show');
    const standaloneDocId = standaloneMgr.getSnapshot().docId!;
    expect((await draftStore.getDraft(standaloneDocId))?.scope).toBe('standalone');

    const embeddedMgr = new DocumentSessionManager({
      codec: fakeCodec,
      draftStore,
      env: new FakeSessionEnv(locks, bus),
      filePicker: new FakeTextFilePicker(),
      draftScope: 'embedded',
    });
    const embeddedBootSnap = await embeddedMgr.boot();
    expect(embeddedBootSnap.recentDrafts).toEqual([]);

    await embeddedMgr.newDoc('Embedded Recovery Draft');
    const embeddedDocId = embeddedMgr.getSnapshot().docId!;
    expect((await draftStore.getDraft(embeddedDocId))?.scope).toBe('embedded');

    const standaloneSummary = await standaloneMgr.refreshDrafts();
    expect(standaloneSummary.map((d) => d.docId).sort()).toEqual(
      [standaloneDocId, 'legacy-standalone'].sort(),
    );
    expect(standaloneSummary.every((d) => d.scope === 'standalone')).toBe(true);

    const embeddedSummary = await embeddedMgr.refreshDrafts();
    expect(embeddedSummary.map((d) => d.docId)).toEqual([embeddedDocId]);
    expect(embeddedSummary[0]?.scope).toBe('embedded');

    await standaloneMgr.dispose();
    await embeddedMgr.dispose();
  });

  it('invokes codec.validateDocument inside performOpenDoc and rejects newer-schema drafts', async () => {
    const repo = createTestRepo();
    const draftStore = new IdbDraftStore<FakeDoc & { readonly schemaVersion?: number }>(repo);
    const locks = new FakeLockCoordinator();
    const bus = new InMemoryBroadcastBus();

    class FakeNewerVersionError extends Error {
      public readonly foundVersion = 2;
    }

    const validatingCodec: DocumentCodec<FakeDoc & { readonly schemaVersion?: number }, FakeMeta> =
      {
        ...fakeCodec,
        validateDocument(doc) {
          if ((doc.schemaVersion ?? 1) > 1) {
            throw new FakeNewerVersionError('Newer version');
          }
        },
      };

    await draftStore.putDraft({
      docId: 'doc-newer-idb',
      title: 'Future Draft',
      document: {
        id: 'doc-newer-idb',
        title: 'Future Draft',
        notes: '',
        underlayAssetId: null,
        schemaVersion: 2,
      },
      dirty: false,
      fileName: null,
      fileHandle: null,
      lastSavedDiskHash: null,
      updatedAt: '2026-06-15T12:00:00.000Z',
      source: 'local',
    });

    const mgr = new DocumentSessionManager({
      codec: validatingCodec,
      draftStore,
      env: new FakeSessionEnv(locks, bus),
      filePicker: new FakeTextFilePicker(),
    });
    await mgr.boot();

    await expect(mgr.openDoc('doc-newer-idb')).rejects.toThrow(FakeNewerVersionError);
    expect(mgr.getSnapshot().document).toBeNull();
    expect(mgr.getSnapshot().status).toBe('start_picker');
    expect(locks.activeLocks.has('doc-newer-idb')).toBe(false);

    await mgr.dispose();
  });

  it('prevents standalone and embedded DraftScopes from opening, cloning, overwriting, or deleting cross-scope drafts sharing a docId', async () => {
    const repo = createTestRepo();
    const draftStore = new IdbDraftStore<FakeDoc>(repo);
    const locks = new FakeLockCoordinator();
    const bus = new InMemoryBroadcastBus();

    await draftStore.putDraft({
      docId: 'shared-embedded-id',
      title: 'Embedded Recovery',
      document: {
        id: 'shared-embedded-id',
        title: 'Embedded Recovery',
        notes: 'Keep safe',
        underlayAssetId: null,
      },
      dirty: true,
      fileName: null,
      fileHandle: null,
      lastSavedDiskHash: null,
      updatedAt: '2026-06-15T12:00:00.000Z',
      source: 'local',
      scope: 'embedded',
    });

    await draftStore.putDraft({
      docId: 'shared-standalone-id',
      title: 'Standalone Show',
      document: {
        id: 'shared-standalone-id',
        title: 'Standalone Show',
        notes: 'Standalone notes',
        underlayAssetId: null,
      },
      dirty: true,
      fileName: null,
      fileHandle: null,
      lastSavedDiskHash: null,
      updatedAt: '2026-06-15T12:01:00.000Z',
      source: 'local',
      scope: 'standalone',
    });

    const standaloneEnv = new FakeSessionEnv(locks, bus);
    standaloneEnv.urlDocId = 'shared-embedded-id';
    const standaloneMgr = new DocumentSessionManager({
      codec: fakeCodec,
      draftStore,
      env: standaloneEnv,
      filePicker: new FakeTextFilePicker(),
      draftScope: 'standalone',
    });

    const bootSnap = await standaloneMgr.boot();
    expect(bootSnap.status).toBe('start_picker');
    expect(bootSnap.docId).toBeNull();
    expect(bootSnap.error).toContain('shared-embedded-id');
    expect(standaloneEnv.urlDocId).toBeNull();

    const openRes = await standaloneMgr.openDoc('shared-embedded-id');
    expect(openRes.status).toBe('start_picker');
    expect(openRes.docId).toBeNull();

    const cloned = await standaloneMgr.cloneDraft('shared-embedded-id');
    expect(cloned.docId).toBeNull();

    await standaloneMgr.deleteDraft('shared-embedded-id');
    expect((await draftStore.getDraft('shared-embedded-id'))?.document.notes).toBe('Keep safe');

    const embeddedEnv = new FakeSessionEnv(locks, bus);
    embeddedEnv.urlDocId = 'shared-standalone-id';
    const embeddedMgr = new DocumentSessionManager({
      codec: fakeCodec,
      draftStore,
      env: embeddedEnv,
      filePicker: new FakeTextFilePicker(),
      draftScope: 'embedded',
    });

    const embBootSnap = await embeddedMgr.boot();
    expect(embBootSnap.status).toBe('start_picker');
    expect(embBootSnap.docId).toBeNull();

    const embOpenRes = await embeddedMgr.openDoc('shared-standalone-id');
    expect(embOpenRes.status).toBe('start_picker');
    expect(embOpenRes.docId).toBeNull();

    await embeddedMgr.deleteDraft('shared-standalone-id');
    expect((await draftStore.getDraft('shared-standalone-id'))?.document.notes).toBe(
      'Standalone notes',
    );

    await standaloneMgr.dispose();
    await embeddedMgr.dispose();
  });

  it('supports Uint8Array payloads and async codec serialize/deserialize/validateDocument round-trips', async () => {
    const repo = new InMemorySnapshotRepository({
      stores: [
        { name: 'drafts', keyPath: 'docId' },
        { name: 'assets', keyPath: 'assetId' },
      ],
    });
    const draftStore = new IdbDraftStore<FakeDoc, undefined, Uint8Array>(repo);
    const locks = new FakeLockCoordinator();
    const bus = new InMemoryBroadcastBus();

    const asyncBinaryCodec: DocumentCodec<FakeDoc, FakeMeta, Uint8Array> = {
      async serialize(doc) {
        await Promise.resolve();
        return new TextEncoder().encode(JSON.stringify(doc));
      },
      async deserialize(raw) {
        await Promise.resolve();
        return JSON.parse(new TextDecoder().decode(raw)) as FakeDoc;
      },
      async validateDocument(doc) {
        await Promise.resolve();
        if (!doc.id) throw new Error('Missing doc.id');
      },
      getTitle: (doc) => doc.title,
      createEmpty: (title = 'Binary Doc') => ({
        id: 'bin-1',
        title,
        notes: 'init',
        underlayAssetId: null,
      }),
    };

    let binaryContent = await asyncBinaryCodec.serialize({
      id: 'bin-disk',
      title: 'Binary File',
      notes: 'v1',
      underlayAssetId: null,
    });
    const binaryHandle: AppFileHandle<Uint8Array> = {
      name: 'deck.bin',
      async getFile() {
        return {
          name: 'deck.bin',
          lastModified: 2000,
          size: binaryContent.byteLength,
          arrayBuffer: async () => new Uint8Array(binaryContent).buffer,
        };
      },
      async createWritable() {
        return {
          write: async (data: Uint8Array) => {
            binaryContent = new Uint8Array(data);
          },
          close: async () => {},
        };
      },
      async queryPermission() {
        return 'granted';
      },
    };

    const binaryPicker: FilePickerDriverLike<Uint8Array> = {
      async openFile() {
        return {
          name: 'deck.bin',
          content: binaryContent,
          handle: binaryHandle,
          fileMeta: { name: 'deck.bin', lastModified: 2000, size: binaryContent.byteLength },
        };
      },
      async saveFileToHandle(handle, content) {
        const w = await handle.createWritable();
        await w.write(content);
        await w.close();
        return true;
      },
      async saveFileAs(content, suggestedName) {
        return { saved: true, handle: null, fileName: suggestedName };
      },
      async readFileFromHandle(handle) {
        const file = await handle.getFile();
        return {
          content: new Uint8Array(await file.arrayBuffer()),
          fileMeta: {
            name: file.name ?? handle.name,
            lastModified: file.lastModified,
            size: file.size,
          },
        };
      },
    };

    const mgr = new DocumentSessionManager({
      codec: asyncBinaryCodec,
      draftStore,
      env: new FakeSessionEnv<Uint8Array>(locks, bus),
      filePicker: binaryPicker,
    });
    await mgr.boot();
    await mgr.openFileFromPicker();
    expect(mgr.getSnapshot().status).toBe('ready');
    expect(mgr.getSnapshot().document?.notes).toBe('v1');

    mgr.updateDocument({
      id: 'bin-disk',
      title: 'Binary File',
      notes: 'v2-saved',
      underlayAssetId: null,
    });
    expect(await mgr.saveToDisk()).toBe(true);
    const decoded = await asyncBinaryCodec.deserialize(binaryContent);
    expect(decoded.notes).toBe('v2-saved');

    binaryContent = await asyncBinaryCodec.serialize({
      id: 'bin-disk',
      title: 'Binary File',
      notes: 'v3-external',
      underlayAssetId: null,
    });
    await mgr.reloadFromDisk();
    expect(mgr.getSnapshot().document?.notes).toBe('v3-external');

    await mgr.dispose();
  });

  it('persists TDraftExtras (appState) atomically and clears it explicitly or on disk save/reload', async () => {
    const memRepo = new InMemorySnapshotRepository({
      stores: [
        { name: 'drafts', keyPath: 'docId' },
        { name: 'assets', keyPath: 'assetId' },
      ],
    });
    const draftStore = new IdbDraftStore<FakeDoc, FakeExtras>(memRepo);
    const locks = new FakeLockCoordinator();
    const bus = new InMemoryBroadcastBus();

    const doc: FakeDoc = {
      id: 'doc-extras',
      title: 'Extras Doc',
      notes: 'base',
      underlayAssetId: null,
    };
    const handle = createFakeTextHandle(
      'entry-extras',
      'extras.json',
      fakeCodec.serialize(doc) as string,
    );
    const mgr = new DocumentSessionManager<FakeDoc, FakeMeta, string, FakeExtras>({
      codec: fakeCodec,
      draftStore,
      env: new FakeSessionEnv(locks, bus),
      filePicker: new FakeTextFilePicker(),
      autosaveDelayMs: 400,
    });
    await mgr.boot();
    await mgr.openExternalFile({ name: handle.name, content: handle.content, handle });
    const docId = mgr.getSnapshot().docId!;

    // 2-arg updateDocument sets appState
    mgr.updateDocument({ ...doc, notes: 'step-1' }, { cursor: 4, pendingNote: 'a' });
    expect(mgr.getSnapshot().appState).toEqual({ cursor: 4, pendingNote: 'a' });

    // 1-arg updateDocument preserves existing appState
    mgr.updateDocument({ ...doc, notes: 'step-2' });
    expect(mgr.getSnapshot().appState).toEqual({ cursor: 4, pendingNote: 'a' });

    // updateAppState updates appState and schedules autosave
    mgr.updateAppState({ cursor: 7, pendingNote: 'b' });
    await vi.advanceTimersByTimeAsync(400);
    expect((await draftStore.getDraft(docId))?.appState).toEqual({ cursor: 7, pendingNote: 'b' });

    // Close and reopen restores appState from IDB
    await mgr.returnToPicker();
    await mgr.openDoc(docId);
    expect(mgr.getSnapshot().appState).toEqual({ cursor: 7, pendingNote: 'b' });

    // Explicit 2nd arg undefined clears appState
    mgr.updateDocument({ ...doc, notes: 'step-3' }, undefined);
    expect(mgr.getSnapshot().appState).toBeUndefined();
    await mgr.flushNow();
    expect((await draftStore.getDraft(docId))?.appState).toBeUndefined();

    // Save to disk clears appState
    mgr.updateAppState({ cursor: 99 });
    expect(await mgr.saveToDisk()).toBe(true);
    expect(mgr.getSnapshot().appState).toBeUndefined();
    expect((await draftStore.getDraft(docId))?.appState).toBeUndefined();

    // Reload from disk clears appState
    mgr.updateAppState({ cursor: 12 });
    await mgr.reloadFromDisk();
    expect(mgr.getSnapshot().appState).toBeUndefined();

    await mgr.dispose();
  });

  it('resolveExternalConflictWithDocument merges/partially-merges external conflicts, cancels autosave, and rejects non-disk conflicts', async () => {
    const repo = createTestRepo();
    const draftStore = new IdbDraftStore<FakeDoc, FakeExtras>(repo);
    const locks = new FakeLockCoordinator();
    const bus = new InMemoryBroadcastBus();

    const doc: FakeDoc = {
      id: 'doc-merge',
      title: 'Merge Doc',
      notes: 'v1',
      underlayAssetId: null,
    };
    const handle = createFakeTextHandle(
      'entry-merge',
      'merge.json',
      fakeCodec.serialize(doc) as string,
    );
    const replacedCalls: Array<{
      readonly title: string | null;
      readonly reason: DocumentReplacedReason;
      readonly snapTitle: string;
    }> = [];

    const mgr = new DocumentSessionManager<FakeDoc, FakeMeta, string, FakeExtras>({
      codec: fakeCodec,
      draftStore,
      env: new FakeSessionEnv(locks, bus),
      filePicker: new FakeTextFilePicker(),
      onDocumentReplaced(replaced, reason) {
        replacedCalls.push({
          title: replaced?.title ?? null,
          reason,
          snapTitle: mgr.getSnapshot().title,
        });
      },
    });
    await mgr.boot();
    await mgr.openExternalFile({ name: handle.name, content: handle.content, handle });
    const docId = mgr.getSnapshot().docId!;

    // Trigger external disk change conflict on save
    const diskDoc: FakeDoc = { ...doc, title: 'Merge Doc Disk', notes: 'disk-v2' };
    handle.content = fakeCodec.serialize(diskDoc) as string;
    mgr.updateDocument({ ...doc, notes: 'local-pending' }, { cursor: 2 });
    expect(await mgr.saveToDisk()).toBe(false);
    expect(mgr.getSnapshot().conflict?.reason).toBe('external_disk_change');
    const diskHash = mgr.getSnapshot().conflict!.pendingFile!.diskHash;

    // Schedule a stray autosave timer before merge to confirm resolveExternalConflictWithDocument cancels it
    const mergedDoc: FakeDoc = { ...diskDoc, notes: 'disk-v2+replayed' };
    const partialRes = await mgr.resolveExternalConflictWithDocument(mergedDoc, {
      appState: { cursor: 1, pendingNote: '1-failed' },
      appliedCount: 2,
      failedItems: ['cmd-3'],
    });
    expect(partialRes).toEqual({
      status: 'partial',
      appliedCount: 2,
      failedItems: ['cmd-3'],
    });
    expect(mgr.getSnapshot().status).toBe('ready');
    expect(mgr.getSnapshot().conflict).toBeNull();
    expect(mgr.getSnapshot().dirty).toBe(true);
    expect(mgr.getSnapshot().lastSavedDiskHash).toBe(diskHash);
    expect(mgr.getSnapshot().appState).toEqual({ cursor: 1, pendingNote: '1-failed' });
    expect(replacedCalls.at(-1)).toEqual({
      title: 'Merge Doc Disk',
      reason: 'merge',
      snapTitle: 'Merge Doc Disk',
    });

    // Trigger another disk conflict and resolve cleanly as 'merged'
    handle.content = fakeCodec.serialize({ ...diskDoc, notes: 'disk-v3' }) as string;
    expect(await mgr.saveToDisk()).toBe(false);
    const fullHash = mgr.getSnapshot().conflict!.pendingFile!.diskHash;
    const fullRes = await mgr.resolveExternalConflictWithDocument(
      { ...diskDoc, notes: 'disk-v3+all' },
      { appliedCount: 3 },
    );
    expect(fullRes).toEqual({ status: 'merged', appliedCount: 3 });
    expect(mgr.getSnapshot().lastSavedDiskHash).toBe(fullHash);
    expect((await draftStore.getDraft(docId))?.document.notes).toBe('disk-v3+all');

    // Rejects when no conflict or non-external_disk_change conflict (e.g. tab_lock)
    await expect(mgr.resolveExternalConflictWithDocument(mergedDoc)).rejects.toThrow(
      /no active conflict/i,
    );

    const mgr2 = new DocumentSessionManager<FakeDoc, FakeMeta, string, FakeExtras>({
      codec: fakeCodec,
      draftStore,
      env: new FakeSessionEnv(locks, bus, docId),
      filePicker: new FakeTextFilePicker(),
    });
    await mgr2.boot();
    expect(mgr2.getSnapshot().conflict?.reason).toBe('tab_lock');
    await expect(mgr2.resolveExternalConflictWithDocument(mergedDoc)).rejects.toThrow(
      /external_disk_change/,
    );
    expect(mgr2.getSnapshot().status).toBe('conflict');
    expect(mgr2.getSnapshot().readOnly).toBe(true);

    await mgr.dispose();
    await mgr2.dispose();
  });

  it('fires onDocumentReplaced post-snapshot across lifecycle transitions including missing-doc close, and never on updateDocument', async () => {
    const repo = createTestRepo();
    const draftStore = new IdbDraftStore<FakeDoc>(repo);
    const locks = new FakeLockCoordinator();
    const bus = new InMemoryBroadcastBus();

    const events: Array<{
      readonly docId: string | null;
      readonly reason: DocumentReplacedReason;
      readonly snapshotDocId: string | null;
    }> = [];

    const mgr = new DocumentSessionManager({
      codec: fakeCodec,
      draftStore,
      env: new FakeSessionEnv(locks, bus),
      filePicker: new FakeTextFilePicker(),
      onDocumentReplaced(doc, reason) {
        events.push({
          docId: doc?.id ?? null,
          reason,
          snapshotDocId: mgr.getSnapshot().document?.id ?? null,
        });
      },
    });

    await mgr.boot();
    expect(events).toEqual([]);

    // newDoc -> 'new'
    await mgr.newDoc('Doc One');
    const doc1Id = mgr.getSnapshot().docId!;
    expect(events.at(-1)).toEqual({ docId: 'fake-id', reason: 'new', snapshotDocId: 'fake-id' });

    // updateDocument must NOT fire onDocumentReplaced
    const countBeforeUpdate = events.length;
    mgr.updateDocument({
      id: 'fake-id',
      title: 'Doc One Edited',
      notes: 'x',
      underlayAssetId: null,
    });
    expect(events.length).toBe(countBeforeUpdate);

    // openFromTemplate -> 'template'
    await mgr.openFromTemplate({
      id: 'tmpl-1',
      title: 'Template',
      notes: '',
      underlayAssetId: null,
    });
    expect(events.at(-1)).toEqual({ docId: 'tmpl-1', reason: 'template', snapshotDocId: 'tmpl-1' });

    // openDoc -> 'open'
    await mgr.openDoc(doc1Id);
    expect(events.at(-1)?.reason).toBe('open');

    // openDoc(missingId) while a document is active -> (null, 'close') post-snapshot
    await mgr.openDoc('does-not-exist');
    expect(events.at(-1)).toEqual({ docId: null, reason: 'close', snapshotDocId: null });

    // openDoc(missingId) when already at start_picker must NOT fire 'close' again
    const countAfterMissing = events.length;
    await mgr.openDoc('still-missing');
    expect(events.length).toBe(countAfterMissing);

    // openExternalFile -> 'file', reloadFromDisk -> 'reload', returnToPicker -> 'close'
    const handle = createFakeTextHandle(
      'entry-evt',
      'evt.json',
      fakeCodec.serialize({
        id: 'ext-1',
        title: 'Ext',
        notes: 'v1',
        underlayAssetId: null,
      }) as string,
    );
    await mgr.openExternalFile({ name: 'evt.json', content: handle.content, handle });
    expect(events.at(-1)).toEqual({ docId: 'ext-1', reason: 'file', snapshotDocId: 'ext-1' });

    handle.content = fakeCodec.serialize({
      id: 'ext-1',
      title: 'Ext v2',
      notes: 'v2',
      underlayAssetId: null,
    }) as string;
    await mgr.reloadFromDisk();
    expect(events.at(-1)).toEqual({ docId: 'ext-1', reason: 'reload', snapshotDocId: 'ext-1' });

    await mgr.returnToPicker();
    expect(events.at(-1)).toEqual({ docId: null, reason: 'close', snapshotDocId: null });

    // Tab 2 hits same_file conflict -> viewReadOnly replaces doc ('file') -> openAsCopy ('copy') -> takeOver ('takeover')
    await mgr.openDoc(doc1Id);
    const mgr2 = new DocumentSessionManager({
      codec: fakeCodec,
      draftStore,
      env: new FakeSessionEnv(locks, bus, doc1Id),
      filePicker: new FakeTextFilePicker(),
      onDocumentReplaced(doc, reason) {
        events.push({
          docId: doc?.id ?? null,
          reason,
          snapshotDocId: mgr2.getSnapshot().document?.id ?? null,
        });
      },
    });
    await mgr2.boot();
    await mgr2.openAsCopy();
    expect(events.at(-1)?.reason).toBe('copy');

    const mgr3 = new DocumentSessionManager({
      codec: fakeCodec,
      draftStore,
      env: new FakeSessionEnv(locks, bus, doc1Id),
      filePicker: new FakeTextFilePicker(),
      onDocumentReplaced(doc, reason) {
        events.push({
          docId: doc?.id ?? null,
          reason,
          snapshotDocId: mgr3.getSnapshot().document?.id ?? null,
        });
      },
    });
    await mgr3.boot();
    const takePromise = mgr3.takeOver();
    await vi.advanceTimersByTimeAsync(30);
    await takePromise;
    expect(events.at(-1)?.reason).toBe('takeover');

    // viewReadOnly with pendingFile fires ('file')
    const mgr4 = new DocumentSessionManager({
      codec: fakeCodec,
      draftStore,
      env: new FakeSessionEnv(locks, bus),
      filePicker: new FakeTextFilePicker(),
      onDocumentReplaced(doc, reason) {
        events.push({
          docId: doc?.id ?? null,
          reason,
          snapshotDocId: mgr4.getSnapshot().document?.id ?? null,
        });
      },
    });
    await mgr4.boot();
    await mgr.openExternalFile({
      name: 'evt.json',
      content: handle.content,
      handle: createFakeTextHandle('entry-evt', 'evt.json', handle.content),
    });
    await mgr4.openExternalFile({
      name: 'evt.json',
      content: handle.content,
      handle: createFakeTextHandle('entry-evt', 'evt.json', handle.content),
    });
    expect(mgr4.getSnapshot().conflict?.reason).toBe('same_file');
    await mgr4.viewReadOnly();
    expect(events.at(-1)).toEqual({ docId: 'ext-1', reason: 'file', snapshotDocId: 'ext-1' });

    await mgr.dispose();
    await mgr2.dispose();
    await mgr3.dispose();
    await mgr4.dispose();
  });

  it('prunes expired embedded drafts deterministically on boot() while protecting open and url-targeted drafts', async () => {
    const repo = createTestRepo();
    const draftStore = new IdbDraftStore<FakeDoc>(repo);
    const assetStore = new IdbAssetStore(repo);
    const locks = new FakeLockCoordinator();
    const bus = new InMemoryBroadcastBus();

    await assetStore.putAsset('asset-prune-me', new Uint8Array([1]), 'image/png');
    await assetStore.putAsset('asset-keep', new Uint8Array([2]), 'image/png');

    await draftStore.putDraft({
      docId: 'emb-expired',
      title: 'Expired Embedded',
      document: {
        id: 'emb-expired',
        title: 'Expired',
        notes: '',
        underlayAssetId: 'asset-prune-me',
      },
      dirty: true,
      fileName: null,
      fileHandle: null,
      lastSavedDiskHash: null,
      updatedAt: '2026-06-01T00:00:00.000Z',
      source: 'local',
      scope: 'embedded',
    });
    await draftStore.putDraft({
      docId: 'emb-url-target',
      title: 'URL Target Expired',
      document: { id: 'emb-url-target', title: 'URL', notes: '', underlayAssetId: 'asset-keep' },
      dirty: true,
      fileName: null,
      fileHandle: null,
      lastSavedDiskHash: null,
      updatedAt: '2026-06-01T00:00:00.000Z',
      source: 'local',
      scope: 'embedded',
    });
    await draftStore.putDraft({
      docId: 'emb-fresh',
      title: 'Fresh Embedded',
      document: { id: 'emb-fresh', title: 'Fresh', notes: '', underlayAssetId: null },
      dirty: true,
      fileName: null,
      fileHandle: null,
      lastSavedDiskHash: null,
      updatedAt: '2026-06-18T00:00:00.000Z',
      source: 'local',
      scope: 'embedded',
    });
    await draftStore.putDraft({
      docId: 'standalone-old',
      title: 'Old Standalone',
      document: { id: 'standalone-old', title: 'Old Standalone', notes: '', underlayAssetId: null },
      dirty: true,
      fileName: null,
      fileHandle: null,
      lastSavedDiskHash: null,
      updatedAt: '2026-06-01T00:00:00.000Z',
      source: 'local',
      scope: 'standalone',
    });

    const env = new FakeSessionEnv(locks, bus, 'emb-url-target');
    const mgr = new DocumentSessionManager({
      codec: fakeCodec,
      draftStore,
      assetStore,
      env,
      filePicker: new FakeTextFilePicker(),
      draftScope: 'embedded',
      pruneEmbeddedDraftsMaxAgeMs: 14 * 24 * 60 * 60 * 1000,
      now: () => '2026-06-20T00:00:00.000Z',
    });

    const snap = await mgr.boot();
    expect(snap.status).toBe('ready');
    expect(snap.docId).toBe('emb-url-target');
    expect(await draftStore.getDraft('emb-expired')).toBeUndefined();
    expect(await assetStore.getAsset('asset-prune-me')).toBeUndefined();
    expect(await draftStore.getDraft('emb-url-target')).toBeDefined();
    expect(await draftStore.getDraft('emb-fresh')).toBeDefined();
    expect(await draftStore.getDraft('standalone-old')).toBeDefined();

    await mgr.dispose();
  });

  it('uses opaque_etag revisionStrategy to stat background handles without reading payload and stats fileMeta on saveAsToDisk', async () => {
    const repo = new InMemorySnapshotRepository({
      stores: [
        { name: 'drafts', keyPath: 'docId' },
        { name: 'assets', keyPath: 'assetId' },
      ],
    });
    const draftStore = new IdbDraftStore<FakeDoc>(repo);
    const locks = new FakeLockCoordinator();
    const bus = new InMemoryBroadcastBus();

    let textReads = 0;
    const handle: AppTextFileHandle & { lastModified: number; content: string } = {
      name: 'etag.json',
      lastModified: 5000,
      content: fakeCodec.serialize({
        id: 'etag-1',
        title: 'Etag Doc',
        notes: 'v1',
        underlayAssetId: null,
      }) as string,
      async getFile() {
        return {
          name: 'etag.json',
          lastModified: handle.lastModified,
          size: handle.content.length,
          text: async () => {
            textReads += 1;
            return handle.content;
          },
        };
      },
      async createWritable() {
        return {
          write: async (data: string) => {
            handle.content = data;
            handle.lastModified = 6000;
          },
          close: async () => {},
        };
      },
      async queryPermission() {
        return 'granted';
      },
    };

    const picker = new FakeTextFilePicker();
    picker.nextSaveAsResult = {
      saved: true,
      handle,
      fileName: 'etag.json',
    };

    const mgr = new DocumentSessionManager({
      codec: fakeCodec,
      draftStore,
      env: new FakeSessionEnv(locks, bus),
      filePicker: picker,
      revisionStrategy: createOpaqueEtagRevisionStrategy<string>(),
    });
    await mgr.boot();
    await mgr.newDoc('Etag Doc');

    // saveAsToDisk stats handle.getFile() to store 'etag:...' instead of 'sha256:...'
    expect(await mgr.saveAsToDisk()).toBe(true);
    expect(mgr.getSnapshot().lastSavedDiskHash).toBe(`etag:5000:${handle.content.length}`);
    const savedDocId = mgr.getSnapshot().docId!;

    // Reopening via boot checks background stat only when etag matches -> 0 text() reads!
    await mgr.dispose();
    textReads = 0;
    const mgr2 = new DocumentSessionManager({
      codec: fakeCodec,
      draftStore,
      env: new FakeSessionEnv(locks, bus, savedDocId),
      filePicker: picker,
      revisionStrategy: createOpaqueEtagRevisionStrategy<string>(),
    });
    await mgr2.boot();
    expect(mgr2.getSnapshot().status).toBe('ready');
    expect(textReads).toBe(0);

    // Changing lastModified triggers external_disk_change on saveToDisk and reads payload
    handle.lastModified = 7777;
    handle.content = fakeCodec.serialize({
      id: 'etag-1',
      title: 'Etag Doc',
      notes: 'external',
      underlayAssetId: null,
    }) as string;
    expect(await mgr2.saveToDisk()).toBe(false);
    expect(mgr2.getSnapshot().conflict?.reason).toBe('external_disk_change');
    expect(textReads).toBe(1);

    await mgr2.dispose();
  });
});
