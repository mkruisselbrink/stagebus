// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { DocumentSessionManager } from './document-session-manager.js';
import { computePayloadHash } from './hash.js';
import { IdbAssetStore, IdbDraftStore, createSessionIdbRepository } from './idb-stores.js';
import type {
  AppTextFileHandle,
  DocLockLease,
  DocumentCodec,
  DraftRecord,
  FilePickerDriverLike,
  OpenedSessionFile,
  SaveAsResult,
  SessionBroadcastMessage,
  SessionChannelHandle,
  SessionEnvLike,
} from './session-types.js';

interface TestDoc {
  readonly id: string;
  readonly title: string;
  readonly revision: number;
  readonly assets: readonly string[];
  readonly items: readonly string[];
}

const testCodec: DocumentCodec<TestDoc> = {
  serialize: (doc) => JSON.stringify(doc),
  deserialize: (raw) => {
    try {
      return JSON.parse(raw) as TestDoc;
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      throw new Error(`Invalid test document syntax: ${reason}`, { cause: err });
    }
  },
  getTitle: (doc) => doc.title.trim() || 'Untitled',
  createEmpty: (title = 'Untitled Document') => ({
    id: `doc-${title.toLowerCase().replace(/\s+/g, '-')}`,
    title,
    revision: 1,
    assets: [],
    items: [],
  }),
  extractAssetIds: (doc) => doc.assets,
  remapAssetIds: (doc, map) => ({
    ...doc,
    assets: doc.assets.map((id) => map.get(id) ?? id),
  }),
  prepareCopy: (doc, newDocId) => ({
    ...doc,
    id: newDocId,
    revision: 1,
    title: doc.title.endsWith('(Copy)') ? doc.title : `${doc.title} (Copy)`,
  }),
};

function makeTestDoc(
  title: string,
  assets: readonly string[] = [],
  items: readonly string[] = [],
  revision = 1,
): TestDoc {
  return {
    id: `show-${title.toLowerCase().replace(/\s+/g, '-')}`,
    title,
    revision,
    assets,
    items,
  };
}

type PermissionStateLike = 'granted' | 'denied' | 'prompt';

class VirtualDiskFile {
  public readonly entryId: string;
  public name: string;
  public content: string;
  public readPermission: PermissionStateLike;
  public writePermission: PermissionStateLike;
  public throwOnUnauthorizedGetFile: boolean;
  public getFileCalls = 0;

  constructor(options: {
    readonly entryId: string;
    readonly name: string;
    readonly content: string;
    readonly readPermission?: PermissionStateLike;
    readonly writePermission?: PermissionStateLike;
    readonly throwOnUnauthorizedGetFile?: boolean;
  }) {
    this.entryId = options.entryId;
    this.name = options.name;
    this.content = options.content;
    this.readPermission = options.readPermission ?? 'granted';
    this.writePermission = options.writePermission ?? 'granted';
    this.throwOnUnauthorizedGetFile = options.throwOnUnauthorizedGetFile ?? true;
  }

  public createHandle(): AppTextFileHandle & { readonly entryId: string } {
    return {
      entryId: this.entryId,
      name: this.name,
      queryPermission: async (desc) =>
        desc.mode === 'readwrite' ? this.writePermission : this.readPermission,
      requestPermission: async (desc) =>
        desc.mode === 'readwrite' ? this.writePermission : this.readPermission,
      getFile: async () => {
        this.getFileCalls += 1;
        if (this.throwOnUnauthorizedGetFile && this.readPermission !== 'granted') {
          throw Object.assign(
            new Error(
              'User activation is required to read a file handle without granted permission.',
            ),
            { name: 'NotAllowedError' },
          );
        }
        return {
          name: this.name,
          lastModified: 1_000 + this.content.length,
          size: this.content.length,
          text: async () => this.content,
        };
      },
      createWritable: async () => {
        let buffer = '';
        return {
          write: async (data: string) => {
            buffer += data;
          },
          close: async () => {
            this.content = buffer;
          },
        };
      },
      isSameEntry: async (other) =>
        Boolean(other && (other as { readonly entryId?: string }).entryId === this.entryId),
    };
  }
}

class SimulatedFilePickerDriver implements FilePickerDriverLike<string> {
  public nextOpenFile: OpenedSessionFile<string> | null = null;
  public nextSaveAsResult: SaveAsResult<string> | null = null;
  public readonly virtualFiles = new Map<AppTextFileHandle, VirtualDiskFile>();

  public registerVirtualFile(file: VirtualDiskFile): AppTextFileHandle {
    const handle = file.createHandle();
    this.virtualFiles.set(handle, file);
    return handle;
  }

  public async openFile(): Promise<OpenedSessionFile<string> | null> {
    const file = this.nextOpenFile;
    this.nextOpenFile = null;
    return file;
  }

  public async saveFileToHandle(handle: AppTextFileHandle, content: string): Promise<boolean> {
    const virtual = this.virtualFiles.get(handle);
    if (virtual) {
      if (virtual.writePermission !== 'granted') return false;
      virtual.content = content;
      return true;
    }
    const writable = await handle.createWritable();
    await writable.write(content);
    await writable.close();
    return true;
  }

  public async saveFileAs(content: string, suggestedName: string): Promise<SaveAsResult<string>> {
    if (this.nextSaveAsResult) {
      const preset = this.nextSaveAsResult;
      this.nextSaveAsResult = null;
      if (preset.saved && preset.handle) {
        await this.saveFileToHandle(preset.handle, content);
      }
      return preset;
    }
    const file = new VirtualDiskFile({
      entryId: `disk-${suggestedName}-${Date.now()}`,
      name: suggestedName,
      content,
    });
    return { saved: true, handle: this.registerVirtualFile(file), fileName: suggestedName };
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

interface ChannelSubscriber {
  readonly channelName: string;
  readonly deliver: (message: SessionBroadcastMessage) => void;
}

const DOC_LOCK_PREFIX = 'sbus-doc-';

class SimulatedTabEnv implements SessionEnvLike<string> {
  public urlDocId: string | null;
  public tabDocId: string | null;
  private readonly cluster: SharedStorageCluster;
  private readonly tabLocks = new Set<string>();
  private readonly channels = new Set<ChannelSubscriber>();
  private readonly visibilityListeners = new Set<() => void>();
  private readonly pageHideListeners = new Set<() => void>();
  private readonly launchListeners = new Set<
    (files: readonly OpenedSessionFile<string>[]) => void
  >();

  constructor(
    cluster: SharedStorageCluster,
    initial: { readonly urlDocId?: string | null; readonly tabDocId?: string | null } = {},
  ) {
    this.cluster = cluster;
    this.urlDocId = initial.urlDocId ?? null;
    this.tabDocId = initial.tabDocId ?? null;
  }

  public getDocIdFromUrl(): string | null {
    return this.urlDocId;
  }

  public replaceDocQueryParam(docId: string | null): void {
    this.urlDocId = docId;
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

  public async acquireDocLock(docId: string): Promise<DocLockLease> {
    const lockName = `${DOC_LOCK_PREFIX}${docId}`;
    if (this.cluster.heldLocks.has(lockName)) {
      return { acquired: false, release: () => {} };
    }
    this.cluster.heldLocks.add(lockName);
    this.tabLocks.add(lockName);
    let released = false;
    return {
      acquired: true,
      release: () => {
        if (released) return;
        released = true;
        this.cluster.heldLocks.delete(lockName);
        this.tabLocks.delete(lockName);
      },
    };
  }

  public async queryOpenDocIds(): Promise<ReadonlySet<string>> {
    const docIds = new Set<string>();
    for (const lockName of this.cluster.heldLocks) {
      if (lockName.startsWith(DOC_LOCK_PREFIX)) {
        docIds.add(lockName.slice(DOC_LOCK_PREFIX.length));
      }
    }
    return docIds;
  }

  public openBroadcastChannel(
    channelName: string,
    onMessage: (message: SessionBroadcastMessage) => void,
  ): SessionChannelHandle {
    const subscriber: ChannelSubscriber = { channelName, deliver: onMessage };
    this.channels.add(subscriber);
    this.cluster.channelSubscribers.add(subscriber);
    return {
      postMessage: (message) => {
        for (const peer of this.cluster.channelSubscribers) {
          if (peer !== subscriber && peer.channelName === channelName) {
            peer.deliver(message);
          }
        }
      },
      close: () => {
        this.channels.delete(subscriber);
        this.cluster.channelSubscribers.delete(subscriber);
      },
    };
  }

  public onVisibilityHide(callback: () => void): () => void {
    this.visibilityListeners.add(callback);
    return () => this.visibilityListeners.delete(callback);
  }

  public onPageHide(callback: () => void): () => void {
    this.pageHideListeners.add(callback);
    return () => this.pageHideListeners.delete(callback);
  }

  public consumeLaunchQueue(
    onFiles: (files: readonly OpenedSessionFile<string>[]) => void,
  ): () => void {
    this.launchListeners.add(onFiles);
    return () => this.launchListeners.delete(onFiles);
  }

  public simulateCrashClose(): void {
    for (const lockName of this.tabLocks) this.cluster.heldLocks.delete(lockName);
    this.tabLocks.clear();
    for (const sub of this.channels) this.cluster.channelSubscribers.delete(sub);
    this.channels.clear();
    this.visibilityListeners.clear();
    this.pageHideListeners.clear();
    this.launchListeners.clear();
  }
}

class SharedStorageCluster {
  public readonly repo = createSessionIdbRepository({
    dbName: 'sbus-session-acceptance-test',
    dbVersion: 1,
    fallbackMode: 'memory',
    indexedDbFactory: null,
  });
  public readonly draftStore = new IdbDraftStore<TestDoc>(this.repo);
  public readonly assetStore = new IdbAssetStore(this.repo, () => this.tickIso());
  public readonly heldLocks = new Set<string>();
  public readonly channelSubscribers = new Set<ChannelSubscriber>();
  private clockMs = Date.parse('2026-12-19T10:00:00.000Z');

  public tickIso(): string {
    this.clockMs += 1_000;
    return new Date(this.clockMs).toISOString();
  }

  public createTabEnv(
    initial: { readonly urlDocId?: string | null; readonly tabDocId?: string | null } = {},
  ): SimulatedTabEnv {
    return new SimulatedTabEnv(this, initial);
  }

  public hasLock(docId: string): boolean {
    return this.heldLocks.has(`${DOC_LOCK_PREFIX}${docId}`);
  }
}

function createTestSession(
  cluster: SharedStorageCluster,
  env: SimulatedTabEnv,
  filePicker = new SimulatedFilePickerDriver(),
  autosaveDelayMs = 25,
): DocumentSessionManager<TestDoc> {
  return new DocumentSessionManager<TestDoc>({
    codec: testCodec,
    draftStore: cluster.draftStore,
    assetStore: cluster.assetStore,
    env,
    filePicker,
    autosaveDelayMs,
    now: () => cluster.tickIso(),
  });
}

async function waitMs(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

describe('Session Lifecycle Acceptance & Adversarial Regressions', () => {
  const activeSessions: DocumentSessionManager<TestDoc>[] = [];

  afterEach(async () => {
    while (activeSessions.length > 0) {
      await activeSessions.pop()?.dispose();
    }
  });

  it('boots on bare / into start_picker with recent drafts sorted by updatedAt desc and live openInOtherTab', async () => {
    const cluster = new SharedStorageCluster();
    const drafts: DraftRecord<TestDoc>[] = [
      {
        docId: 'doc-older',
        title: 'Older Festival',
        document: testCodec.createEmpty!('Older Festival'),
        dirty: false,
        fileName: 'older.stageplot.json',
        lastSavedDiskHash: 'hash-older',
        updatedAt: '2026-12-19T08:00:00.000Z',
        source: 'file',
      },
      {
        docId: 'doc-active',
        title: 'Live Open Show',
        document: testCodec.createEmpty!('Live Open Show'),
        dirty: true,
        fileName: null,
        lastSavedDiskHash: null,
        updatedAt: '2026-12-19T09:00:00.000Z',
        source: 'local',
      },
      {
        docId: 'doc-newer',
        title: 'Newer Club Show',
        document: testCodec.createEmpty!('Newer Club Show'),
        dirty: true,
        fileName: null,
        lastSavedDiskHash: null,
        updatedAt: '2026-12-19T10:00:00.000Z',
        source: 'template',
      },
    ];
    for (const draft of drafts) await cluster.draftStore.putDraft(draft);

    const tabA = createTestSession(cluster, cluster.createTabEnv({ urlDocId: 'doc-active' }));
    activeSessions.push(tabA);
    await tabA.boot();

    const tabB = createTestSession(cluster, cluster.createTabEnv({ urlDocId: null }));
    activeSessions.push(tabB);
    const snap = await tabB.boot();

    expect(snap.status).toBe('start_picker');
    expect(snap.docId).toBeNull();
    expect(snap.recentDrafts.map((d) => [d.docId, d.dirty, d.openInOtherTab])).toEqual([
      ['doc-newer', true, false],
      ['doc-active', true, true],
      ['doc-older', false, false],
    ]);
  });

  it('binds ?doc=<uuid> and sessionStorage on newDoc/openFromTemplate and recovers dirty edits across reload', async () => {
    const cluster = new SharedStorageCluster();
    const tabEnv = cluster.createTabEnv();
    const session = createTestSession(cluster, tabEnv, new SimulatedFilePickerDriver(), 20);
    activeSessions.push(session);

    await session.boot();
    const created = await session.newDoc('Tour Opener');
    expect(created.status).toBe('ready');
    expect(created.docId).toBeTruthy();
    expect(tabEnv.urlDocId).toBe(created.docId);
    expect(tabEnv.tabDocId).toBe(created.docId);

    const templateSnap = await session.openFromTemplate(
      makeTestDoc('Template Plot', ['asset-tpl'], ['Template Wedge']),
    );
    const docId = templateSnap.docId!;
    expect(templateSnap.source).toBe('template');
    expect(tabEnv.urlDocId).toBe(docId);
    expect(tabEnv.tabDocId).toBe(docId);
    expect(cluster.hasLock(docId)).toBe(true);

    session.updateDocument({
      ...templateSnap.document!,
      title: 'Crash Recovery Show',
      items: ['Drum Riser 8x8'],
    });
    await waitMs(45);

    tabEnv.simulateCrashClose();
    expect(cluster.hasLock(docId)).toBe(false);

    const reloadedEnv = cluster.createTabEnv({
      urlDocId: tabEnv.urlDocId,
      tabDocId: tabEnv.tabDocId,
    });
    const reloaded = createTestSession(cluster, reloadedEnv);
    activeSessions.push(reloaded);
    const recovered = await reloaded.boot();

    expect(recovered.status).toBe('ready');
    expect(recovered.docId).toBe(docId);
    expect(recovered.dirty).toBe(true);
    expect(recovered.title).toBe('Crash Recovery Show');
    expect(recovered.document?.items[0]).toBe('Drum Riser 8x8');
  });

  it('guards duplicate-tab lock with conflict -> viewReadOnly, openAsCopy (cloned asset), and takeOver', async () => {
    const cluster = new SharedStorageCluster();
    await cluster.assetStore.putAsset(
      'asset-underlay-1',
      new Uint8Array([10, 20, 30]),
      'image/png',
    );
    await cluster.draftStore.putDraft({
      docId: 'doc-shared',
      title: 'Main Stage Plot',
      document: makeTestDoc('Main Stage Plot', ['asset-underlay-1'], ['Center Wedge']),
      dirty: true,
      fileName: null,
      lastSavedDiskHash: null,
      updatedAt: '2026-12-19T09:30:00.000Z',
      source: 'local',
    });

    const tabA = createTestSession(cluster, cluster.createTabEnv({ urlDocId: 'doc-shared' }));
    activeSessions.push(tabA);
    expect((await tabA.boot()).status).toBe('ready');

    const tabB = createTestSession(
      cluster,
      cluster.createTabEnv({ urlDocId: 'doc-shared' }),
      new SimulatedFilePickerDriver(),
      15,
    );
    activeSessions.push(tabB);
    expect((await tabB.boot()).conflict?.reason).toBe('tab_lock');

    const roSnap = await tabB.viewReadOnly();
    expect(roSnap.status).toBe('read_only');
    expect(roSnap.readOnly).toBe(true);
    tabB.updateDocument(makeTestDoc('Should Not Persist', ['asset-underlay-1']));
    await waitMs(35);
    expect((await cluster.draftStore.getDraft('doc-shared'))?.title).toBe('Main Stage Plot');

    const tabCEnv = cluster.createTabEnv({ urlDocId: 'doc-shared' });
    const tabC = createTestSession(cluster, tabCEnv);
    activeSessions.push(tabC);
    expect((await tabC.boot()).conflict?.reason).toBe('tab_lock');
    const copySnap = await tabC.openAsCopy();
    expect(copySnap.status).toBe('ready');
    expect(copySnap.docId).not.toBe('doc-shared');
    expect(tabCEnv.urlDocId).toBe(copySnap.docId);
    const copiedAssetId = copySnap.document?.assets[0];
    expect(copiedAssetId).toBeTruthy();
    expect(copiedAssetId).not.toBe('asset-underlay-1');
    expect((await cluster.assetStore.getAsset(copiedAssetId!))?.data).toEqual(
      new Uint8Array([10, 20, 30]),
    );

    const tabD = createTestSession(cluster, cluster.createTabEnv({ urlDocId: 'doc-shared' }));
    activeSessions.push(tabD);
    expect((await tabD.boot()).conflict?.reason).toBe('tab_lock');
    const takenSnap = await tabD.takeOver();
    expect(takenSnap.status).toBe('ready');
    expect(takenSnap.readOnly).toBe(false);
    expect(tabA.getSnapshot().status).toBe('read_only');
    expect(tabA.getSnapshot().readOnly).toBe(true);
    expect(cluster.hasLock('doc-shared')).toBe(true);
  });

  it('triggers same_file conflict via isSameEntry across tabs and resolves via viewReadOnly, openAsCopy, and reloadFromDisk', async () => {
    const cluster = new SharedStorageCluster();
    const initialDoc = makeTestDoc('Club Night', ['asset-club'], ['Vocal Mic']);
    const initialSerialized = testCodec.serialize(initialDoc) as string;
    const diskFile = new VirtualDiskFile({
      entryId: 'fs-entry-club-1',
      name: 'club-night.stageplot.json',
      content: initialSerialized,
    });

    const pickerA = new SimulatedFilePickerDriver();
    const handleA = pickerA.registerVirtualFile(diskFile);
    const tabA = createTestSession(cluster, cluster.createTabEnv(), pickerA);
    activeSessions.push(tabA);
    await tabA.boot();
    const snapA = await tabA.openExternalFile({
      name: diskFile.name,
      content: initialSerialized,
      handle: handleA,
    });
    const docIdA = snapA.docId!;

    const diskV2 = makeTestDoc('Club Night Reloaded', ['asset-club'], ['Updated Wedge']);
    diskFile.content = testCodec.serialize(diskV2) as string;

    const pickerB = new SimulatedFilePickerDriver();
    const handleB = pickerB.registerVirtualFile(diskFile);
    const tabB = createTestSession(cluster, cluster.createTabEnv(), pickerB);
    activeSessions.push(tabB);
    await tabB.boot();
    pickerB.nextOpenFile = { name: diskFile.name, content: diskFile.content, handle: handleB };
    const sameFileConflict = await tabB.openFileFromPicker();
    expect(sameFileConflict.conflict?.reason).toBe('same_file');

    const roB = await tabB.viewReadOnly();
    expect(roB.status).toBe('read_only');
    expect(roB.title).toBe('Club Night Reloaded');

    const pickerC = new SimulatedFilePickerDriver();
    const handleC = pickerC.registerVirtualFile(diskFile);
    const tabC = createTestSession(cluster, cluster.createTabEnv(), pickerC);
    activeSessions.push(tabC);
    await tabC.boot();
    expect(
      (
        await tabC.openExternalFile({
          name: diskFile.name,
          content: diskFile.content,
          handle: handleC,
        })
      ).conflict?.reason,
    ).toBe('same_file');
    const copyC = await tabC.openAsCopy();
    expect(copyC.status).toBe('ready');
    expect(copyC.docId).not.toBe(docIdA);

    const pickerD = new SimulatedFilePickerDriver();
    const handleD = pickerD.registerVirtualFile(diskFile);
    const tabD = createTestSession(cluster, cluster.createTabEnv(), pickerD);
    activeSessions.push(tabD);
    await tabD.boot();
    expect(
      (
        await tabD.openExternalFile({
          name: diskFile.name,
          content: diskFile.content,
          handle: handleD,
        })
      ).conflict?.reason,
    ).toBe('same_file');

    await tabA.returnToPicker();
    expect(cluster.hasLock(docIdA)).toBe(false);

    const reloadedD = await tabD.reloadFromDisk();
    expect(reloadedD.status).toBe('ready');
    expect(reloadedD.docId).toBe(docIdA);
    expect(reloadedD.dirty).toBe(false);
    expect(reloadedD.title).toBe('Club Night Reloaded');
  });

  it('releases previous Web Locks cleanly when switching via openDoc, newDoc, and returnToPicker', async () => {
    const cluster = new SharedStorageCluster();
    for (const [docId, title, updatedAt] of [
      ['doc-1', 'Doc 1', '2026-12-19T08:00:00.000Z'],
      ['doc-2', 'Doc 2', '2026-12-19T09:00:00.000Z'],
    ] as const) {
      await cluster.draftStore.putDraft({
        docId,
        title,
        document: testCodec.createEmpty!(title),
        dirty: false,
        fileName: null,
        lastSavedDiskHash: null,
        updatedAt,
        source: 'local',
      });
    }

    const tab = createTestSession(cluster, cluster.createTabEnv());
    activeSessions.push(tab);
    await tab.boot();

    await tab.openDoc('doc-1');
    expect(cluster.hasLock('doc-1')).toBe(true);

    await tab.openDoc('doc-2');
    expect(cluster.hasLock('doc-1')).toBe(false);
    expect(cluster.hasLock('doc-2')).toBe(true);

    const snapNew = await tab.newDoc('Doc 3');
    const doc3Id = snapNew.docId!;
    expect(cluster.hasLock('doc-2')).toBe(false);
    expect(cluster.hasLock(doc3Id)).toBe(true);

    const pickerSnap = await tab.returnToPicker();
    expect(pickerSnap.status).toBe('start_picker');
    expect(cluster.hasLock(doc3Id)).toBe(false);
  });

  it('skips background getFile() on prompt handles and detects external_disk_change on saveToDisk()', async () => {
    const cluster = new SharedStorageCluster();
    const initialDoc = testCodec.createEmpty!('Disk Sync Show');
    const initialText = testCodec.serialize(initialDoc) as string;
    const initialHash = await computePayloadHash(initialText);

    const diskFile = new VirtualDiskFile({
      entryId: 'fs-perm-1',
      name: 'disk-sync.stageplot.json',
      content: initialText,
      readPermission: 'prompt',
      writePermission: 'granted',
      throwOnUnauthorizedGetFile: true,
    });
    const handle = diskFile.createHandle();

    await cluster.draftStore.putDraft({
      docId: 'doc-perm',
      title: 'Disk Sync Show',
      document: initialDoc,
      dirty: false,
      fileName: diskFile.name,
      fileHandle: handle,
      lastSavedDiskHash: initialHash,
      updatedAt: '2026-12-19T09:00:00.000Z',
      source: 'file',
    });

    const externalDoc: TestDoc = { ...initialDoc, title: 'External Disk Edit' };
    diskFile.content = testCodec.serialize(externalDoc) as string;

    const picker = new SimulatedFilePickerDriver();
    picker.virtualFiles.set(handle, diskFile);
    const session = createTestSession(
      cluster,
      cluster.createTabEnv({ urlDocId: 'doc-perm' }),
      picker,
    );
    activeSessions.push(session);

    const bootSnap = await session.boot();
    expect(bootSnap.status).toBe('ready');
    expect(diskFile.getFileCalls).toBe(0);

    diskFile.readPermission = 'granted';
    session.updateDocument({ ...initialDoc, title: 'Local Unsaved Edit' });

    expect(await session.saveToDisk()).toBe(false);
    expect(session.getSnapshot().status).toBe('conflict');
    expect(session.getSnapshot().conflict?.reason).toBe('external_disk_change');

    const copySnap = await session.openAsCopy();
    expect(copySnap.status).toBe('ready');
    expect(copySnap.docId).not.toBe('doc-perm');
    expect(JSON.parse(diskFile.content).title).toBe('External Disk Edit');

    const conflictReload = await session.openDoc('doc-perm');
    expect(conflictReload.conflict?.reason).toBe('external_disk_change');

    const reloaded = await session.reloadFromDisk();
    expect(reloaded.status).toBe('ready');
    expect(reloaded.title).toBe('External Disk Edit');
    expect(reloaded.dirty).toBe(false);

    session.updateDocument({ ...reloaded.document!, title: 'Local Wins Over Disk' });
    diskFile.content = testCodec.serialize({
      ...externalDoc,
      title: 'Second External Edit',
    }) as string;
    expect(await session.saveToDisk()).toBe(false);
    expect(session.getSnapshot().conflict?.reason).toBe('external_disk_change');

    expect(await session.overwriteDisk()).toBe(true);
    expect(session.getSnapshot().status).toBe('ready');
    expect(session.getSnapshot().dirty).toBe(false);
    expect(JSON.parse(diskFile.content).title).toBe('Local Wins Over Disk');
  });

  it('preserves shared IDB assets across draft deletion until the final referencing draft is deleted', async () => {
    const cluster = new SharedStorageCluster();
    const sharedAssetId = 'asset-shared-plan';
    await cluster.assetStore.putAsset(
      sharedAssetId,
      new Uint8Array([1, 2, 3, 4]),
      'image/png',
      'stage-floorplan.png',
    );
    await cluster.draftStore.putDraft({
      docId: 'draft-a',
      title: 'Draft A',
      document: makeTestDoc('Draft A', [sharedAssetId]),
      dirty: true,
      fileName: null,
      lastSavedDiskHash: null,
      updatedAt: '2026-12-19T09:00:00.000Z',
      source: 'local',
    });
    await cluster.draftStore.putDraft({
      docId: 'draft-b',
      title: 'Draft B',
      document: makeTestDoc('Draft B', [sharedAssetId]),
      dirty: true,
      fileName: null,
      lastSavedDiskHash: null,
      updatedAt: '2026-12-19T09:05:00.000Z',
      source: 'local',
    });

    const session = createTestSession(cluster, cluster.createTabEnv());
    activeSessions.push(session);
    await session.boot();

    await session.deleteDraft('draft-a');
    expect(await cluster.draftStore.getDraft('draft-a')).toBeUndefined();
    expect(await cluster.assetStore.getAsset(sharedAssetId)).toBeDefined();

    await session.deleteDraft('draft-b');
    expect(await cluster.draftStore.getDraft('draft-b')).toBeUndefined();
    expect(await cluster.assetStore.getAsset(sharedAssetId)).toBeUndefined();
  });

  it('survives rapid overlapping updateDocument() and flushNow() calls', async () => {
    const cluster = new SharedStorageCluster();
    const session = createTestSession(
      cluster,
      cluster.createTabEnv(),
      new SimulatedFilePickerDriver(),
      10,
    );
    activeSessions.push(session);
    await session.boot();
    const created = await session.newDoc('Rapid Edits');
    const docId = created.docId!;
    const base = created.document!;

    for (let i = 1; i <= 50; i++) {
      session.updateDocument({ ...base, revision: i, title: `Edit ${i}` });
      if (i % 10 === 0) void session.flushNow();
    }
    await session.flushNow();
    await waitMs(30);

    const saved = await cluster.draftStore.getDraft(docId);
    expect(saved?.title).toBe('Edit 50');
    expect(saved?.document.revision).toBe(50);
  });

  it('takeOver() after same_file conflict loads target document and releases prior lock', async () => {
    const cluster = new SharedStorageCluster();
    const picker = new SimulatedFilePickerDriver();
    const doc = testCodec.createEmpty!('Shared Show');
    const file = new VirtualDiskFile({
      entryId: 'shared-entry-regression',
      name: 'shared-show.stageplot.json',
      content: testCodec.serialize(doc) as string,
    });
    const handle = picker.registerVirtualFile(file);

    const tab1 = createTestSession(cluster, cluster.createTabEnv(), picker, 10);
    activeSessions.push(tab1);
    await tab1.boot();
    const s1 = await tab1.openExternalFile({ name: file.name, content: file.content, handle });
    expect(s1.status).toBe('ready');
    const sharedDocId = s1.docId!;

    const tab2 = createTestSession(cluster, cluster.createTabEnv(), picker, 10);
    activeSessions.push(tab2);
    await tab2.boot();
    const conflict = await tab2.openExternalFile({
      name: file.name,
      content: file.content,
      handle,
    });
    expect(conflict.status).toBe('conflict');
    expect(conflict.conflict?.reason).toBe('same_file');

    const takenOver = await tab2.takeOver();
    expect(takenOver.status).toBe('ready');
    expect(takenOver.readOnly).toBe(false);
    expect(takenOver.docId).toBe(sharedDocId);
    expect(takenOver.document).not.toBeNull();
    expect(takenOver.title).toBe('Shared Show');
    expect(tab1.getSnapshot().readOnly).toBe(true);
  });

  it('reloadFromDisk() on a corrupt pendingFile surfaces snapshot.error without throwing', async () => {
    const cluster = new SharedStorageCluster();
    const picker = new SimulatedFilePickerDriver();
    const session = createTestSession(cluster, cluster.createTabEnv(), picker, 10);
    activeSessions.push(session);
    await session.boot();

    const doc = testCodec.createEmpty!('Valid Doc');
    const diskFile = new VirtualDiskFile({
      entryId: 'corrupt-reload-entry',
      name: 'corrupt.stageplot.json',
      content: testCodec.serialize(doc) as string,
    });
    const handle = picker.registerVirtualFile(diskFile);
    await session.openExternalFile({ name: diskFile.name, content: diskFile.content, handle });

    diskFile.content = '{ CORRUPT DISK FILE';
    const saved = await session.saveToDisk();
    expect(saved).toBe(false);
    expect(session.getSnapshot().conflict?.reason).toBe('external_disk_change');

    const reloaded = await session.reloadFromDisk();
    expect(reloaded.error).toMatch(/syntax/i);
  });

  it('concurrent openDoc() calls on the same tab do not leak Web Locks', async () => {
    const cluster = new SharedStorageCluster();
    const seed = createTestSession(
      cluster,
      cluster.createTabEnv(),
      new SimulatedFilePickerDriver(),
      10,
    );
    await seed.boot();
    const docAId = (await seed.newDoc('Doc A')).docId!;
    const docBId = (await seed.newDoc('Doc B')).docId!;
    await seed.dispose();

    const tab = createTestSession(
      cluster,
      cluster.createTabEnv(),
      new SimulatedFilePickerDriver(),
      10,
    );
    activeSessions.push(tab);
    await tab.boot();
    await Promise.all([tab.openDoc(docAId), tab.openDoc(docBId)]);
    await tab.returnToPicker();

    expect(cluster.hasLock(docAId)).toBe(false);
    expect(cluster.hasLock(docBId)).toBe(false);
  });
});
