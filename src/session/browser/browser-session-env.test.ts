// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

/**
 * Unit and integration tests for `stagebus/session/browser`:
 * `createTextFilePickerDriver`, `createBinaryFilePickerDriver`, `BrowserSessionEnv`,
 * and `consumeLaunchQueue`.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  AppBinaryFileHandle,
  AppTextFileHandle,
  OpenedSessionFile,
} from '../session-types.js';
import {
  createBinaryFilePickerDriver,
  createTextFilePickerDriver,
} from './browser-file-pickers.js';
import {
  BrowserSessionEnv,
  DEFAULT_DOC_LOCK_PREFIX,
  DEFAULT_TAB_STORAGE_KEY,
  consumeLaunchQueue,
} from './browser-session-env.js';

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('createTextFilePickerDriver non-FSAA & iframe fallback', () => {
  it('opens a file via hidden <input type="file"> when showOpenFilePicker is unavailable', async () => {
    const driver = createTextFilePickerDriver({
      pickerWindow: {},
      inputAccept: '.stageplot,.stageplot.json,.json,application/json',
      fallbackOpenName: 'opened.stageplot',
    });
    const openPromise = driver.openFile();

    const input = document.body.querySelector('input[type="file"]') as HTMLInputElement | null;
    expect(input).not.toBeNull();
    expect(input!.accept).toContain('.stageplot');
    expect(input!.accept).toContain('.stageplot.json');

    const payload = JSON.stringify({ format: 'stage-plot-v1', schemaVersion: 1 });
    const fakeFile = {
      name: 'ipad-advance.stageplot',
      lastModified: 1_700_000_000_000,
      size: payload.length,
      text: async () => payload,
    };
    Object.defineProperty(input!, 'files', { value: [fakeFile], configurable: true });
    input!.dispatchEvent(new Event('change'));

    const opened = await openPromise;
    expect(opened).toEqual({
      name: 'ipad-advance.stageplot',
      content: payload,
      handle: null,
      fileMeta: {
        name: 'ipad-advance.stageplot',
        lastModified: 1_700_000_000_000,
        size: payload.length,
      },
    });
    expect(document.body.querySelector('input[type="file"]')).toBeNull();
  });

  it('resolves null and cleans up <input type="file"> on cancel', async () => {
    const driver = createTextFilePickerDriver({ pickerWindow: {} });
    const openPromise = driver.openFile();

    const input = document.body.querySelector('input[type="file"]') as HTMLInputElement | null;
    expect(input).not.toBeNull();
    input!.dispatchEvent(new Event('cancel'));

    const opened = await openPromise;
    expect(opened).toBeNull();
    expect(document.body.querySelector('input[type="file"]')).toBeNull();
  });

  it('bypasses showOpenFilePicker and showSaveFilePicker synchronously when preferFallback is true (embedded iframe)', async () => {
    const showOpenFilePicker = vi.fn();
    const showSaveFilePicker = vi.fn();
    const driver = createTextFilePickerDriver({
      pickerWindow: { showOpenFilePicker, showSaveFilePicker },
      preferFallback: () => true,
    });

    const openPromise = driver.openFile();
    expect(showOpenFilePicker).not.toHaveBeenCalled();
    const input = document.body.querySelector('input[type="file"]') as HTMLInputElement | null;
    expect(input).not.toBeNull();
    input!.dispatchEvent(new Event('cancel'));
    expect(await openPromise).toBeNull();

    const saveRes = await driver.saveFileAs('{"format":"stage-plot-v1"}', 'show.stageplot');
    expect(showSaveFilePicker).not.toHaveBeenCalled();
    expect(saveRes).toEqual({ saved: true, handle: null, fileName: 'show.stageplot' });
  });

  it('falls back to <input type="file"> and download when native pickers throw SecurityError', async () => {
    const secErr = new DOMException(
      "Cross origin sub frames aren't allowed to show a file picker.",
      'SecurityError',
    );
    const driver = createTextFilePickerDriver({
      pickerWindow: {
        showOpenFilePicker: vi.fn().mockRejectedValue(secErr),
        showSaveFilePicker: vi.fn().mockRejectedValue(secErr),
      },
    });

    const openPromise = driver.openFile();
    await new Promise((r) => setTimeout(r, 0));
    const input = document.body.querySelector('input[type="file"]') as HTMLInputElement | null;
    expect(input).not.toBeNull();
    input!.dispatchEvent(new Event('cancel'));
    expect(await openPromise).toBeNull();

    const saveRes = await driver.saveFileAs('{"format":"stage-plot-v1"}', 'show.stageplot');
    expect(saveRes).toEqual({ saved: true, handle: null, fileName: 'show.stageplot' });
  });

  it('reads text content and fileMeta via readFileFromHandle', async () => {
    const driver = createTextFilePickerDriver({ pickerWindow: {} });
    const handle: AppTextFileHandle = {
      name: 'show.json',
      async getFile() {
        return {
          name: 'show.json',
          lastModified: 12345,
          size: 11,
          text: async () => '{"ok":true}',
        };
      },
      async createWritable() {
        return { write: async () => {}, close: async () => {} };
      },
    };

    const result = await driver.readFileFromHandle(handle);
    expect(result).toEqual({
      content: '{"ok":true}',
      fileMeta: { name: 'show.json', lastModified: 12345, size: 11 },
    });
  });
});

describe('createBinaryFilePickerDriver', () => {
  it('opens Uint8Array via native picker with fileMeta, writes via saveFileToHandle, and stats fileMeta on saveFileAs', async () => {
    const bytes = new Uint8Array([0x57, 0x53, 0x53, 0x01]);
    let savedBytes: Uint8Array | null = null;
    const openHandle: AppBinaryFileHandle = {
      name: 'rig.wss',
      async getFile() {
        return {
          name: 'rig.wss',
          lastModified: 2000,
          size: bytes.byteLength,
          arrayBuffer: async () => bytes.slice().buffer,
        };
      },
      async createWritable() {
        return {
          write: async (data) => {
            savedBytes = new Uint8Array(data);
          },
          close: async () => {},
        };
      },
      async queryPermission() {
        return 'granted';
      },
    };

    const saveHandle: AppBinaryFileHandle = {
      name: 'saved-rig.wss',
      async getFile() {
        return {
          name: 'saved-rig.wss',
          lastModified: 3000,
          size: savedBytes?.byteLength ?? 0,
          arrayBuffer: async () => (savedBytes ?? new Uint8Array()).slice().buffer,
        };
      },
      async createWritable() {
        return {
          write: async (data) => {
            savedBytes = new Uint8Array(data);
          },
          close: async () => {},
        };
      },
      async queryPermission() {
        return 'granted';
      },
    };

    const driver = createBinaryFilePickerDriver({
      pickerWindow: {
        showOpenFilePicker: vi.fn().mockResolvedValue([openHandle]),
        showSaveFilePicker: vi.fn().mockResolvedValue(saveHandle),
      },
      mimeType: 'application/octet-stream',
    });

    const opened = await driver.openFile();
    expect(opened).toEqual({
      name: 'rig.wss',
      content: bytes,
      handle: openHandle,
      fileMeta: { name: 'rig.wss', lastModified: 2000, size: 4 },
    });

    const nextBytes = new Uint8Array([9, 8, 7]);
    expect(await driver.saveFileToHandle(openHandle, nextBytes)).toBe(true);
    expect(savedBytes).toEqual(nextBytes);

    const saveRes = await driver.saveFileAs(nextBytes, 'rig-copy.wss');
    expect(saveRes).toEqual({
      saved: true,
      handle: saveHandle,
      fileName: 'saved-rig.wss',
      fileMeta: { name: 'saved-rig.wss', lastModified: 3000, size: 3 },
    });

    const readBack = await driver.readFileFromHandle(saveHandle);
    expect(readBack).toEqual({
      content: nextBytes,
      fileMeta: { name: 'saved-rig.wss', lastModified: 3000, size: 3 },
    });
  });

  it('opens Uint8Array via <input type="file"> fallback and bypasses/falls back cleanly in iframes and SecurityError', async () => {
    const raw = new Uint8Array([1, 2, 3, 4, 5]);
    const fallbackDriver = createBinaryFilePickerDriver({
      pickerWindow: {},
      inputAccept: '.wss',
      fallbackOpenName: 'fallback.wss',
    });
    const openPromise = fallbackDriver.openFile();
    const input = document.body.querySelector('input[type="file"]') as HTMLInputElement | null;
    expect(input).not.toBeNull();
    expect(input!.accept).toBe('.wss');
    Object.defineProperty(input!, 'files', {
      value: [
        {
          name: 'mobile.wss',
          lastModified: 999,
          size: raw.byteLength,
          arrayBuffer: async () => raw.slice().buffer,
        },
      ],
      configurable: true,
    });
    input!.dispatchEvent(new Event('change'));
    expect(await openPromise).toEqual({
      name: 'mobile.wss',
      content: raw,
      handle: null,
      fileMeta: { name: 'mobile.wss', lastModified: 999, size: 5 },
    });

    // Iframe preferFallback bypass
    const showOpenFilePicker = vi.fn();
    const showSaveFilePicker = vi.fn();
    const iframeDriver = createBinaryFilePickerDriver({
      pickerWindow: { showOpenFilePicker, showSaveFilePicker },
      preferFallback: () => true,
    });
    const iframeOpen = iframeDriver.openFile();
    expect(showOpenFilePicker).not.toHaveBeenCalled();
    document.body.querySelector('input[type="file"]')!.dispatchEvent(new Event('cancel'));
    expect(await iframeOpen).toBeNull();
    expect(await iframeDriver.saveFileAs(raw, 'out.wss')).toEqual({
      saved: true,
      handle: null,
      fileName: 'out.wss',
    });
    expect(showSaveFilePicker).not.toHaveBeenCalled();

    // SecurityError fallback
    const secErr = new DOMException('Blocked in cross-origin subframe.', 'SecurityError');
    const secDriver = createBinaryFilePickerDriver({
      pickerWindow: {
        showOpenFilePicker: vi.fn().mockRejectedValue(secErr),
        showSaveFilePicker: vi.fn().mockRejectedValue(secErr),
      },
    });
    const secOpen = secDriver.openFile();
    await new Promise((r) => setTimeout(r, 0));
    document.body.querySelector('input[type="file"]')!.dispatchEvent(new Event('cancel'));
    expect(await secOpen).toBeNull();
    expect(await secDriver.saveFileAs(raw, 'sec.wss')).toEqual({
      saved: true,
      handle: null,
      fileName: 'sec.wss',
    });
  });
});

describe('BrowserSessionEnv & consumeLaunchQueue', () => {
  it('consumeLaunchQueue reads launched file handles cleanly for text and binary payloads', async () => {
    let textConsumer:
      ((params: { readonly files: readonly AppTextFileHandle[] }) => Promise<void>) | null = null;
    const textReceived: OpenedSessionFile<string>[] = [];
    const textHandle: AppTextFileHandle = {
      name: 'launch.stageplot.json',
      async getFile() {
        return {
          name: 'launch.stageplot.json',
          lastModified: 777,
          size: 11,
          text: async () => '{"hello":1}',
        };
      },
      async createWritable() {
        return { write: async () => {}, close: async () => {} };
      },
    };

    const stopText = consumeLaunchQueue(
      (files) => {
        textReceived.push(...files);
      },
      {
        window: {
          launchQueue: {
            setConsumer(fn) {
              textConsumer = fn as typeof textConsumer;
            },
          },
        },
      },
    );

    await textConsumer!({ files: [textHandle] });
    expect(textReceived).toHaveLength(1);
    expect(textReceived[0]?.name).toBe('launch.stageplot.json');
    expect(textReceived[0]?.content).toBe('{"hello":1}');
    expect(textReceived[0]?.fileMeta).toEqual({
      name: 'launch.stageplot.json',
      lastModified: 777,
      size: 11,
    });
    stopText();

    // Binary launchQueue with explicit readPayload avoids coercing bytes through .text()
    let binConsumer:
      ((params: { readonly files: readonly AppBinaryFileHandle[] }) => Promise<void>) | null = null;
    const binReceived: OpenedSessionFile<Uint8Array>[] = [];
    const binaryBytes = new Uint8Array([0x00, 0xff, 0x10, 0x20]);
    const binHandle: AppBinaryFileHandle = {
      name: 'launch.wss',
      async getFile() {
        return {
          name: 'launch.wss',
          lastModified: 888,
          size: 4,
          arrayBuffer: async () => binaryBytes.slice().buffer,
        };
      },
      async createWritable() {
        return { write: async () => {}, close: async () => {} };
      },
    };

    const stopBin = consumeLaunchQueue<Uint8Array>(
      (files) => {
        binReceived.push(...files);
      },
      {
        window: {
          launchQueue: {
            setConsumer(fn) {
              binConsumer = fn as typeof binConsumer;
            },
          },
        },
        readPayload: async (file) => new Uint8Array(await file.arrayBuffer()),
      },
    );

    await binConsumer!({ files: [binHandle] });
    expect(binReceived).toHaveLength(1);
    expect(binReceived[0]?.content).toEqual(binaryBytes);
    expect(binReceived[0]?.fileMeta).toEqual({
      name: 'launch.wss',
      lastModified: 888,
      size: 4,
    });
    stopBin();
  });

  it('wires BrowserSessionEnv to configured doc Web Locks, sessionStorage, and URL query params', async () => {
    const storageMap = new Map<string, string>();
    const requestedLocks: Array<{ readonly name: string; readonly ifAvailable: boolean }> = [];
    const heldNames = new Set<string>();
    let currentSearch = '';
    const originalWindow = globalThis.window;
    const originalNavigator = globalThis.navigator;

    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        location: { pathname: '/', search: '', hash: '' },
        history: {
          replaceState: (_state: unknown, _title: string, nextUrl: string) => {
            const qIndex = nextUrl.indexOf('?');
            currentSearch = qIndex >= 0 ? nextUrl.slice(qIndex) : '';
            (globalThis.window as unknown as { location: { search: string } }).location.search =
              currentSearch;
          },
        },
        sessionStorage: {
          getItem: (k: string) => storageMap.get(k) ?? null,
          setItem: (k: string, v: string) => void storageMap.set(k, v),
          removeItem: (k: string) => void storageMap.delete(k),
        },
      },
    });
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        locks: {
          request: async (
            name: string,
            options: { readonly ifAvailable?: boolean },
            cb: (lock: unknown | null) => Promise<void>,
          ) => {
            requestedLocks.push({ name, ifAvailable: Boolean(options.ifAvailable) });
            if (heldNames.has(name)) {
              await cb(null);
              return;
            }
            heldNames.add(name);
            try {
              await cb({ name });
            } finally {
              heldNames.delete(name);
            }
          },
          query: async () => ({ held: Array.from(heldNames, (name) => ({ name })) }),
        },
      },
    });

    try {
      const defaultEnv = new BrowserSessionEnv();
      defaultEnv.replaceDocQueryParam('doc-browser-1');
      defaultEnv.setTabDocId('doc-browser-1');
      expect(currentSearch).toBe('?doc=doc-browser-1');
      expect(defaultEnv.getDocIdFromUrl()).toBe('doc-browser-1');
      expect(storageMap.get(DEFAULT_TAB_STORAGE_KEY)).toBe('doc-browser-1');
      expect(defaultEnv.getTabDocId()).toBe('doc-browser-1');

      const lease1 = await defaultEnv.acquireDocLock('doc-browser-1');
      expect(lease1.acquired).toBe(true);
      expect(requestedLocks[0]).toEqual({
        name: `${DEFAULT_DOC_LOCK_PREFIX}doc-browser-1`,
        ifAvailable: true,
      });
      expect(await defaultEnv.queryOpenDocIds()).toEqual(new Set(['doc-browser-1']));

      const lease2 = await defaultEnv.acquireDocLock('doc-browser-1');
      expect(lease2.acquired).toBe(false);

      lease1.release();
      await new Promise((r) => setTimeout(r, 0));
      expect(await defaultEnv.queryOpenDocIds()).toEqual(new Set());

      // Configured custom prefix/keys/param
      const customEnv = new BrowserSessionEnv<Uint8Array>({
        tabStorageKey: 'wss.tab.docId',
        lockPrefix: 'wss-doc-',
        docQueryParam: 'project',
        readLaunchPayload: async (file) => new Uint8Array(await file.arrayBuffer()),
      });
      customEnv.replaceDocQueryParam('proj-42');
      customEnv.setTabDocId('proj-42');
      expect(currentSearch).toBe('?doc=doc-browser-1&project=proj-42');
      expect(customEnv.getDocIdFromUrl()).toBe('proj-42');
      expect(storageMap.get('wss.tab.docId')).toBe('proj-42');

      const customLease = await customEnv.acquireDocLock('proj-42');
      expect(customLease.acquired).toBe(true);
      expect(requestedLocks[2]).toEqual({ name: 'wss-doc-proj-42', ifAvailable: true });
      expect(await customEnv.queryOpenDocIds()).toEqual(new Set(['proj-42']));
      customLease.release();
      await new Promise((r) => setTimeout(r, 0));
    } finally {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: originalNavigator,
      });
    }
  });
});
