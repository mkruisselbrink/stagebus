// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared ESLint plugin (`stagebus/eslint`) enforcing StageBus and suite-wide invariants:
 * - `sbus/spdx-header`: compact SPDX license header (configurable `license`, default `'MIT'`)
 * - `sbus/no-host-context`: disallow `:host-context()` in Shadow DOM CSS templates
 * - `sbus/require-doc-comments`: brief JSDoc on every source file, class, and exported declaration
 * - `sbus/valid-custom-element-bindings`: validate Lit `html` custom element tags, attributes, `.prop`s, `@event`s, and `slot`s
 * - `sbus/import-boundaries`: resolved-path layer boundaries, package bans, `new URL(..., import.meta.url)` checks, and sibling isolation
 * - `sbus/no-grab-bag-filenames`: disallow grab-bag filenames (`*-helpers.*`, `*-utils.*`, `*-sections.*`, etc.)
 * - `sbus/no-custom-element-define`: disallow `@customElement(...)`, `customElements.define(...)`, and `customElements` aliasing in pure element modules
 * - `sbus/no-meta-url-imports`: disallow `new URL(..., import.meta.url)` outside approved worker/asset entry points
 */

import { sbusEslintPlugin } from './sbus-rules.js';

export {
  createSbusEslintConfig,
  type MaxLinesConfigOptions,
  type MaxLinesPerFunctionConfigOptions,
  type SbusBannedFilenamePatternsOptions,
  type SbusDisallowDynamicImportsOptions,
  type SbusEslintConfigOptions,
  type SbusNoDomGlobalsOptions,
  type SbusPureElementFilesOptions,
} from './config-builder.js';
export {
  buildCustomElementsManifest,
  collectDefinedTagsFromSource,
  extractElementsFromSource,
  type CustomElementPropertySchema,
  type CustomElementSchema,
  type CustomElementsManifest,
} from './custom-element-extractor.js';
export {
  DOM_RESTRICTED_GLOBALS,
  WORKER_DOM_RESTRICTED_GLOBALS,
  noCustomElementDefineRule,
  noGrabBagFilenamesRule,
  type NoGrabBagFilenamesOptions,
} from './filename-and-element-rules.js';
export {
  importBoundariesRule,
  type SbusBoundaryDisallowPackage,
  type SbusBoundaryDisallowResolved,
  type SbusBoundaryIsolateSiblings,
  type SbusBoundaryLayerRule,
  type SbusImportBoundariesOptions,
} from './import-boundaries.js';
export {
  noHostContextRule,
  noMetaUrlImportsRule,
  requireDocCommentsRule,
  sbusEslintPlugin,
  spdxHeaderRule,
  type DocCommentScope,
  type NoMetaUrlImportsRuleOptions,
  type RequireDocCommentsRuleOptions,
  type SpdxHeaderRuleOptions,
} from './sbus-rules.js';
export {
  clearCustomElementManifestCache,
  validCustomElementBindingsRule,
  type ValidCustomElementBindingsOptions,
} from './valid-custom-element-bindings.js';

/** Default export of `sbusEslintPlugin` for ESLint flat config `plugins: { sbus: sbusEslintPlugin }`. */
export default sbusEslintPlugin;
