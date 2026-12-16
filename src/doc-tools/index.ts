// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Public entry point for `stagebus/doc-tools`: hybrid Markdown screenshot spec parser,
 * theme-aware Top-Layer annotation overlay, declarative screenshot runner, imperative
 * multi-scene Retina session helpers, PWA manifest screenshot downscaler, generic
 * Playwright CUJ runner, and zero-dependency 1:1 Retina PNG band slicer.
 *
 * Note: Import Playwright's auto-extended coverage fixture from
 * `stagebus/doc-tools/e2e-coverage-fixture` so non-Playwright callers do not load
 * `@playwright/test` at module evaluation time.
 */

export * from './screenshot-spec.js';
export * from './annotation-overlay.js';
export * from './screenshot-runner.js';
export * from './page-driver.js';
export * from './e2e-helpers.js';
export * from './session-helpers.js';
export * from './pwa-manifest-screenshots.js';
export * from './cuj-runner.js';
export * from './cuj-docs.js';
export * from './slice-screenshot.js';
export {
  validateDocImagesAcrossFiles,
  validateDocsIntegrity,
  type DocsIntegrityIssue,
  type DocsIntegrityOptions,
  type ValidateDocImagesOptions,
} from './docs-integrity.js';
export type { E2eCoverageFixtureOptions } from './e2e-coverage-fixture.js';
