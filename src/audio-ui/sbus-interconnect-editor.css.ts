// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sbus-interconnect-editor>`. */

import { css } from 'lit';

/** Styles for the interconnect diagram, connector end cards, metadata row, and mid-cable taps. */
export const sbusInterconnectEditorCss = css`
  :host {
    display: block;
  }

  .sbus-ic-wrap {
    container-type: inline-size;
  }

  .sbus-ic-diagram {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    padding: var(--sbus-row-padding, 8px 10px);
    border: 1px solid var(--_sbus-border-subtle);
    border-radius: var(--_sbus-radius-sm, 3px);
    background: var(--sbus-editor-surface, var(--_sbus-bg-elevated));
    color: var(--_sbus-text-primary);
  }

  .sbus-ic-badge-accent {
    background: var(--_sbus-accent-bg);
    border-color: var(--_sbus-accent-bright);
    color: var(--_sbus-accent-bright);
  }

  .sbus-ic-summary-readonly {
    font-size: var(--sbus-body-font-size, 12.5px);
  }

  .sbus-ic-icon-strip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--_sbus-text-primary);
  }

  .sbus-ic-icon-sep {
    font-size: 11px;
    color: var(--_sbus-text-muted);
  }

  .sbus-ic-tap-conn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    vertical-align: middle;
  }

  .sbus-ic-summary {
    font-size: var(--sbus-body-font-size, 12px);
    font-weight: 600;
  }

  .sbus-ic-diagram-muted {
    font-size: var(--sbus-body-font-size, 12px);
    color: var(--_sbus-text-muted);
  }

  .sbus-ic-ends-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 10px;
    margin-top: 8px;
  }

  .sbus-ic-end-card {
    border: 1px solid var(--_sbus-border-subtle);
    border-radius: var(--_sbus-radius-sm, 3px);
    padding: var(--sbus-editor-padding, 8px 10px);
    background: var(--_sbus-bg-panel);
  }

  .sbus-ic-end-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }

  .sbus-ic-end-title {
    font-size: var(--sbus-body-font-size, 12px);
    color: var(--_sbus-text-primary);
  }

  .sbus-ic-end-form-select {
    width: auto;
    min-height: var(--sbus-btn-sm-min-height, auto);
    padding-top: 3px;
    padding-bottom: 3px;
    font-size: var(--sbus-btn-sm-font-size, 11px);
  }

  .sbus-ic-conn-head {
    display: grid;
    grid-template-columns: 1fr 64px 32px;
    gap: 6px;
    margin-top: 6px;
    font-size: var(--sbus-sub-font-size, 10.5px);
    font-weight: 600;
    color: var(--_sbus-text-muted);
  }

  .sbus-ic-conn-row {
    display: grid;
    grid-template-columns: 1fr 64px auto;
    gap: 6px;
    margin-top: 5px;
    align-items: center;
  }

  .sbus-ic-conn-row input {
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
  }

  .sbus-ic-tabular {
    font-variant-numeric: tabular-nums;
  }

  .sbus-ic-starter-row {
    margin-top: 6px;
  }

  .sbus-ic-end-empty-hint {
    margin-top: 6px;
    font-size: var(--sbus-sub-font-size, 11px);
    color: var(--_sbus-text-muted);
  }

  .sbus-ic-end-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 6px;
  }

  .sbus-ic-meta-row {
    display: grid;
    grid-template-columns: minmax(220px, 1fr) auto;
    gap: 10px 12px;
    align-items: start;
    margin-top: 8px;
  }

  .sbus-ic-len-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .sbus-ic-len-field > label {
    font-size: var(--sbus-label-font-size, 11px);
    font-weight: 600;
    color: var(--_sbus-text-muted);
  }

  .sbus-ic-len-controls {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .sbus-ic-len-input {
    width: 118px;
    max-width: 100%;
    box-sizing: border-box;
  }

  .sbus-ic-hint-inline {
    font-weight: 400;
    color: var(--_sbus-text-muted);
  }

  .sbus-ic-coiled-toggle {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-weight: 500;
    font-size: var(--sbus-body-font-size, 12px);
    color: var(--_sbus-text-secondary);
    cursor: pointer;
    white-space: nowrap;
  }

  .sbus-ic-taps-readonly {
    margin-top: 6px;
    font-size: var(--sbus-body-font-size, 11.5px);
    color: var(--_sbus-text-muted);
  }

  .sbus-ic-taps-section {
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px solid var(--_sbus-border-subtle);
  }

  .sbus-ic-taps-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .sbus-ic-taps-title {
    font-size: var(--sbus-label-font-size, 11.5px);
    font-weight: 600;
    color: var(--_sbus-text-muted);
  }

  .sbus-ic-taps-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 6px;
  }

  .sbus-ic-taps-colhead {
    display: flex;
    gap: 6px;
    align-items: center;
    font-size: var(--sbus-sub-font-size, 10.5px);
    font-weight: 600;
    color: var(--_sbus-text-muted);
  }

  .sbus-ic-tap-row {
    display: flex;
    gap: 6px;
    align-items: center;
    flex-wrap: wrap;
  }

  .sbus-ic-tap-offset {
    width: 72px;
    box-sizing: border-box;
  }

  .sbus-ic-tap-qty {
    width: 58px;
    box-sizing: border-box;
  }

  .sbus-ic-tap-conn-label {
    flex: 1;
    min-width: 170px;
  }

  .sbus-ic-tap-select {
    min-width: 170px;
    flex: 1;
  }

  .sbus-ic-tap-spacer {
    width: 28px;
  }

  @container (max-width: 600px) {
    .sbus-ic-meta-row {
      grid-template-columns: 1fr;
    }

    .sbus-ic-len-input {
      width: 140px;
    }
  }
`;
