// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-dependency cross-app utility helpers (`stagebus/utils`).
 */

export { createId } from './id.js';
export { slugify } from './slug.js';
export { normalizeInstant } from './time.js';
export { downloadBinaryFile, downloadTextFile } from './download.js';
export {
  openBinaryFileViaPicker,
  openTextFileViaPicker,
  saveBinaryFileAs,
  saveBinaryFileToHandle,
  saveTextFileAs,
  saveTextFileToHandle,
  supportsOpenTextFilePicker,
  supportsSaveTextFilePicker,
  type BinaryFileHandleLike,
  type BinaryFilePayloadLike,
  type BinaryFilePickerWindowLike,
  type BinaryFileWritableLike,
  type FilePickerAcceptType,
  type FilePickerWindowLike,
  type OpenBinaryFileOptions,
  type OpenTextFileOptions,
  type OpenedBinaryFile,
  type OpenedTextFile,
  type SaveBinaryFileOptions,
  type SaveTextFileOptions,
  type TextFileHandleLike,
  type TextFilePayloadLike,
  type TextFileWritableLike,
} from './file-picker.js';
export {
  KILOGRAMS_PER_POUND,
  METERS_PER_FOOT,
  feetToMeters,
  kilogramsToPounds,
  metersToFeet,
  poundsToKilograms,
} from './units.js';
