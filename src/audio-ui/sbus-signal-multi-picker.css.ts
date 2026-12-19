// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for the compact inline token combobox `<sbus-signal-multi-picker>`. */

import { css } from 'lit';

/** Styles for inline signal tokens, input wrapper, and grouped dropdown headers. */
export const sbusSignalMultiPickerCss = css`
  :host {
    display: block;
    min-width: 0;
  }

  .sbus-sig-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: 100%;
    min-width: 0;
  }

  .sbus-token-box {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
    min-height: var(--sbus-control-min-height, 32px);
    width: 100%;
    box-sizing: border-box;
    padding: var(--sbus-token-box-padding, 3px 32px 3px 6px);
    border-radius: var(--_sbus-radius-sm, 3px);
    border: 1px solid var(--sbus-input-border, var(--_sbus-border-strong));
    background-color: var(--_sbus-bg-input);
    color: var(--_sbus-text-primary);
    box-shadow: var(--sbus-input-shadow, inset 0 1px 2px var(--_sbus-inset-shadow));
    cursor: text;
  }

  .sbus-token-box:focus-within:not(.disabled) {
    outline: 2px solid var(--_sbus-accent-bright);
    outline-offset: 1px;
  }

  .sbus-token-box.disabled {
    opacity: 0.55;
    cursor: not-allowed;
    background-color: var(--_sbus-bg-elevated);
  }

  .sbus-token-box .sbus-combo-actions {
    top: 50%;
    transform: translateY(-50%);
  }

  .sbus-token {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    max-width: 100%;
    padding: var(--sbus-token-padding, 1px 4px 1px 7px);
    border-radius: 999px;
    border: 1px solid var(--_sbus-border-strong);
    background: var(--sbus-editor-surface, var(--_sbus-bg-elevated));
    color: var(--_sbus-text-primary);
    font-size: var(--sbus-token-font-size, 11px);
    font-weight: 500;
    line-height: 1.3;
  }

  .sbus-token-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .sbus-token-remove {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    padding: 0;
    border: none;
    border-radius: 999px;
    background: none;
    color: var(--_sbus-text-muted);
    font: inherit;
    font-size: 13px;
    line-height: 1;
    cursor: pointer;
    flex-shrink: 0;
  }

  @media (hover: hover) {
    .sbus-token-remove:hover:not(:disabled) {
      background: var(--_sbus-bg-hover);
      color: var(--_sbus-text-primary);
    }
  }

  .sbus-token-remove:focus-visible {
    outline: 2px solid var(--_sbus-accent-bright);
    outline-offset: 1px;
  }

  input[type='text'].sbus-token-input {
    flex: 1 1 56px;
    min-width: 44px;
    min-height: auto;
    border: none;
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: var(--sbus-control-font-size, 11.5px);
    padding: 2px 4px;
    outline: none;
    line-height: 1.3;
    box-shadow: none;
  }

  input[type='text'].sbus-token-input.minimal {
    flex: 0 1 4px;
    min-width: 4px;
    width: 4px;
    padding: 0;
    border: none;
    background: transparent;
    box-shadow: none;
  }

  input[type='text'].sbus-token-input:disabled {
    cursor: not-allowed;
  }

  @media (max-width: 720px) {
    .sbus-token-box {
      min-height: 44px;
      padding: 4px 44px 4px 7px;
    }

    .sbus-token {
      min-height: 32px;
      padding-left: 9px;
    }

    .sbus-token-remove {
      width: 28px;
      height: 28px;
      font-size: 15px;
    }
  }
`;
