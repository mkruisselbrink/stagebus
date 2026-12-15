// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-dependency cross-app utility helpers (`stagebus/utils`).
 */

export { createId } from './id.js';
export { slugify } from './slug.js';
export { normalizeInstant } from './time.js';
export { downloadTextFile } from './download.js';
export {
  openTextFileViaPicker,
  saveTextFileAs,
  saveTextFileToHandle,
  supportsOpenTextFilePicker,
  supportsSaveTextFilePicker,
  type FilePickerAcceptType,
  type FilePickerWindowLike,
  type OpenTextFileOptions,
  type OpenedTextFile,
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
