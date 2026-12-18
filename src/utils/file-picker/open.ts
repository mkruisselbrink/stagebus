// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * File System Access API text and binary file open helpers and feature detection.
 */

import type {
  BinaryFilePickerWindowLike,
  FilePickerAcceptType,
  FilePickerWindowLike,
  OpenBinaryFileOptions,
  OpenTextFileOptions,
  OpenedBinaryFile,
  OpenedTextFile,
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

/** Returns `true` when `showOpenFilePicker` is available on `win` (or `globalThis`). */
export function supportsOpenFilePicker(
  win?:
    | FilePickerWindowLike
    | BinaryFilePickerWindowLike
    | { readonly showOpenFilePicker?: unknown }
    | null,
): boolean {
  const target = resolvePickerTarget(win);
  return Boolean(target && typeof target.showOpenFilePicker === 'function');
}

/** Alias for {@link supportsOpenFilePicker} retained for backwards compatibility. */
export const supportsOpenTextFilePicker = supportsOpenFilePicker;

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
 * Prompts the user to open a single binary file via `showOpenFilePicker`.
 * Returns `null` when the API is unavailable or the user cancels (`AbortError`).
 */
export async function openBinaryFileViaPicker(
  options: OpenBinaryFileOptions = {},
): Promise<OpenedBinaryFile | null> {
  const target = resolvePickerTarget<BinaryFilePickerWindowLike>(options.window);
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
