// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sbus-port-list-editor>`. */

import { css } from 'lit';

/** Styles for physical port rows, inline port editor grid, and channel bank preview. */
export const sbusPortListEditorCss = css`
  :host {
    display: block;
  }

  .sbus-port-stack {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .sbus-port-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding: var(--sbus-row-padding, 6px 10px);
    border: 1px solid var(--_sbus-border-subtle);
    border-radius: var(--_sbus-radius-sm, 3px);
    background: var(--sbus-editor-surface, var(--_sbus-bg-elevated));
    color: var(--_sbus-text-primary);
    font-size: var(--sbus-body-font-size, 12px);
  }

  .sbus-port-row-main {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .sbus-port-conn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .sbus-port-conn > svg {
    flex-shrink: 0;
  }

  .sbus-port-signals {
    color: var(--_sbus-text-muted);
  }

  .sbus-port-row-actions {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
  }

  .sbus-port-empty {
    color: var(--_sbus-text-muted);
    font-size: var(--sbus-body-font-size, 12px);
  }

  .sbus-port-add-row {
    display: flex;
    justify-content: flex-start;
    margin-top: 2px;
  }

  .sbus-port-editor {
    container-type: inline-size;
    padding: var(--sbus-editor-padding, 10px 12px);
    border: 1px solid var(--_sbus-border-strong);
    border-radius: var(--_sbus-radius-sm, 3px);
    background: var(--sbus-editor-surface, var(--_sbus-bg-elevated));
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .sbus-port-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .sbus-port-field label {
    font-size: var(--sbus-label-font-size, 11px);
    font-weight: 600;
    color: var(--_sbus-text-muted);
  }

  .sbus-port-field input,
  .sbus-port-field select {
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
  }

  .sbus-port-tabular {
    font-variant-numeric: tabular-nums;
  }

  .sbus-port-row-primary {
    display: grid;
    grid-template-columns: 120px minmax(170px, 1fr) minmax(240px, 1.45fr);
    gap: 8px;
    align-items: start;
  }

  .sbus-port-row-secondary {
    display: grid;
    grid-template-columns: 74px minmax(0, 1fr);
    gap: 8px;
    align-items: end;
  }

  .sbus-port-row-secondary.has-start {
    grid-template-columns: 74px 86px minmax(0, 1fr);
  }

  .sbus-port-bank-preview {
    font-size: var(--sbus-sub-font-size, 11px);
    color: var(--_sbus-text-muted);
    margin-top: -2px;
  }

  .sbus-port-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    padding-top: 6px;
    border-top: 1px solid var(--_sbus-border-subtle);
  }

  .sbus-port-caption {
    font-size: var(--sbus-label-font-size, 11px);
    font-weight: 600;
    color: var(--_sbus-text-muted);
  }

  .sbus-port-actions {
    display: inline-flex;
    gap: 6px;
  }

  @container (max-width: 600px) {
    .sbus-port-row-primary {
      grid-template-columns: 1fr;
    }

    .sbus-port-row-secondary,
    .sbus-port-row-secondary.has-start {
      grid-template-columns: 1fr 1fr;
    }

    .sbus-port-row-secondary .sbus-port-name-field {
      grid-column: 1 / -1;
    }
  }
`;
