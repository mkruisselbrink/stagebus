// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Public entrypoint for `stagebus/charts` scene types, coordinate utilities,
 * and `<sbus-chart-panel>` web components.
 */

export {
  type CalloutFlag,
  type ChartAxisBounds,
  type ChartAxisSpec,
  type ChartPadding,
  type ChartPlotBox,
  type ChartScene,
  type ChartXScale,
  type CursorReadoutModel,
  type CursorReadoutRow,
  type EqBandDragDetail,
  type EqHandleBand,
  type FractionalOctaveBarSeries,
  type HistogramBinBar,
  type HistogramSeries,
  type InteractiveEqOverlay,
  type StemPoint,
  type ThresholdGuide,
  type TraceSeries,
} from './chart-scene-types.js';
export {
  DEFAULT_CHART_PADDING,
  ISO_FREQUENCY_GRID_LINES,
  ISO_MAJOR_FREQUENCIES,
  buildTraceNdcVertices,
  chooseCleanAxisStep,
  computeAdaptiveGroupDelayBounds,
  computeAdaptiveMagnitudeBounds,
  computeCoherenceAlpha,
  computeZoomedYRange,
  formatFrequencyLabel,
  formatRelativeTimeLabel,
  getChartPlotBox,
  normXToValue,
  normYToValue,
  valueToNormX,
  valueToNormY,
  type BuildTraceNdcOptions,
  type CoherenceBlankingMode,
  type MagnitudeSpanMode,
  type TraceVertexBuffer,
} from './coord-math.js';
export { SbusChartPanel, SbusChartPanelBase, sbusChartPanelStyles } from './sbus-chart-panel.js';
