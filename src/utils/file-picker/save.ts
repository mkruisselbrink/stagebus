// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * File System Access API text and binary file save helpers with browser download fallbacks.
 */

import { downloadBinaryFile, downloadTextFile } from '../download.js';
import type {
  BinaryFileHandleLike,
  BinaryFilePickerWindowLike,
  FilePickerAcceptType,
  FilePickerWindowLike,
  SaveBinaryFileOptions,
  SaveTextFileOptions,
  TextFileHandleLike,
} from './types.js';

function resolvePickerTarget<T>(win?: T | null): T | null {
  if (win !== undefined) {
    return win;
  }
  return globalThis as unknown as T;
}

function isAbortError(err: unknown): boolean {
  return Boolean(
    err && typeof err === 'object' && (err as { readonly name?: unknown }).name === 'AbortError',
  );
}

/** Returns `true` when `showSaveFilePicker` is available on `win` (or `globalThis`). */
export function supportsSaveFilePicker(
  win?:
    | FilePickerWindowLike
    | BinaryFilePickerWindowLike
    | { readonly showSaveFilePicker?: unknown }
    | null,
): boolean {
  const target = resolvePickerTarget(win);
  return Boolean(target && typeof target.showSaveFilePicker === 'function');
}

/** Alias for {@link supportsSaveFilePicker} retained for backwards compatibility. */
export const supportsSaveTextFilePicker = supportsSaveFilePicker;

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
  const target = resolvePickerTarget<BinaryFilePickerWindowLike>(options.window);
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
