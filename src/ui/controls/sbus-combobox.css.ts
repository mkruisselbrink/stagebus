// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Shared styles for single-control ARIA 1.2 searchable comboboxes (`SbusComboboxBase`). */

import { css } from 'lit';

/** Combobox input, clear button, and top-layer popover listbox styles. */
export const sbusComboboxCss = css`
  :host {
    display: block;
    width: 100%;
    min-width: 0;
  }

  .sbus-combo-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: 100%;
    min-width: 0;
  }

  .sbus-combo-label {
    font-size: var(--sbus-label-font-size, 11px);
    font-weight: 600;
    color: var(--_sbus-text-muted);
  }

  .sbus-combo-control {
    position: relative;
    display: flex;
    align-items: center;
    width: 100%;
    min-width: 0;
  }

  .sbus-combo-input {
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    padding: var(--sbus-combo-input-padding, 5px 2.3rem 5px 8px);
    background-color: var(--_sbus-bg-input);
    color: var(--_sbus-text-primary);
    border: 1px solid var(--sbus-input-border, var(--_sbus-border-strong));
    border-radius: var(--_sbus-radius-sm, 4px);
    box-shadow: var(--sbus-input-shadow, none);
    font-size: var(--sbus-control-font-size, 12px);
    min-height: var(--sbus-control-min-height, auto);
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sbus-combo-input.has-clear {
    padding-right: 3.75rem;
  }

  .sbus-combo-input.has-leading {
    padding-left: 34px;
  }

  .sbus-combo-leading {
    position: absolute;
    left: 7px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
    color: var(--_sbus-text-primary);
  }

  .sbus-combo-input:disabled {
    opacity: 0.55;
    cursor: not-allowed;
    background-color: var(--_sbus-bg-elevated);
  }

  :host([compact]) .sbus-combo-field {
    gap: 0;
  }

  :host([compact]) .sbus-combo-input {
    min-height: 28px;
    padding: 3px 1.55rem 3px 6px;
    font-size: 11.5px;
    border-radius: var(--_sbus-radius-sm, 4px);
    border-color: color-mix(in srgb, var(--_sbus-border-strong) 68%, transparent);
    transition: border-color 120ms ease;
  }

  :host([compact]) .sbus-combo-input:hover {
    border-color: var(--_sbus-border-strong);
  }

  :host([compact]) .sbus-combo-input:focus-visible {
    outline: 2px solid var(--_sbus-accent-bright);
    outline-offset: 1px;
    border-color: var(--_sbus-accent-bright);
  }

  :host([compact]) .sbus-combo-input.has-clear {
    padding-right: 1.55rem;
  }

  :host([compact]) .sbus-combo-input.has-leading {
    padding-left: 30px;
  }

  :host([compact]) .sbus-combo-leading {
    left: 5px;
  }

  :host([compact]) .sbus-combo-actions {
    right: 3px;
    gap: 0;
  }

  :host([compact]) .sbus-combo-icon-btn {
    width: 20px;
    height: 20px;
    font-size: 10.5px;
  }

  :host([compact]) .sbus-combo-clear-btn {
    display: none;
  }

  :host([compact]) .sbus-combo-control:hover .sbus-combo-clear-btn,
  :host([compact]) .sbus-combo-control:focus-within .sbus-combo-clear-btn {
    display: inline-flex;
  }

  :host([compact]) .sbus-combo-control:hover .sbus-combo-input.has-clear,
  :host([compact]) .sbus-combo-control:focus-within .sbus-combo-input.has-clear {
    padding-right: 2.75rem;
  }

  .sbus-combo-actions {
    position: absolute;
    right: 6px;
    display: inline-flex;
    align-items: center;
    gap: 2px;
  }

  .sbus-combo-icon-btn {
    background: none;
    border: none;
    color: var(--_sbus-text-muted);
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border-radius: var(--_sbus-radius-sm, 4px);
    font: inherit;
    font-size: 11px;
    line-height: 1;
  }

  @media (hover: hover) {
    .sbus-combo-icon-btn:hover:not(:disabled) {
      color: var(--_sbus-text-primary);
      background: var(--_sbus-bg-hover);
    }
  }

  .sbus-combo-listbox {
    position: fixed;
    inset: auto;
    margin: 0;
    padding: 4px;
    border: 1px solid var(--_sbus-border-strong);
    border-radius: var(--_sbus-radius-md, 6px);
    background: var(--_sbus-bg-panel);
    color: var(--_sbus-text-primary);
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.28);
    max-height: 300px;
    overflow-y: auto;
    z-index: 1200;
    box-sizing: border-box;
  }

  .sbus-combo-listbox:not(:popover-open):not(.open) {
    display: none;
  }

  .sbus-combo-group {
    padding: 5px 8px 3px;
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--_sbus-text-muted);
    user-select: none;
  }

  .sbus-combo-group:not(:first-child) {
    margin-top: 3px;
    padding-top: 6px;
    border-top: 1px solid var(--_sbus-border-subtle);
  }

  .sbus-combo-option {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    width: 100%;
    text-align: left;
    padding: var(--sbus-combo-option-padding, 5px 8px);
    border-radius: var(--_sbus-radius-sm, 4px);
    cursor: pointer;
    font-size: var(--sbus-control-font-size, 12px);
    line-height: 1.3;
    color: var(--_sbus-text-primary);
    box-sizing: border-box;
  }

  .sbus-combo-option > span:first-child {
    min-width: 0;
    flex: 1 1 auto;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sbus-combo-opt-main {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    flex: 1 1 auto;
  }

  .sbus-combo-opt-main > svg {
    flex-shrink: 0;
  }

  .sbus-combo-opt-label {
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sbus-combo-option:hover,
  .sbus-combo-option.active {
    background: var(--_sbus-bg-hover);
  }

  .sbus-combo-option[aria-selected='true'] {
    font-weight: 600;
    color: var(--_sbus-accent-bright);
  }

  .sbus-combo-create {
    color: var(--_sbus-accent-bright);
    font-weight: 600;
    border-top: 1px solid var(--_sbus-border-subtle);
  }

  .sbus-combo-sub {
    flex: 0 0 auto;
    max-width: 42%;
    font-size: var(--sbus-sub-font-size, 10.5px);
    color: var(--_sbus-text-muted);
    text-align: right;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sbus-combo-empty {
    padding: 6px 8px;
    font-size: 11.5px;
    color: var(--_sbus-text-muted);
  }

  @media (hover: none) {
    :host([compact]) .sbus-combo-clear-btn {
      display: inline-flex;
    }
    :host([compact]) .sbus-combo-input.has-clear {
      padding-right: 2.75rem;
    }
  }

  @media (max-width: 720px) {
    .sbus-combo-input,
    :host([compact]) .sbus-combo-input {
      min-height: 44px;
      padding-right: 3rem;
    }

    .sbus-combo-input.has-clear,
    :host([compact]) .sbus-combo-input.has-clear,
    :host([compact]) .sbus-combo-control:hover .sbus-combo-input.has-clear,
    :host([compact]) .sbus-combo-control:focus-within .sbus-combo-input.has-clear {
      padding-right: 5.75rem;
    }

    :host([compact]) .sbus-combo-clear-btn {
      display: inline-flex;
    }

    .sbus-combo-actions,
    :host([compact]) .sbus-combo-actions {
      right: 0;
      gap: 0;
    }

    .sbus-combo-icon-btn,
    :host([compact]) .sbus-combo-icon-btn {
      width: 44px;
      height: 44px;
      min-width: 44px;
      min-height: 44px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      font-size: 13px;
    }
  }
`;
