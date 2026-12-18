// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Type definitions and constants for hybrid `<!-- screenshot ... -->` Markdown
 * specifications consumed by `stagebus/doc-tools`.
 */

/** Color scheme used when capturing a documentation screenshot and its overlays. */
export type ScreenshotTheme = 'light' | 'dark';

/** Visual tone for highlight boxes, leader lines, and callout badges. */
export type AnnotationTone = 'accent' | 'ok' | 'warn' | 'danger';

/** Preferred side of the target bounding box where a callout pill is placed. */
export type AnnotationPlacement = 'top' | 'bottom' | 'left' | 'right';

/** Uniform or per-side crop padding (in CSS pixels) around `[data-doc-region]` bounds. */
export type ScreenshotPadding =
  | number
  | {
      readonly top?: number;
      readonly right?: number;
      readonly bottom?: number;
      readonly left?: number;
    };

/** Browser viewport dimensions and touch capability for a screenshot capture. */
export interface ScreenshotViewportSpec {
  readonly width: number;
  readonly height: number;
  readonly touch: boolean;
}

/** Single declarative interaction step executed prior to capturing a screenshot. */
export type ScreenshotStepSpec =
  | { readonly kind: 'click'; readonly testid: string; readonly nth?: number }
  | {
      readonly kind: 'fill';
      readonly testid: string;
      readonly value: string;
      readonly nth?: number;
    }
  | {
      readonly kind: 'select';
      readonly testid: string;
      readonly value: string;
      readonly nth?: number;
    }
  | { readonly kind: 'press'; readonly key: string }
  | {
      readonly kind: 'custom';
      readonly name: string;
      readonly args?: Readonly<Record<string, unknown>>;
    };

/** Visual callout highlight and badge attached to a DOM target or test ID. */
export interface ScreenshotAnnotationSpec {
  readonly badge?: number | string;
  readonly testid?: string;
  readonly target?: string;
  readonly nth?: number;
  /** Optional normalized `[x, y, width, height]` (`0..1`) sub-box inside the target element. */
  readonly subbox?: readonly [number, number, number, number];
  /** Optional `[dx, dy]` pixel nudge applied to the callout pill (leader line connects automatically). */
  readonly offset?: readonly [number, number];
  readonly label?: string;
  readonly placement?: AnnotationPlacement;
  readonly tone?: AnnotationTone;
  readonly highlightPadding?: number;
}

/** Validated documentation screenshot specification extracted from a Markdown file. */
export interface MarkdownScreenshotSpec {
  readonly id: string;
  readonly app?: string;
  readonly scene?: string;
  readonly description?: string;
  readonly url?: string;
  readonly theme?: ScreenshotTheme;
  readonly viewport: ScreenshotViewportSpec;
  readonly regions?: readonly string[];
  readonly padding?: ScreenshotPadding;
  readonly pwaCopy?: string;
  readonly setup?: string;
  readonly steps: readonly ScreenshotStepSpec[];
  readonly annotations: readonly ScreenshotAnnotationSpec[];
  readonly imageRelPath: string;
  readonly outputAbsPath: string;
  readonly sourceMarkdownPath: string;
  /** Optional allowlisted app-specific YAML keys passed through when `extraKeys` is configured. */
  readonly extra?: Readonly<Record<string, unknown>>;
}

/** Options controlling parsing of individual Markdown screenshot specs. */
export interface ParseScreenshotSpecOptions {
  /** Additional top-level YAML keys explicitly allowlisted and surfaced under `spec.extra`. */
  readonly extraKeys?: readonly string[];
}

/** Options controlling directory traversal for `parseAllMarkdownScreenshotSpecs`. */
export interface ParseAllScreenshotSpecsOptions extends ParseScreenshotSpecOptions {
  /** Optional repository-relative subdirectories to scan instead of scanning the entire repo root. */
  readonly includeDirs?: readonly string[];
  /** Directory names skipped during recursive traversal. */
  readonly ignoreDirs?: readonly string[];
}

/** Maximum number of declarative interaction steps allowed per screenshot spec. */
export const MAX_SCREENSHOT_STEPS = 12;
