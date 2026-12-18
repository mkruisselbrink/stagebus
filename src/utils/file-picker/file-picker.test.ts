// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  openBinaryFileViaPicker,
  openTextFileViaPicker,
  saveBinaryFileAs,
  saveBinaryFileToHandle,
  saveTextFileAs,
  saveTextFileToHandle,
  supportsOpenFilePicker,
  supportsOpenTextFilePicker,
  supportsSaveFilePicker,
  supportsSaveTextFilePicker,
  type BinaryFileHandleLike,
  type BinaryFilePayloadLike,
  type BinaryFilePickerWindowLike,
  type FilePickerAcceptType,
  type TextFileHandleLike,
  type TextFilePayloadLike,
} from './index.js';

function createMockHandle(
  name: string,
  initialText = '',
  permission: { query?: string; request?: string } = {},
) {
  const written: string[] = [];
  let closed = false;
  const handle: TextFileHandleLike = {
    name,
    getFile: vi.fn(async () => ({
      name,
      text: async () => initialText,
    })),
    createWritable: vi.fn(async () => ({
      write: async (data: string) => {
        written.push(data);
      },
      close: async () => {
        closed = true;
      },
    })),
    ...(permission.query !== undefined
      ? { queryPermission: vi.fn(async () => permission.query!) }
      : {}),
    ...(permission.request !== undefined
      ? { requestPermission: vi.fn(async () => permission.request!) }
      : {}),
  };
  return {
    handle,
    written,
    isClosed: () => closed,
  };
}

describe('stagebus/utils file-picker', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('feature detection', () => {
    it('detects showOpenFilePicker and showSaveFilePicker on an explicit window override', () => {
      expect(supportsOpenFilePicker(null)).toBe(false);
      expect(supportsSaveFilePicker(null)).toBe(false);
      expect(supportsOpenFilePicker({})).toBe(false);
      expect(supportsSaveFilePicker({})).toBe(false);
      expect(supportsOpenTextFilePicker).toBe(supportsOpenFilePicker);
      expect(supportsSaveTextFilePicker).toBe(supportsSaveFilePicker);

      const mockWin = {
        showOpenFilePicker: vi.fn(),
        showSaveFilePicker: vi.fn(),
      };
      expect(supportsOpenFilePicker(mockWin)).toBe(true);
      expect(supportsSaveFilePicker(mockWin)).toBe(true);
      expect(supportsOpenTextFilePicker(mockWin)).toBe(true);
      expect(supportsSaveTextFilePicker(mockWin)).toBe(true);

      const binaryWin: BinaryFilePickerWindowLike = {
        showOpenFilePicker: vi.fn(),
        showSaveFilePicker: vi.fn(),
      };
      expect(supportsOpenFilePicker(binaryWin)).toBe(true);
      expect(supportsSaveFilePicker(binaryWin)).toBe(true);
    });
  });

  describe('openTextFileViaPicker', () => {
    it('returns null when picker API is unavailable', async () => {
      expect(await openTextFileViaPicker({ window: null })).toBeNull();
    });

    it('opens a selected text file and passes filter types', async () => {
      const { handle } = createMockHandle('venue.json', '{"ok":true}');
      const showOpenFilePicker = vi.fn(async () => [handle]);
      const types: FilePickerAcceptType[] = [
        { description: 'JSON', accept: { 'application/json': ['.json'] } },
      ];

      const result = await openTextFileViaPicker({
        types,
        excludeAcceptAllOption: true,
        window: { showOpenFilePicker },
      });

      expect(showOpenFilePicker).toHaveBeenCalledWith({
        multiple: false,
        types,
        excludeAcceptAllOption: true,
      });
      expect(result).toEqual({
        name: 'venue.json',
        content: '{"ok":true}',
        handle,
      });
    });

    it('returns null on AbortError and rethrows unexpected errors', async () => {
      const abortErr = Object.assign(new Error('Cancelled'), { name: 'AbortError' });
      expect(
        await openTextFileViaPicker({
          window: { showOpenFilePicker: vi.fn().mockRejectedValue(abortErr) },
        }),
      ).toBeNull();

      await expect(
        openTextFileViaPicker({
          window: { showOpenFilePicker: vi.fn().mockRejectedValue(new Error('Disk I/O failed')) },
        }),
      ).rejects.toThrow('Disk I/O failed');
    });
  });

  describe('saveTextFileToHandle', () => {
    it('writes directly when permission API is absent or granted', async () => {
      const mock = createMockHandle('patch.json');
      expect(await saveTextFileToHandle(mock.handle, '{"v":1}')).toBe(true);
      expect(mock.written).toEqual(['{"v":1}']);
      expect(mock.isClosed()).toBe(true);
    });

    it('requests permission when queryPermission is prompt and returns false when denied', async () => {
      const granted = createMockHandle('a.json', '', { query: 'prompt', request: 'granted' });
      expect(await saveTextFileToHandle(granted.handle, 'ok')).toBe(true);
      expect(granted.handle.requestPermission).toHaveBeenCalledWith({ mode: 'readwrite' });
      expect(granted.written).toEqual(['ok']);

      const denied = createMockHandle('b.json', '', { query: 'prompt', request: 'denied' });
      expect(await saveTextFileToHandle(denied.handle, 'nope')).toBe(false);
      expect(denied.written).toEqual([]);
    });
  });

  describe('saveTextFileAs', () => {
    it('writes via showSaveFilePicker and returns the handle when supported', async () => {
      const mock = createMockHandle('show.json');
      const showSaveFilePicker = vi.fn(async () => mock.handle);
      const types: FilePickerAcceptType[] = [
        { description: 'JSON', accept: { 'application/json': ['.json'] } },
      ];

      const handle = await saveTextFileAs('{"saved":true}', {
        suggestedName: 'show.json',
        types,
        window: { showSaveFilePicker },
      });

      expect(showSaveFilePicker).toHaveBeenCalledWith({
        suggestedName: 'show.json',
        types,
      });
      expect(handle).toBe(mock.handle);
      expect(mock.written).toEqual(['{"saved":true}']);
      expect(mock.isClosed()).toBe(true);
    });

    it('returns null without downloading on AbortError', async () => {
      const abortErr = Object.assign(new Error('User aborted'), { name: 'AbortError' });
      const createElement = vi.fn();
      vi.stubGlobal('document', { createElement });

      const result = await saveTextFileAs('data', {
        suggestedName: 'cancelled.txt',
        window: { showSaveFilePicker: vi.fn().mockRejectedValue(abortErr) },
      });

      expect(result).toBeNull();
      expect(createElement).not.toHaveBeenCalled();
    });

    it('falls back to downloadTextFile when showSaveFilePicker is unavailable', async () => {
      const click = vi.fn();
      const remove = vi.fn();
      const anchor = { href: '', download: '', style: { display: '' }, click, remove };
      const createdBlobs: Array<{ parts: readonly string[]; type?: string }> = [];

      class MockBlob {
        constructor(parts: readonly string[], options?: { readonly type?: string }) {
          createdBlobs.push({ parts, type: options?.type });
        }
      }

      vi.stubGlobal('document', {
        body: { appendChild: vi.fn() },
        createElement: vi.fn(() => anchor),
      });
      vi.stubGlobal('Blob', MockBlob);
      vi.stubGlobal('URL', {
        createObjectURL: vi.fn(() => 'blob:fallback'),
        revokeObjectURL: vi.fn(),
      });

      const handle = await saveTextFileAs('{"fallback":1}', {
        suggestedName: 'fallback.json',
        mimeType: 'application/json',
        window: null,
      });

      expect(handle).toBeNull();
      expect(createdBlobs).toEqual([{ parts: ['{"fallback":1}'], type: 'application/json' }]);
      expect(anchor.download).toBe('fallback.json');
      expect(click).toHaveBeenCalledTimes(1);
    });
  });

  describe('binary file picker helpers', () => {
    function createMockBinaryHandle(
      name: string,
      initialBytes = new Uint8Array(),
      permission: { query?: string; request?: string } = {},
    ) {
      const written: Uint8Array[] = [];
      let closed = false;
      const handle: BinaryFileHandleLike = {
        name,
        getFile: vi.fn(async () => ({
          name,
          arrayBuffer: async () => initialBytes.slice().buffer,
        })),
        createWritable: vi.fn(async () => ({
          write: async (data: Uint8Array) => {
            written.push(data);
          },
          close: async () => {
            closed = true;
          },
        })),
        ...(permission.query !== undefined
          ? { queryPermission: vi.fn(async () => permission.query!) }
          : {}),
        ...(permission.request !== undefined
          ? { requestPermission: vi.fn(async () => permission.request!) }
          : {}),
      };
      return { handle, written, isClosed: () => closed };
    }

    it('opens, saves to handle, and saves via picker or binary download fallback', async () => {
      const payload = new Uint8Array([0x53, 0x51, 0x4c, 0x69]);
      const mock = createMockBinaryHandle('ledger.db', payload);

      const opened = await openBinaryFileViaPicker({
        window: { showOpenFilePicker: vi.fn(async () => [mock.handle]) },
      });
      expect(opened?.name).toBe('ledger.db');
      expect(Array.from(opened?.bytes ?? [])).toEqual([0x53, 0x51, 0x4c, 0x69]);

      expect(await saveBinaryFileToHandle(mock.handle, payload)).toBe(true);
      expect(mock.written).toEqual([payload]);
      expect(mock.isClosed()).toBe(true);

      const denied = createMockBinaryHandle('denied.db', payload, {
        query: 'prompt',
        request: 'denied',
      });
      expect(await saveBinaryFileToHandle(denied.handle, payload)).toBe(false);

      const saveMock = createMockBinaryHandle('backup.db');
      const savedHandle = await saveBinaryFileAs(payload, {
        suggestedName: 'backup.db',
        window: { showSaveFilePicker: vi.fn(async () => saveMock.handle) },
      });
      expect(savedHandle).toBe(saveMock.handle);
      expect(saveMock.written).toEqual([payload]);

      // Fallback to downloadBinaryFile when picker is unavailable
      const click = vi.fn();
      const remove = vi.fn();
      const anchor = { href: '', download: '', style: { display: '' }, click, remove };
      const createdBlobs: Array<{ parts: readonly (string | Uint8Array)[]; type?: string }> = [];
      class MockBlob {
        constructor(parts: readonly (string | Uint8Array)[], options?: { readonly type?: string }) {
          createdBlobs.push({ parts, type: options?.type });
        }
      }
      vi.stubGlobal('document', {
        body: { appendChild: vi.fn() },
        createElement: vi.fn(() => anchor),
      });
      vi.stubGlobal('Blob', MockBlob);
      vi.stubGlobal('URL', {
        createObjectURL: vi.fn(() => 'blob:bin'),
        revokeObjectURL: vi.fn(),
      });

      expect(
        await saveBinaryFileAs(payload, {
          suggestedName: 'fallback.db',
          mimeType: 'application/x-sqlite3',
          window: null,
        }),
      ).toBeNull();
      expect(createdBlobs).toEqual([{ parts: [payload], type: 'application/x-sqlite3' }]);
      expect(anchor.download).toBe('fallback.db');
      expect(click).toHaveBeenCalledTimes(1);
    });

    it('exposes optional lastModified and size metadata on text and binary file payloads', async () => {
      const textPayload: TextFilePayloadLike = {
        name: 'notes.txt',
        lastModified: 1_700_000_000_000,
        size: 12,
        text: async () => 'hello world!',
      };
      const binaryPayload: BinaryFilePayloadLike = {
        name: 'ledger.db',
        lastModified: 1_700_000_001_000,
        size: 4096,
        arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer,
      };

      expect(`${textPayload.lastModified}:${textPayload.size}`).toBe('1700000000000:12');
      expect(`${binaryPayload.lastModified}:${binaryPayload.size}`).toBe('1700000001000:4096');
    });
  });
});
