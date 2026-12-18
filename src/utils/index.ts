// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-dependency cross-app utility helpers (`stagebus/utils`).
 */

export { createId } from './id.js';
export { slugify, slugifyFilename } from './slug.js';
export { normalizeInstant } from './time.js';
export { downloadBinaryFile, downloadTextFile } from './download.js';
export {
  openBinaryFileViaPicker,
  openTextFileViaPicker,
  supportsOpenFilePicker,
  supportsOpenTextFilePicker,
} from './file-picker/open.js';
export {
  saveBinaryFileAs,
  saveBinaryFileToHandle,
  saveTextFileAs,
  saveTextFileToHandle,
  supportsSaveFilePicker,
  supportsSaveTextFilePicker,
} from './file-picker/save.js';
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
} from './file-picker/types.js';
export {
  KILOGRAMS_PER_POUND,
  METERS_PER_FOOT,
  feetToMeters,
  kilogramsToPounds,
  metersToFeet,
  poundsToKilograms,
} from './units.js';
