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

export * from './spec/types.js';
export * from './spec/screenshot-spec.js';
export * from './overlay/annotation-overlay.js';
export * from './capture/screenshot-runner.js';
export * from './capture/scene-capture.js';
export * from './capture/pwa-manifest-screenshots.js';
export * from './capture/slice-screenshot.js';
export * from './cuj/cuj-runner.js';
export * from './cuj/cuj-docs.js';
export * from './e2e-server/e2e-server.js';
export * from './e2e-server/scene-validation.js';
export * from './e2e-server/page-driver.js';
export {
  validateDocImagesAcrossFiles,
  validateDocsIntegrity,
  type DocsIntegrityIssue,
  type DocsIntegrityOptions,
  type ValidateDocImagesOptions,
} from './docs-integrity/docs-integrity.js';
export type { E2eCoverageFixtureOptions } from './e2e-coverage-fixture.js';
