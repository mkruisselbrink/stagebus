// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Compile-time and runtime adapter spike verifying `stagebus/session` meets
 * TwinEntry's binary (`Uint8Array`), async `StorageBackend` codec, `opaque_etag`,
 * pending command journal (`TDraftExtras`), partial replay merge, `ReactiveUndoStore`
 * sync (`onDocumentReplaced`), and `InMemorySnapshotRepository` demo session needs.
 */

import { describe, expect, it } from 'vitest';
import { InMemorySnapshotRepository } from '../../state/idb/in-memory-repository.js';
import { ReactiveUndoStore } from '../../state/reactive-undo-store.js';
import { DocumentSessionManager } from '../document-session-manager.js';
import { IdbDraftStore } from '../idb-stores.js';
import { createOpaqueEtagRevisionStrategy } from '../revision-strategy.js';
import type {
  AppBinaryFileHandle,
  DocLockLease,
  DocumentCodec,
  FilePickerDriverLike,
  OpenedSessionFile,
  SaveAsResult,
  SessionBroadcastMessage,
  SessionChannelHandle,
  SessionEnvLike,
} from '../session-types.js';

interface TwinEntryDoc {
  readonly id: string;
  readonly title: string;
  readonly entries: readonly { readonly id: string; readonly amountCents: number }[];
}

interface TwinCommand {
  readonly opId: string;
  readonly entryId: string;
  readonly deltaCents: number;
}

interface TwinDraftExtras {
  readonly pendingCommands: readonly TwinCommand[];
}

interface TwinMeta {
  readonly entryCount: number;
}

interface MockStorageBackend {
  encode(doc: TwinEntryDoc): Promise<Uint8Array>;
  decode(bytes: Uint8Array): Promise<TwinEntryDoc>;
}

const mockStorageBackend: MockStorageBackend = {
  async encode(doc) {
    return new TextEncoder().encode(JSON.stringify(doc));
  },
  async decode(bytes) {
    return JSON.parse(new TextDecoder().decode(bytes)) as TwinEntryDoc;
  },
};

function createTwinCodec(
  backend: MockStorageBackend,
): DocumentCodec<TwinEntryDoc, TwinMeta, Uint8Array> {
  return {
    serialize: (doc) => backend.encode(doc),
    deserialize: (bytes) => backend.decode(bytes),
    getTitle: (doc) => doc.title,
    extractMetadata: (doc) => ({ entryCount: doc.entries.length }),
    createEmpty: (title = 'New Ledger') => ({
      id: 'ledger-1',
      title,
      entries: [],
    }),
  };
}

function replayPendingCommands(
  baseDoc: TwinEntryDoc,
  commands: readonly TwinCommand[],
): {
  readonly doc: TwinEntryDoc;
  readonly appliedCount: number;
  readonly remainingCommands: readonly TwinCommand[];
} {
  const entries = [...baseDoc.entries];
  let appliedCount = 0;
  const remainingCommands: TwinCommand[] = [];
  for (const cmd of commands) {
    const idx = entries.findIndex((e) => e.id === cmd.entryId);
    if (idx === -1) {
      remainingCommands.push(cmd);
      continue;
    }
    const current = entries[idx]!;
    entries[idx] = { ...current, amountCents: current.amountCents + cmd.deltaCents };
    appliedCount += 1;
  }
  return {
    doc: { ...baseDoc, entries },
    appliedCount,
    remainingCommands,
  };
}

function createInMemoryEnv(): SessionEnvLike<Uint8Array> {
  const activeLocks = new Set<string>();
  let urlDocId: string | null = null;
  let tabDocId: string | null = null;
  return {
    getDocIdFromUrl: () => urlDocId,
    replaceDocQueryParam: (id) => {
      urlDocId = id;
    },
    getTabDocId: () => tabDocId,
    setTabDocId: (id) => {
      tabDocId = id;
    },
    clearTabDocId: () => {
      tabDocId = null;
    },
    async acquireDocLock(docId): Promise<DocLockLease> {
      if (activeLocks.has(docId)) return { acquired: false, release: () => {} };
      activeLocks.add(docId);
      return {
        acquired: true,
        release: () => activeLocks.delete(docId),
      };
    },
    queryOpenDocIds: async () => new Set(activeLocks),
    openBroadcastChannel: (
      _name: string,
      _onMessage: (msg: SessionBroadcastMessage) => void,
    ): SessionChannelHandle | null => null,
    onVisibilityHide: () => () => {},
    onPageHide: () => () => {},
  };
}

describe('TwinEntry stagebus/session adapter spike (zero-DOM)', () => {
  it('supports Uint8Array async backend, opaque_etag, TDraftExtras journal, partial merge, and ReactiveUndoStore sync', async () => {
    const repo = new InMemorySnapshotRepository({
      stores: [
        { name: 'drafts', keyPath: 'docId' },
        { name: 'assets', keyPath: 'assetId' },
      ],
    });
    const draftStore = new IdbDraftStore<TwinEntryDoc, TwinDraftExtras, Uint8Array>(repo);
    const codec = createTwinCodec(mockStorageBackend);

    let diskBytes = await mockStorageBackend.encode({
      id: 'ledger-disk',
      title: 'Acme Ledger',
      entries: [{ id: 'row-1', amountCents: 1000 }],
    });
    let diskMtime = 1000;

    const handle: AppBinaryFileHandle = {
      name: 'acme.sqlite',
      async getFile() {
        return {
          name: 'acme.sqlite',
          lastModified: diskMtime,
          size: diskBytes.byteLength,
          arrayBuffer: async () => new Uint8Array(diskBytes).buffer,
        };
      },
      async createWritable() {
        return {
          write: async (data: Uint8Array) => {
            diskBytes = new Uint8Array(data);
            diskMtime += 100;
          },
          close: async () => {},
        };
      },
      async queryPermission() {
        return 'granted';
      },
    };

    const picker: FilePickerDriverLike<Uint8Array> = {
      async openFile(): Promise<OpenedSessionFile<Uint8Array> | null> {
        return {
          name: 'acme.sqlite',
          content: diskBytes,
          handle,
          fileMeta: { name: 'acme.sqlite', lastModified: diskMtime, size: diskBytes.byteLength },
        };
      },
      async saveFileToHandle(h, content) {
        const w = await h.createWritable();
        await w.write(content);
        await w.close();
        return true;
      },
      async saveFileAs(_content, suggestedName): Promise<SaveAsResult<Uint8Array>> {
        return { saved: true, handle: null, fileName: suggestedName };
      },
      async readFileFromHandle(h) {
        const file = await h.getFile();
        return {
          content: new Uint8Array(await file.arrayBuffer()),
          fileMeta: { name: file.name ?? h.name, lastModified: file.lastModified, size: file.size },
        };
      },
    };

    const undoStore = new ReactiveUndoStore<TwinEntryDoc | null>(null);

    const mgr = new DocumentSessionManager<TwinEntryDoc, TwinMeta, Uint8Array, TwinDraftExtras>({
      codec,
      draftStore,
      env: createInMemoryEnv(),
      filePicker: picker,
      revisionStrategy: createOpaqueEtagRevisionStrategy<Uint8Array>(),
      onDocumentReplaced(doc) {
        undoStore.replace(doc, false);
      },
    });

    await mgr.boot();
    await mgr.openFileFromPicker();
    expect(undoStore.state?.title).toBe('Acme Ledger');
    expect(mgr.getSnapshot().lastSavedDiskHash).toBe(`etag:1000:${diskBytes.byteLength}`);

    // User executes local commands -> undoStore records undoable history & manager autosaves pendingCommands
    const cmd1: TwinCommand = { opId: 'op-1', entryId: 'row-1', deltaCents: 250 };
    const cmd2: TwinCommand = { opId: 'op-2', entryId: 'row-deleted-on-disk', deltaCents: 500 };
    undoStore.update((prev) => ({
      ...prev!,
      entries: [{ id: 'row-1', amountCents: 1250 }],
    }));
    mgr.updateDocument(undoStore.state!, { pendingCommands: [cmd1, cmd2] });
    expect(undoStore.canUndo).toBe(true);

    // Disk file changed externally (row-1 updated to 2000, row-deleted-on-disk removed)
    diskMtime = 2000;
    diskBytes = await mockStorageBackend.encode({
      id: 'ledger-disk',
      title: 'Acme Ledger',
      entries: [{ id: 'row-1', amountCents: 2000 }],
    });

    expect(await mgr.saveToDisk()).toBe(false);
    expect(mgr.getSnapshot().conflict?.reason).toBe('external_disk_change');

    // Adapter decodes pendingFile, replays pendingCommands, and commits partial merge
    const pendingDiskDoc = await codec.deserialize(
      mgr.getSnapshot().conflict!.pendingFile!.content,
    );
    const replay = replayPendingCommands(
      pendingDiskDoc,
      mgr.getSnapshot().appState?.pendingCommands ?? [],
    );
    const mergeResult = await mgr.resolveExternalConflictWithDocument(replay.doc, {
      appState: { pendingCommands: replay.remainingCommands },
      appliedCount: replay.appliedCount,
      failedItems: replay.remainingCommands,
    });

    expect(mergeResult).toEqual({
      status: 'partial',
      appliedCount: 1,
      failedItems: [cmd2],
    });
    expect(undoStore.state?.entries).toEqual([{ id: 'row-1', amountCents: 2250 }]);
    expect(undoStore.canUndo).toBe(false);
    expect(mgr.getSnapshot().appState?.pendingCommands).toEqual([cmd2]);

    await mgr.returnToPicker();
    expect(undoStore.state).toBeNull();

    await mgr.dispose();
  });
});
