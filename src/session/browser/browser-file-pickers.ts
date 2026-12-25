// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Type-safe browser `FilePickerDriverLike` factories for UTF-8 text (`string`) and
 * binary (`Uint8Array`) documents, with synchronous cross-origin iframe bypass,
 * `SecurityError` fallback, and `fileMeta` extraction.
 */

import { downloadBinaryFile, downloadTextFile } from '../../utils/download.js';
import {
  openBinaryFileViaPicker,
  openTextFileViaPicker,
  supportsOpenFilePicker,
} from '../../utils/file-picker/open.js';
import {
  saveBinaryFileAs,
  saveBinaryFileToHandle,
  saveTextFileAs,
  saveTextFileToHandle,
  supportsSaveFilePicker,
} from '../../utils/file-picker/save.js';
import type {
  BinaryFilePickerWindowLike,
  FilePickerAcceptType,
  FilePickerWindowLike,
} from '../../utils/file-picker/types.js';
import type { SessionFileMeta } from '../revision-strategy.js';
import type {
  AppBinaryFileHandle,
  AppFileHandle,
  AppTextFileHandle,
  FilePickerDriverLike,
  OpenedSessionFile,
  SaveAsResult,
  SessionPayload,
} from '../session-types.js';

/** Shared configuration options for browser text and binary file picker drivers. */
export interface FilePickerDriverCommonOptions {
  readonly mimeType?: string;
  readonly openTypes?: readonly FilePickerAcceptType[];
  readonly saveTypes?: readonly FilePickerAcceptType[];
  readonly excludeAcceptAllOption?: boolean;
  readonly inputAccept?: string;
  readonly fallbackOpenName?: string;
  readonly preferFallback?: () => boolean;
  readonly document?: Document;
}

/** Configuration options for {@link createTextFilePickerDriver}. */
export interface TextFilePickerDriverOptions extends FilePickerDriverCommonOptions {
  readonly pickerWindow?: FilePickerWindowLike | null;
}

/** Configuration options for {@link createBinaryFilePickerDriver}. */
export interface BinaryFilePickerDriverOptions extends FilePickerDriverCommonOptions {
  readonly pickerWindow?: BinaryFilePickerWindowLike | null;
}

/** Options configuring hidden `<input type="file">` fallback opens. */
export interface InputFileFallbackOptions {
  readonly document?: Document;
  readonly inputAccept?: string;
  readonly fallbackOpenName?: string;
}

function isCrossOriginSubframe(pickerWindow?: unknown): boolean {
  const globalWin = typeof window !== 'undefined' ? window : undefined;
  if (pickerWindow !== undefined && pickerWindow !== globalWin) return false;
  if (!globalWin) return false;
  try {
    if (globalWin.self === globalWin.top) return false;
    return globalWin.top?.location.origin !== globalWin.location.origin;
  } catch {
    return true;
  }
}

function shouldUseFallback(
  preferFallback: (() => boolean) | undefined,
  pickerWindow: unknown,
): boolean {
  return preferFallback?.() === true || isCrossOriginSubframe(pickerWindow);
}

function isSecurityError(err: unknown): boolean {
  return Boolean(
    err && typeof err === 'object' && (err as { readonly name?: unknown }).name === 'SecurityError',
  );
}

function buildFileMeta(
  file: { readonly name?: string; readonly lastModified?: number; readonly size?: number },
  fallbackName?: string,
): SessionFileMeta {
  return {
    name: file.name ?? fallbackName,
    ...(file.lastModified !== undefined ? { lastModified: file.lastModified } : {}),
    ...(file.size !== undefined ? { size: file.size } : {}),
  };
}

async function statHandleFileMetaIfReadable<TPayload extends SessionPayload>(
  handle: AppFileHandle<TPayload>,
): Promise<SessionFileMeta | undefined> {
  try {
    if (typeof handle.queryPermission === 'function') {
      const perm = await handle.queryPermission({ mode: 'read' });
      if (perm !== 'granted') return undefined;
    }
    const file = await handle.getFile();
    return buildFileMeta(file, handle.name);
  } catch {
    return undefined;
  }
}

function openFileViaInputFallback<TPayload extends SessionPayload>(
  options: InputFileFallbackOptions,
  defaultName: string,
  readFile: (file: File) => Promise<TPayload>,
): Promise<OpenedSessionFile<TPayload> | null> {
  const doc = options.document ?? (typeof document !== 'undefined' ? document : undefined);
  if (!doc?.body || typeof doc.createElement !== 'function') {
    return Promise.resolve(null);
  }

  return new Promise<OpenedSessionFile<TPayload> | null>((resolve) => {
    const input = doc.createElement('input');
    input.type = 'file';
    if (options.inputAccept) {
      input.accept = options.inputAccept;
    }
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    input.style.opacity = '0';

    let settled = false;
    const finish = (result: OpenedSessionFile<TPayload> | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(result);
    };

    input.addEventListener(
      'change',
      () => {
        const file = input.files?.[0];
        if (!file) {
          finish(null);
          return;
        }
        const fallbackName = options.fallbackOpenName ?? defaultName;
        void readFile(file)
          .then((content) => {
            finish({
              name: file.name || fallbackName,
              content,
              handle: null,
              fileMeta: buildFileMeta(file, fallbackName),
            });
          })
          .catch(() => finish(null));
      },
      { once: true },
    );

    input.addEventListener('cancel', () => finish(null), { once: true });
    doc.body.appendChild(input);
    input.click();
  });
}

/**
 * Opens a UTF-8 text file via a hidden `<input type="file">` element for browsers
 * without `window.showOpenFilePicker` or inside cross-origin iframes.
 */
export function openTextFileViaInputFallback(
  options: InputFileFallbackOptions = {},
): Promise<OpenedSessionFile<string> | null> {
  return openFileViaInputFallback(
    {
      ...options,
      inputAccept: options.inputAccept ?? '.json,application/json',
    },
    'opened-file.json',
    (file) => file.text(),
  );
}

/**
 * Opens a binary (`Uint8Array`) file via a hidden `<input type="file">` element for browsers
 * without `window.showOpenFilePicker` or inside cross-origin iframes.
 */
export function openBinaryFileViaInputFallback(
  options: InputFileFallbackOptions = {},
): Promise<OpenedSessionFile<Uint8Array> | null> {
  return openFileViaInputFallback(
    options,
    'opened-file.bin',
    async (file) => new Uint8Array(await file.arrayBuffer()),
  );
}

/**
 * Creates a type-safe browser file picker driver for UTF-8 text (`string`) documents
 * using the File System Access API with cross-origin iframe bypass and `<input>` / download fallback.
 */
export function createTextFilePickerDriver(
  options: TextFilePickerDriverOptions = {},
): FilePickerDriverLike<string> {
  const mimeType = options.mimeType ?? 'application/json';
  const inputAccept = options.inputAccept ?? '.json,application/json';
  const fallbackOpenName = options.fallbackOpenName ?? 'opened-file.json';
  const excludeAcceptAllOption = options.excludeAcceptAllOption ?? false;
  const pickerWindow = options.pickerWindow;

  return {
    async openFile(): Promise<OpenedSessionFile<string> | null> {
      if (
        !shouldUseFallback(options.preferFallback, pickerWindow) &&
        supportsOpenFilePicker(pickerWindow)
      ) {
        try {
          const opened = await openTextFileViaPicker({
            ...(options.openTypes ? { types: options.openTypes } : {}),
            excludeAcceptAllOption,
            ...(pickerWindow !== undefined ? { window: pickerWindow } : {}),
          });
          if (!opened) return null;
          const handle = opened.handle as AppTextFileHandle;
          const fileMeta = await statHandleFileMetaIfReadable(handle);
          return {
            name: opened.name || fallbackOpenName,
            content: opened.content,
            handle,
            ...(fileMeta ? { fileMeta } : {}),
          };
        } catch (err) {
          if (!isSecurityError(err)) throw err;
        }
      }

      return openTextFileViaInputFallback({
        document: options.document,
        inputAccept,
        fallbackOpenName,
      });
    },

    async saveFileToHandle(handle: AppTextFileHandle, content: string): Promise<boolean> {
      return saveTextFileToHandle(handle, content);
    },

    async saveFileAs(content: string, suggestedName: string): Promise<SaveAsResult<string>> {
      if (
        shouldUseFallback(options.preferFallback, pickerWindow) ||
        !supportsSaveFilePicker(pickerWindow)
      ) {
        downloadTextFile(content, suggestedName, mimeType);
        return { saved: true, handle: null, fileName: suggestedName };
      }

      try {
        const handle = await saveTextFileAs(content, {
          suggestedName,
          mimeType,
          ...(options.saveTypes ? { types: options.saveTypes } : {}),
          excludeAcceptAllOption,
          ...(pickerWindow !== undefined ? { window: pickerWindow } : {}),
        });
        if (!handle) {
          return { saved: false, handle: null, fileName: null };
        }
        const typedHandle = handle as AppTextFileHandle;
        const fileMeta = await statHandleFileMetaIfReadable(typedHandle);
        return {
          saved: true,
          handle: typedHandle,
          fileName: typedHandle.name || suggestedName,
          ...(fileMeta ? { fileMeta } : {}),
        };
      } catch (err) {
        if (!isSecurityError(err)) throw err;
        downloadTextFile(content, suggestedName, mimeType);
        return { saved: true, handle: null, fileName: suggestedName };
      }
    },

    async readFileFromHandle(
      handle: AppTextFileHandle,
    ): Promise<{ readonly content: string; readonly fileMeta?: SessionFileMeta }> {
      const file = await handle.getFile();
      const content = await file.text();
      return {
        content,
        fileMeta: buildFileMeta(file, handle.name),
      };
    },
  };
}

/**
 * Creates a type-safe browser file picker driver for binary (`Uint8Array`) documents
 * using the File System Access API with cross-origin iframe bypass and `<input>` / download fallback.
 */
export function createBinaryFilePickerDriver(
  options: BinaryFilePickerDriverOptions = {},
): FilePickerDriverLike<Uint8Array> {
  const mimeType = options.mimeType ?? 'application/octet-stream';
  const inputAccept = options.inputAccept ?? '';
  const fallbackOpenName = options.fallbackOpenName ?? 'opened-file.bin';
  const excludeAcceptAllOption = options.excludeAcceptAllOption ?? false;
  const pickerWindow = options.pickerWindow;

  return {
    async openFile(): Promise<OpenedSessionFile<Uint8Array> | null> {
      if (
        !shouldUseFallback(options.preferFallback, pickerWindow) &&
        supportsOpenFilePicker(pickerWindow)
      ) {
        try {
          const opened = await openBinaryFileViaPicker({
            ...(options.openTypes ? { types: options.openTypes } : {}),
            excludeAcceptAllOption,
            ...(pickerWindow !== undefined ? { window: pickerWindow } : {}),
          });
          if (!opened) return null;
          const handle = opened.handle as AppBinaryFileHandle;
          const fileMeta = await statHandleFileMetaIfReadable(handle);
          return {
            name: opened.name || fallbackOpenName,
            content: opened.bytes,
            handle,
            ...(fileMeta ? { fileMeta } : {}),
          };
        } catch (err) {
          if (!isSecurityError(err)) throw err;
        }
      }

      return openBinaryFileViaInputFallback({
        document: options.document,
        inputAccept,
        fallbackOpenName,
      });
    },

    async saveFileToHandle(handle: AppBinaryFileHandle, content: Uint8Array): Promise<boolean> {
      return saveBinaryFileToHandle(handle, content);
    },

    async saveFileAs(
      content: Uint8Array,
      suggestedName: string,
    ): Promise<SaveAsResult<Uint8Array>> {
      if (
        shouldUseFallback(options.preferFallback, pickerWindow) ||
        !supportsSaveFilePicker(pickerWindow)
      ) {
        downloadBinaryFile(content, suggestedName, mimeType);
        return { saved: true, handle: null, fileName: suggestedName };
      }

      try {
        const handle = await saveBinaryFileAs(content, {
          suggestedName,
          mimeType,
          ...(options.saveTypes ? { types: options.saveTypes } : {}),
          excludeAcceptAllOption,
          ...(pickerWindow !== undefined ? { window: pickerWindow } : {}),
        });
        if (!handle) {
          return { saved: false, handle: null, fileName: null };
        }
        const typedHandle = handle as AppBinaryFileHandle;
        const fileMeta = await statHandleFileMetaIfReadable(typedHandle);
        return {
          saved: true,
          handle: typedHandle,
          fileName: typedHandle.name || suggestedName,
          ...(fileMeta ? { fileMeta } : {}),
        };
      } catch (err) {
        if (!isSecurityError(err)) throw err;
        downloadBinaryFile(content, suggestedName, mimeType);
        return { saved: true, handle: null, fileName: suggestedName };
      }
    },

    async readFileFromHandle(
      handle: AppBinaryFileHandle,
    ): Promise<{ readonly content: Uint8Array; readonly fileMeta?: SessionFileMeta }> {
      const file = await handle.getFile();
      const content = new Uint8Array(await file.arrayBuffer());
      return {
        content,
        fileMeta: buildFileMeta(file, handle.name),
      };
    },
  };
}
