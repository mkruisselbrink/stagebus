// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sbus-connector-multi-picker>`. */

import { css } from 'lit';

/** Styles for selected connector chips, empty caption, and family group headings. */
export const sbusConnectorMultiPickerCss = css`
  .sbus-conn-wrap {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .sbus-conn-empty {
    font-size: var(--sbus-sub-font-size, 11px);
    color: var(--_sbus-text-muted);
  }

  .sbus-conn-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
  }

  .sbus-conn-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: var(--sbus-chip-padding, 2px 8px);
    border-radius: 999px;
    font-size: var(--sbus-token-font-size, 11.5px);
    border: 1px solid var(--_sbus-border-strong);
    background: var(--sbus-editor-surface, var(--_sbus-bg-elevated));
    color: var(--_sbus-text-primary);
  }

  .sbus-conn-mono {
    font-family: var(--_sbus-font-mono, monospace);
    font-variant-numeric: tabular-nums;
  }

  .sbus-conn-chip button {
    background: none;
    border: none;
    color: var(--_sbus-text-muted);
    cursor: pointer;
    padding: 0;
    font: inherit;
    font-size: 13px;
    line-height: 1;
  }

  @media (hover: hover) {
    .sbus-conn-chip button:hover:not(:disabled) {
      color: var(--_sbus-text-primary);
    }
  }

  .sbus-conn-chip button:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  @media (max-width: 720px) {
    .sbus-conn-chip {
      padding: 0 3px 0 10px;
      min-height: 44px;
    }

    .sbus-conn-chip button {
      min-width: 44px;
      min-height: 44px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 16px;
    }
  }
`;
