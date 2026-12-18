// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * File System Access API text and binary file open/save helpers (`stagebus/utils/file-picker`).
 */

export {
  openBinaryFileViaPicker,
  openTextFileViaPicker,
  supportsOpenFilePicker,
  supportsOpenTextFilePicker,
} from './open.js';
export {
  saveBinaryFileAs,
  saveBinaryFileToHandle,
  saveTextFileAs,
  saveTextFileToHandle,
  supportsSaveFilePicker,
  supportsSaveTextFilePicker,
} from './save.js';
export type {
  BinaryFileHandleLike,
  BinaryFilePayloadLike,
  BinaryFilePickerWindowLike,
  BinaryFileWritableLike,
  FilePickerAcceptType,
  FilePickerWindowLike,
  OpenBinaryFileOptions,
  OpenTextFileOptions,
  OpenedBinaryFile,
  OpenedTextFile,
  SaveBinaryFileOptions,
  SaveTextFileOptions,
  TextFileHandleLike,
  TextFilePayloadLike,
  TextFileWritableLike,
} from './types.js';
