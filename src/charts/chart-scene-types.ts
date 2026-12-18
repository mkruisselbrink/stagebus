// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Declarative chart scene graph and overlay contracts for `stagebus/charts`.
 */

import type { BiquadSpec } from '../dsp/biquad.js';
import type { ParametricEqBand } from '../dsp/dsp-chain.js';

/** Inner plot rectangle in CSS pixels. */
export interface ChartPlotBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Outer padding insets around the chart plot box in CSS pixels. */
export interface ChartPadding {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** Domain coordinate bounds and optional fixed Y tick step for a chart axis. */
export interface ChartAxisBounds {
  readonly xMin: number;
  readonly xMax: number;
  readonly yMin: number;
  readonly yMax: number;
  readonly yStep?: number;
}

/** Supported horizontal axis scale modes. */
export type ChartXScale = 'log' | 'linear' | 'relative-time';

/** Axis scaling, unit labels, and bounds configuration for a chart scene. */
export interface ChartAxisSpec {
  readonly xScale: ChartXScale;
  readonly xUnit: 'Hz' | 'ms' | 's' | 'dB';
  readonly yUnit: string;
  readonly bounds: ChartAxisBounds;
}

/** Line trace series rendered either via WebGL2 ribbons or 2D canvas strokes. */
export interface TraceSeries {
  readonly id: string;
  readonly color: string;
  /** Domain X coordinates (used when `ndcVertices` is omitted). */
  readonly x?: Float32Array;
  /** Domain Y coordinates (used when `ndcVertices` is omitted). */
  readonly y?: Float32Array;
  /** Per-sample alpha in `[0, 1]` or uniform alpha scalar. */
  readonly alpha?: Float32Array | number;
  /** Inserts zero-alpha break vertices across phase wrap discontinuities. */
  readonly unwrapPhaseBreaks?: boolean;
  readonly phaseBreakThresholdDeg?: number;
  /** Pre-built plot-local NDC `[ndcX, ndcY, alpha]` vertices. */
  readonly ndcVertices?: Float32Array;
  readonly ndcVertexCount?: number;
  readonly lineDash?: readonly number[];
  readonly lineWidth?: number;
  readonly opacity?: number;
  /** Forces 2D Canvas rendering (default for crisp HiDPI multi-pixel strokes above the grid). */
  readonly force2d?: boolean;
  /** Opts into WebGL2 screen-space quad-strip rendering on the underlay canvas. */
  readonly preferWebGl?: boolean;
}

/** Fractional-octave RTA bar series with optional peak-hold markers. */
export interface FractionalOctaveBarSeries {
  readonly id: string;
  readonly color: string;
  readonly centerFrequencies: Float32Array;
  readonly magnitudesDb: Float32Array;
  readonly peaksDb?: Float32Array;
  readonly showPeakHold?: boolean;
}

/** Vertical stem marker point rendered from the plot baseline. */
export interface StemPoint {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly dashed?: boolean;
  readonly opacity?: number;
  readonly lineWidth?: number;
}

/** Single bin entry in an acoustic histogram series. */
export interface HistogramBinBar {
  readonly binCenter: number;
  readonly binMin: number;
  readonly binMax: number;
  readonly value: number;
  readonly highlighted?: boolean;
}

/** Histogram bar distribution with an optional vertical mean marker. */
export interface HistogramSeries {
  readonly bins: readonly HistogramBinBar[];
  readonly meanMarkerX?: number;
}

/** Horizontal warning and limit threshold guide lines for SPL compliance plots. */
export interface ThresholdGuide {
  readonly warningY: number;
  readonly limitY: number;
  readonly warningLabel: string;
  readonly limitLabel: string;
}

/** Vertical frequency marker and label pill for feedback or ringing callouts. */
export interface CalloutFlag {
  readonly id: string;
  readonly x: number;
  readonly state: 'feedback' | 'ringing' | 'latched';
  readonly line1: string;
  readonly line2: string;
  readonly accentColor: string;
  readonly badgeColor: string;
  readonly opacity: number;
}

/** Parametric EQ band shape accepted by interactive EQ handle overlays. */
export type EqHandleBand = BiquadSpec | ParametricEqBand;

/** Interactive EQ band handles overlay configuration. */
export interface InteractiveEqOverlay {
  readonly bands: readonly EqHandleBand[];
  /** Domain Y value corresponding to 0 dB EQ gain (0 in TF Magnitude; passband mean SPL in SPL charts). */
  readonly referenceZeroDbY: number;
  /** Optional index of the currently selected EQ band to highlight with an active ring. */
  readonly selectedBandIndex?: number;
  /** Optional accent color for unselected EQ handles and reference line (defaults to `#10b981`). */
  readonly accentColor?: string;
}

/** Single series readout line rendered inside the floating cursor HUD pill. */
export interface CursorReadoutRow {
  readonly color?: string;
  readonly text: string;
  /** Optional domain Y coordinate to mark with a dot on the curve at `domainX`. */
  readonly highlightDomainY?: number;
}

/** Floating cursor HUD readout model anchored at `domainX`. */
export interface CursorReadoutModel {
  readonly domainX: number;
  readonly headerText: string;
  readonly subHeaderText?: string;
  readonly rows: readonly CursorReadoutRow[];
}

/** Complete declarative chart scene rendered by `paintChartScene`. */
export interface ChartScene {
  readonly axis: ChartAxisSpec;
  readonly traces?: readonly TraceSeries[];
  readonly rtaBars?: readonly FractionalOctaveBarSeries[];
  readonly stems?: readonly StemPoint[];
  readonly histogram?: HistogramSeries;
  readonly thresholdGuide?: ThresholdGuide;
  readonly calloutFlags?: readonly CalloutFlag[];
  readonly eqOverlay?: InteractiveEqOverlay;
}

/** Event detail emitted while dragging or Q-adjusting an interactive EQ handle. */
export interface EqBandDragDetail {
  readonly bandIndex: number;
  readonly frequency: number;
  readonly gainDb: number;
  readonly q?: number;
}
