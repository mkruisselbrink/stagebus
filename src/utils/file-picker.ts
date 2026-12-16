// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-DOM-typed File System Access API text and binary file open/save helpers with
 * automatic {@link downloadTextFile} / {@link downloadBinaryFile} fallbacks when the
 * picker API is unavailable.
 */

import { downloadBinaryFile, downloadTextFile } from './download.js';

/** Minimal writable file stream contract returned by {@link TextFileHandleLike.createWritable}. */
export interface TextFileWritableLike {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}

/** Minimal readable file payload returned by {@link TextFileHandleLike.getFile}. */
export interface TextFilePayloadLike {
  readonly name?: string;
  text(): Promise<string>;
}

/** Minimal `FileSystemFileHandle` structural contract for reading and writing UTF-8 text files. */
export interface TextFileHandleLike {
  readonly name: string;
  getFile(): Promise<TextFilePayloadLike>;
  createWritable(): Promise<TextFileWritableLike>;
  queryPermission?: (descriptor: { readonly mode: 'read' | 'readwrite' }) => Promise<string>;
  requestPermission?: (descriptor: { readonly mode: 'read' | 'readwrite' }) => Promise<string>;
}

/** File type filter entry accepted by `showOpenFilePicker` and `showSaveFilePicker`. */
export interface FilePickerAcceptType {
  readonly description?: string;
  readonly accept: Readonly<Record<string, readonly string[]>>;
}

/** Minimal browser global surface exposing the File System Access API open/save pickers. */
export interface FilePickerWindowLike {
  showOpenFilePicker?: (options?: {
    readonly multiple?: boolean;
    readonly excludeAcceptAllOption?: boolean;
    readonly types?: readonly FilePickerAcceptType[];
  }) => Promise<readonly TextFileHandleLike[]>;
  showSaveFilePicker?: (options?: {
    readonly suggestedName?: string;
    readonly excludeAcceptAllOption?: boolean;
    readonly types?: readonly FilePickerAcceptType[];
  }) => Promise<TextFileHandleLike>;
}

/** Options configuring {@link openTextFileViaPicker}. */
export interface OpenTextFileOptions {
  readonly types?: readonly FilePickerAcceptType[];
  readonly excludeAcceptAllOption?: boolean;
  /** Optional global/window override (primarily for unit tests). */
  readonly window?: FilePickerWindowLike | null;
}

/** Options configuring {@link saveTextFileAs}. */
export interface SaveTextFileOptions {
  readonly suggestedName: string;
  readonly mimeType?: string;
  readonly types?: readonly FilePickerAcceptType[];
  readonly excludeAcceptAllOption?: boolean;
  /** Optional global/window override (primarily for unit tests). */
  readonly window?: FilePickerWindowLike | null;
}

/** Text file contents and handle returned by {@link openTextFileViaPicker}. */
export interface OpenedTextFile {
  readonly name: string;
  readonly content: string;
  readonly handle: TextFileHandleLike;
}

function resolvePickerTarget(win?: FilePickerWindowLike | null): FilePickerWindowLike | null {
  if (win !== undefined) {
    return win;
  }
  return globalThis as unknown as FilePickerWindowLike;
}

function isAbortError(err: unknown): boolean {
  return Boolean(
    err && typeof err === 'object' && (err as { readonly name?: unknown }).name === 'AbortError',
  );
}

/** Returns `true` when `showOpenFilePicker` is available on `win` (or `globalThis`). */
export function supportsOpenTextFilePicker(win?: FilePickerWindowLike | null): boolean {
  const target = resolvePickerTarget(win);
  return Boolean(target && typeof target.showOpenFilePicker === 'function');
}

/** Returns `true` when `showSaveFilePicker` is available on `win` (or `globalThis`). */
export function supportsSaveTextFilePicker(win?: FilePickerWindowLike | null): boolean {
  const target = resolvePickerTarget(win);
  return Boolean(target && typeof target.showSaveFilePicker === 'function');
}

/**
 * Prompts the user to open a single UTF-8 text file via `showOpenFilePicker`.
 * Returns `null` when the API is unavailable or the user cancels (`AbortError`).
 */
export async function openTextFileViaPicker(
  options: OpenTextFileOptions = {},
): Promise<OpenedTextFile | null> {
  const target = resolvePickerTarget(options.window);
  if (!target || typeof target.showOpenFilePicker !== 'function') {
    return null;
  }

  try {
    const pickerOptions: {
      multiple: boolean;
      types?: readonly FilePickerAcceptType[];
      excludeAcceptAllOption?: boolean;
    } = { multiple: false };
    if (options.types !== undefined) {
      pickerOptions.types = options.types;
    }
    if (options.excludeAcceptAllOption !== undefined) {
      pickerOptions.excludeAcceptAllOption = options.excludeAcceptAllOption;
    }

    const handles = await target.showOpenFilePicker(pickerOptions);
    const handle = handles[0];
    if (!handle) {
      return null;
    }

    const file = await handle.getFile();
    const content = await file.text();
    return {
      name: handle.name || file.name || '',
      content,
      handle,
    };
  } catch (err) {
    if (isAbortError(err)) {
      return null;
    }
    throw err;
  }
}

/**
 * Writes UTF-8 text directly to an existing {@link TextFileHandleLike}.
 * Checks and requests `readwrite` permission when supported by the handle.
 * Returns `false` if write permission is denied, or `true` when the write completes.
 */
export async function saveTextFileToHandle(
  handle: TextFileHandleLike,
  content: string,
): Promise<boolean> {
  if (typeof handle.queryPermission === 'function') {
    let permission = await handle.queryPermission({ mode: 'readwrite' });
    if (permission !== 'granted' && typeof handle.requestPermission === 'function') {
      permission = await handle.requestPermission({ mode: 'readwrite' });
    }
    if (permission !== 'granted') {
      return false;
    }
  }

  const writable = await handle.createWritable();
  await writable.write(content);
  await writable.close();
  return true;
}

/**
 * Saves UTF-8 text via `showSaveFilePicker` when supported, returning the chosen
 * {@link TextFileHandleLike}, or falls back to {@link downloadTextFile} and returns `null`.
 * Returns `null` without triggering a download if the user cancels the picker (`AbortError`).
 */
export async function saveTextFileAs(
  content: string,
  options: SaveTextFileOptions,
): Promise<TextFileHandleLike | null> {
  const target = resolvePickerTarget(options.window);
  if (target && typeof target.showSaveFilePicker === 'function') {
    try {
      const pickerOptions: {
        suggestedName: string;
        types?: readonly FilePickerAcceptType[];
        excludeAcceptAllOption?: boolean;
      } = { suggestedName: options.suggestedName };
      if (options.types !== undefined) {
        pickerOptions.types = options.types;
      }
      if (options.excludeAcceptAllOption !== undefined) {
        pickerOptions.excludeAcceptAllOption = options.excludeAcceptAllOption;
      }

      const handle = await target.showSaveFilePicker(pickerOptions);
      const writable = await handle.createWritable();
      await writable.write(content);
      await writable.close();
      return handle;
    } catch (err) {
      if (isAbortError(err)) {
        return null;
      }
      throw err;
    }
  }

  downloadTextFile(content, options.suggestedName, options.mimeType);
  return null;
}

/** Minimal writable file stream contract returned by {@link BinaryFileHandleLike.createWritable}. */
export interface BinaryFileWritableLike {
  write(data: Uint8Array): Promise<void>;
  close(): Promise<void>;
}

/** Minimal readable binary file payload returned by {@link BinaryFileHandleLike.getFile}. */
export interface BinaryFilePayloadLike {
  readonly name?: string;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** Minimal `FileSystemFileHandle` structural contract for reading and writing binary files. */
export interface BinaryFileHandleLike {
  readonly name: string;
  getFile(): Promise<BinaryFilePayloadLike>;
  createWritable(): Promise<BinaryFileWritableLike>;
  queryPermission?: (descriptor: { readonly mode: 'read' | 'readwrite' }) => Promise<string>;
  requestPermission?: (descriptor: { readonly mode: 'read' | 'readwrite' }) => Promise<string>;
}

/** Minimal browser global surface exposing binary open/save file pickers. */
export interface BinaryFilePickerWindowLike {
  showOpenFilePicker?: (options?: {
    readonly multiple?: boolean;
    readonly excludeAcceptAllOption?: boolean;
    readonly types?: readonly FilePickerAcceptType[];
  }) => Promise<readonly BinaryFileHandleLike[]>;
  showSaveFilePicker?: (options?: {
    readonly suggestedName?: string;
    readonly excludeAcceptAllOption?: boolean;
    readonly types?: readonly FilePickerAcceptType[];
  }) => Promise<BinaryFileHandleLike>;
}

/** Options configuring {@link openBinaryFileViaPicker}. */
export interface OpenBinaryFileOptions {
  readonly types?: readonly FilePickerAcceptType[];
  readonly excludeAcceptAllOption?: boolean;
  /** Optional global/window override (primarily for unit tests). */
  readonly window?: BinaryFilePickerWindowLike | null;
}

/** Options configuring {@link saveBinaryFileAs}. */
export interface SaveBinaryFileOptions {
  readonly suggestedName: string;
  readonly mimeType?: string;
  readonly types?: readonly FilePickerAcceptType[];
  readonly excludeAcceptAllOption?: boolean;
  /** Optional global/window override (primarily for unit tests). */
  readonly window?: BinaryFilePickerWindowLike | null;
}

/** Binary file contents and handle returned by {@link openBinaryFileViaPicker}. */
export interface OpenedBinaryFile {
  readonly name: string;
  readonly bytes: Uint8Array;
  readonly handle: BinaryFileHandleLike;
}

function resolveBinaryPickerTarget(
  win?: BinaryFilePickerWindowLike | null,
): BinaryFilePickerWindowLike | null {
  if (win !== undefined) {
    return win;
  }
  return globalThis as unknown as BinaryFilePickerWindowLike;
}

/**
 * Prompts the user to open a single binary file via `showOpenFilePicker`.
 * Returns `null` when the API is unavailable or the user cancels (`AbortError`).
 */
export async function openBinaryFileViaPicker(
  options: OpenBinaryFileOptions = {},
): Promise<OpenedBinaryFile | null> {
  const target = resolveBinaryPickerTarget(options.window);
  if (!target || typeof target.showOpenFilePicker !== 'function') {
    return null;
  }

  try {
    const pickerOptions: {
      multiple: boolean;
      types?: readonly FilePickerAcceptType[];
      excludeAcceptAllOption?: boolean;
    } = { multiple: false };
    if (options.types !== undefined) {
      pickerOptions.types = options.types;
    }
    if (options.excludeAcceptAllOption !== undefined) {
      pickerOptions.excludeAcceptAllOption = options.excludeAcceptAllOption;
    }

    const handles = await target.showOpenFilePicker(pickerOptions);
    const handle = handles[0];
    if (!handle) {
      return null;
    }

    const file = await handle.getFile();
    const bytes = new Uint8Array(await file.arrayBuffer());
    return {
      name: handle.name || file.name || '',
      bytes,
      handle,
    };
  } catch (err) {
    if (isAbortError(err)) {
      return null;
    }
    throw err;
  }
}

/**
 * Writes binary (`Uint8Array`) data directly to an existing {@link BinaryFileHandleLike}.
 * Checks and requests `readwrite` permission when supported by the handle.
 * Returns `false` if write permission is denied, or `true` when the write completes.
 */
export async function saveBinaryFileToHandle(
  handle: BinaryFileHandleLike,
  bytes: Uint8Array,
): Promise<boolean> {
  if (typeof handle.queryPermission === 'function') {
    let permission = await handle.queryPermission({ mode: 'readwrite' });
    if (permission !== 'granted' && typeof handle.requestPermission === 'function') {
      permission = await handle.requestPermission({ mode: 'readwrite' });
    }
    if (permission !== 'granted') {
      return false;
    }
  }

  const writable = await handle.createWritable();
  await writable.write(bytes);
  await writable.close();
  return true;
}

/**
 * Saves binary (`Uint8Array`) data via `showSaveFilePicker` when supported, returning the chosen
 * {@link BinaryFileHandleLike}, or falls back to {@link downloadBinaryFile} and returns `null`.
 * Returns `null` without triggering a download if the user cancels the picker (`AbortError`).
 */
export async function saveBinaryFileAs(
  bytes: Uint8Array,
  options: SaveBinaryFileOptions,
): Promise<BinaryFileHandleLike | null> {
  const target = resolveBinaryPickerTarget(options.window);
  if (target && typeof target.showSaveFilePicker === 'function') {
    try {
      const pickerOptions: {
        suggestedName: string;
        types?: readonly FilePickerAcceptType[];
        excludeAcceptAllOption?: boolean;
      } = { suggestedName: options.suggestedName };
      if (options.types !== undefined) {
        pickerOptions.types = options.types;
      }
      if (options.excludeAcceptAllOption !== undefined) {
        pickerOptions.excludeAcceptAllOption = options.excludeAcceptAllOption;
      }

      const handle = await target.showSaveFilePicker(pickerOptions);
      const writable = await handle.createWritable();
      await writable.write(bytes);
      await writable.close();
      return handle;
    } catch (err) {
      if (isAbortError(err)) {
        return null;
      }
      throw err;
    }
  }

  downloadBinaryFile(bytes, options.suggestedName, options.mimeType);
  return null;
}
