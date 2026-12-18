// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Shadow DOM CSS styles for `stagebus/charts` chart panel custom elements.
 */

import { SBUS_SELECT_CHEVRON_DATA_URI } from '../ui/styles/controls.css.js';
import { css, unsafeCSS } from 'lit';

/**
 * Shared Shadow DOM stylesheet for `SbusChartPanelBase` subclasses (`<sbus-chart-panel>`,
 * `<chart-panel>`, `<wss-chart-panel>`), locking `.chart-header` to a single `32 px` row
 * (`38 px` on coarse touch pointers) and layering the WebGL2 and 2D overlay canvases.
 */
export const sbusChartPanelStyles = css`
  :host {
    color-scheme: dark;
    accent-color: var(--sbus-accent-bright, #d08c54);
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    min-height: 150px;
    background: var(--sbus-bg-canvas, #0b0c0e);
    border: 1px solid var(--sbus-border-subtle, #272b33);
    border-radius: var(--sbus-radius-md, 4px);
    overflow: hidden;
    position: relative;
    flex: 1 1 0;
  }

  :where(button, select, input, [tabindex]):focus-visible {
    outline: 2px solid var(--sbus-accent-bright, #d08c54);
    outline-offset: 2px;
  }

  .chart-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    height: 32px;
    min-height: 32px;
    padding: 0 10px;
    background: var(--sbus-bg-header, #1c1f25);
    border-bottom: 1px solid var(--sbus-border-subtle, #272b33);
    font-size: 11.5px;
    color: var(--sbus-text-primary, #eef0f3);
    flex-wrap: nowrap;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: none;
  }

  .chart-header::-webkit-scrollbar {
    display: none;
  }

  .header-left,
  .header-right {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
    white-space: nowrap;
  }

  .header-center {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    overflow-x: auto;
    white-space: nowrap;
    scrollbar-width: none;
    font-family: var(--sbus-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
    font-size: 10.5px;
    color: var(--sbus-text-secondary, #cbd5e1);
  }

  .header-center::-webkit-scrollbar {
    display: none;
  }

  select,
  button {
    font: inherit;
    background-color: var(--sbus-bg-elevated, #23272f);
    color: var(--sbus-text-primary, #eef0f3);
    border: 1px solid var(--sbus-border-strong, #444b59);
    border-radius: var(--sbus-radius-sm, 3px);
    padding: 2px 7px;
    font-size: 11px;
    cursor: pointer;
    user-select: none;
  }

  select {
    -webkit-appearance: none;
    appearance: none;
    background-image: url('${unsafeCSS(SBUS_SELECT_CHEVRON_DATA_URI)}');
    background-repeat: no-repeat;
    background-position: right 7px center;
    background-size: 10px 6px;
    padding-inline-end: 24px;
  }

  select option,
  select optgroup {
    background-color: var(--sbus-bg-header, #1c1f25);
    color: var(--sbus-text-primary, #eef0f3);
  }

  @media (hover: hover) {
    select:hover,
    button:hover {
      border-color: var(--sbus-accent-bright, #d08c54);
    }
  }

  @media (pointer: coarse) {
    .chart-header {
      height: 38px;
      min-height: 38px;
    }

    select,
    button {
      min-block-size: 30px;
      min-inline-size: 30px;
      padding: 3px 9px;
      font-size: 12px;
    }

    select {
      padding-inline-end: 26px;
    }
  }

  .tab-btn {
    position: relative;
    font-weight: 500;
  }

  .tab-btn:is([aria-selected='true'], [data-active='true']) {
    background: var(--sbus-accent-bg, #272b35);
    border-color: var(--sbus-border-strong, #444b59);
    color: var(--sbus-text-primary, #eef0f3);
    font-weight: 600;
  }

  .tab-btn:is([aria-selected='true'], [data-active='true'])::after {
    content: '';
    position: absolute;
    inset: auto 0 0;
    border-block-end: 2px solid var(--sbus-accent-bright, #d08c54);
  }

  .label-muted {
    color: var(--sbus-text-muted, #8a919e);
    font-size: 11px;
  }

  .legend-item {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
  }

  .dot,
  .swatch {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    display: inline-block;
  }

  .stage {
    position: relative;
    flex: 1;
    width: 100%;
    height: 100%;
    min-height: 120px;
    background: var(--sbus-bg-canvas, #0b0c0e);
    user-select: none;
    touch-action: none;
  }

  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }

  .overlay-canvas {
    z-index: 2;
  }
`;
