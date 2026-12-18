// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Cross-origin URL/API deep-link and Base64url fragment handoff helpers
 * (`stagebus/contracts/handoff`).
 */

export {
  buildImportDeepLink,
  decodeFragmentPayload,
  encodeFragmentPayload,
  isOriginAllowed,
  parseImportDeepLink,
  type BuildImportDeepLinkOptions,
  type ContractFormatId,
  type ParseImportDeepLinkOptions,
  type ParsedImportDeepLink,
} from './deep-link.js';
