// Copyright (C) 2026 WebSoundTools Contributors
// SPDX-License-Identifier: MIT

/** Shared Lit stylesheet for inspector panels, coordinate grids, EQ band cards, and entity trees. */

import { css } from 'lit';

/**
 * Shared inspector cards, 2/3-column coordinate grids, entity tree rows, and EQ band card styles.
 */
export const sbusPanelsCss = css`
  .sbus-insp-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    margin-bottom: 8px;
    padding-bottom: 6px;
    border-bottom: 1px solid var(--_sbus-border-subtle);
  }

  .sbus-insp-title {
    font-size: 12px;
    font-weight: 700;
    color: var(--_sbus-text-primary);
  }

  .sbus-insp-subtitle {
    font-size: 10.5px;
    color: var(--_sbus-text-muted);
    margin-top: 4px;
    margin-bottom: 6px;
    line-height: 1.35;
  }

  .sbus-insp-subtitle:last-child {
    margin-bottom: 0;
  }

  .sbus-field-row {
    display: flex;
    flex-direction: column;
    gap: 3px;
    margin-bottom: 6px;
  }

  .sbus-field-row:last-child {
    margin-bottom: 0;
  }

  .sbus-field-label {
    font-size: 10px;
    color: var(--_sbus-text-muted);
    font-weight: 500;
  }

  .sbus-field-row input[type='text'],
  .sbus-field-row input[type='number'],
  .sbus-field-row select {
    width: 100%;
    min-width: 0;
  }

  .sbus-form-section {
    margin-bottom: 10px;
    padding: 10px 0 2px;
    background: transparent;
    border: 0;
    border-top: 1px solid var(--_sbus-border-subtle);
    border-radius: 0;
  }

  .sbus-form-section:first-child {
    border-top: 0;
    padding-top: 2px;
  }

  .sbus-form-section:last-child {
    margin-bottom: 0;
  }

  .sbus-form-section-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--_sbus-text-muted);
    margin-bottom: 6px;
  }

  .sbus-xy-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 5px 6px;
  }

  .sbus-xyz-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 4px;
  }

  .sbus-mini-field {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .sbus-mini-field.full-width {
    grid-column: 1 / -1;
  }

  .sbus-mini-field > span,
  .sbus-mini-field > label {
    font-size: 9.5px;
    color: var(--_sbus-text-muted);
    font-family: var(--_sbus-font-mono, monospace);
  }

  .sbus-mini-field input,
  .sbus-mini-field select {
    width: 100%;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    font: inherit;
    background-color: var(--_sbus-bg-input);
    color: var(--_sbus-text-primary);
    border: 1px solid var(--_sbus-border-strong);
    border-radius: var(--_sbus-radius-sm, 3px);
    box-shadow: inset 0 1px 2px var(--_sbus-inset-shadow);
    padding: 3px 6px;
    font-size: 11px;
  }

  .sbus-mini-field select {
    padding-inline-start: 7px;
    padding-inline-end: 24px;
    background-position: right 7px center;
  }

  .sbus-mini-field input[type='number'] {
    font-family: var(--_sbus-font-mono, monospace);
  }

  .sbus-eq-card {
    padding: 5px 6px;
    border: 1px solid var(--_sbus-border-subtle);
    border-radius: var(--_sbus-radius-sm, 3px);
    background: var(--_sbus-bg-card);
    margin-bottom: 5px;
  }

  .sbus-eq-card:last-child {
    margin-bottom: 0;
  }

  .sbus-eq-card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 5px;
    margin-bottom: 4px;
  }

  .sbus-eq-card-top select {
    flex: 1;
    min-width: 0;
    font: inherit;
    background-color: var(--_sbus-bg-input);
    color: var(--_sbus-text-primary);
    border: 1px solid var(--_sbus-border-strong);
    border-radius: var(--_sbus-radius-sm, 3px);
    box-shadow: inset 0 1px 2px var(--_sbus-inset-shadow);
    padding: 2px 22px 2px 6px;
    background-position: right 6px center;
    font-size: 11px;
  }

  .sbus-eq-tip {
    font-size: 10px;
    color: var(--_sbus-text-muted);
    margin-bottom: 6px;
  }

  /* Entity / Source Tree */
  .sbus-tree-section {
    margin-bottom: 8px;
  }

  .sbus-tree-section:last-child {
    margin-bottom: 0;
  }

  .sbus-tree-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 3px 2px 5px;
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--_sbus-text-muted);
  }

  .sbus-tree-actions {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-wrap: wrap;
  }

  .sbus-tree-list {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .sbus-tree-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 4px 7px;
    border-radius: var(--_sbus-radius-sm, 4px);
    background: var(--_sbus-bg-header);
    border: 1px solid var(--_sbus-border-subtle);
    cursor: pointer;
    font-size: 11.5px;
    color: var(--_sbus-text-secondary);
  }

  @media (hover: hover) {
    .sbus-tree-row:hover {
      background: var(--_sbus-bg-hover);
    }
  }

  .sbus-tree-row[data-selected='true'] {
    background: var(--_sbus-accent-bg);
    border-color: var(--_sbus-accent-bright);
    color: var(--_sbus-text-primary);
  }

  .sbus-tree-row-select {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    flex: 1;
    overflow: hidden;
    background: transparent;
    border: 0;
    padding: 1px 0;
    margin: 0;
    font: inherit;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }

  .sbus-tree-row-title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 500;
    flex: 1;
    min-width: 0;
  }

  @media (pointer: coarse) {
    .sbus-mini-field input,
    .sbus-mini-field select,
    .sbus-field-row input,
    .sbus-field-row select {
      min-block-size: 36px;
      padding: 5px 8px;
    }

    .sbus-mini-field select,
    .sbus-field-row select {
      padding-inline-end: 26px;
    }

    .sbus-tree-row input[type='checkbox'] {
      inline-size: 18px;
      block-size: 18px;
    }
  }

  @media (pointer: coarse) and (max-width: 1024px) {
    .sbus-mini-field input[type='text'],
    .sbus-mini-field input[type='number'],
    .sbus-mini-field select,
    .sbus-field-row input[type='text'],
    .sbus-field-row input[type='number'],
    .sbus-field-row select {
      font-size: 16px;
    }
  }
`;
