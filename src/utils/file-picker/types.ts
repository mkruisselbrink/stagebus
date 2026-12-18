// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-DOM-typed structural contracts for File System Access API text and binary file pickers.
 */

/** Minimal writable file stream contract returned by {@link TextFileHandleLike.createWritable}. */
export interface TextFileWritableLike {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}

/** Minimal readable file payload returned by {@link TextFileHandleLike.getFile}. */
export interface TextFilePayloadLike {
  readonly name?: string;
  readonly lastModified?: number;
  readonly size?: number;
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

/** Options configuring text file open picker dialogs. */
export interface OpenTextFileOptions {
  readonly types?: readonly FilePickerAcceptType[];
  readonly excludeAcceptAllOption?: boolean;
  /** Optional global/window override (primarily for unit tests). */
  readonly window?: FilePickerWindowLike | null;
}

/** Options configuring text file save picker dialogs and fallback downloads. */
export interface SaveTextFileOptions {
  readonly suggestedName: string;
  readonly mimeType?: string;
  readonly types?: readonly FilePickerAcceptType[];
  readonly excludeAcceptAllOption?: boolean;
  /** Optional global/window override (primarily for unit tests). */
  readonly window?: FilePickerWindowLike | null;
}

/** Text file contents and handle returned when opening a file via the picker API. */
export interface OpenedTextFile {
  readonly name: string;
  readonly content: string;
  readonly handle: TextFileHandleLike;
}

/** Minimal writable file stream contract returned by {@link BinaryFileHandleLike.createWritable}. */
export interface BinaryFileWritableLike {
  write(data: Uint8Array): Promise<void>;
  close(): Promise<void>;
}

/** Minimal readable binary file payload returned by {@link BinaryFileHandleLike.getFile}. */
export interface BinaryFilePayloadLike {
  readonly name?: string;
  readonly lastModified?: number;
  readonly size?: number;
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

/** Options configuring binary file open picker dialogs. */
export interface OpenBinaryFileOptions {
  readonly types?: readonly FilePickerAcceptType[];
  readonly excludeAcceptAllOption?: boolean;
  /** Optional global/window override (primarily for unit tests). */
  readonly window?: BinaryFilePickerWindowLike | null;
}

/** Options configuring binary file save picker dialogs and fallback downloads. */
export interface SaveBinaryFileOptions {
  readonly suggestedName: string;
  readonly mimeType?: string;
  readonly types?: readonly FilePickerAcceptType[];
  readonly excludeAcceptAllOption?: boolean;
  /** Optional global/window override (primarily for unit tests). */
  readonly window?: BinaryFilePickerWindowLike | null;
}

/** Binary file contents and handle returned when opening a binary file via the picker API. */
export interface OpenedBinaryFile {
  readonly name: string;
  readonly bytes: Uint8Array;
  readonly handle: BinaryFileHandleLike;
}
