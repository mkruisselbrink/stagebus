// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Public `stagebus/session/browser` entry point: browser `SessionEnvLike`, PWA
 * `launchQueue` consumer, and type-safe text/binary `FilePickerDriverLike` factories.
 */

export {
  createBinaryFilePickerDriver,
  createTextFilePickerDriver,
  openBinaryFileViaInputFallback,
  openTextFileViaInputFallback,
  type BinaryFilePickerDriverOptions,
  type FilePickerDriverCommonOptions,
  type InputFileFallbackOptions,
  type TextFilePickerDriverOptions,
} from './browser-file-pickers.js';
export {
  BrowserSessionEnv,
  DEFAULT_DOC_LOCK_PREFIX,
  DEFAULT_DOC_QUERY_PARAM,
  DEFAULT_TAB_STORAGE_KEY,
  consumeLaunchQueue,
  type BrowserSessionEnvOptions,
  type ConsumeLaunchQueueOptions,
  type LaunchPayloadReader,
  type LaunchQueueFileHandleLike,
  type LaunchQueueFileLike,
  type LaunchQueueLike,
  type LaunchParamsLike,
} from './browser-session-env.js';
