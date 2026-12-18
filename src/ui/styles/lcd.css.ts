// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Shared Lit stylesheet for recessed zero-jitter `.sbus-lcd` telemetry readouts. */

import { css } from 'lit';

/**
 * Recessed zero-jitter `.sbus-lcd` readout bezel, tabular-nums primary/KV values,
 * alert states (`warn`, `limit`), and fixed-width compliance badges.
 */
export const sbusLcdCss = css`
  /* Recessed Zero-Jitter LCD Readout */
  .sbus-lcd {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    block-size: 26px;
    min-block-size: 26px;
    padding: 0 8px;
    background: var(--_sbus-bg-input);
    border: 1px solid var(--_sbus-border-subtle);
    border-radius: var(--_sbus-radius-md, 4px);
    box-shadow: inset 0 1px 3px var(--_sbus-inset-shadow);
    font-family: var(--_sbus-font-mono, monospace);
    font-variant-numeric: tabular-nums;
    font-size: 11px;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .sbus-lcd:is([data-alert='warn'], .alert-warn) {
    border-color: var(--_sbus-warning);
    background: var(--_sbus-warning-bg);
  }

  .sbus-lcd:is([data-alert='limit'], .alert-limit) {
    border-color: var(--_sbus-danger);
    background: var(--_sbus-danger-bg);
  }

  .sbus-lcd-trigger {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    font-family: var(--_sbus-font-sans, sans-serif);
    font-size: 10.5px;
    font-weight: 600;
    color: var(--_sbus-text-secondary);
    background: var(--_sbus-bg-elevated);
    border: 1px solid var(--_sbus-border-subtle);
    border-radius: var(--_sbus-radius-sm, 3px);
    padding: 1px 5px;
    min-block-size: 20px;
    min-inline-size: 54px;
    justify-content: space-between;
    cursor: pointer;
  }

  @media (hover: hover) {
    .sbus-lcd-trigger:hover {
      border-color: var(--_sbus-accent-bright);
      color: var(--_sbus-text-primary);
    }
  }

  .sbus-lcd-primary {
    display: inline-block;
    inline-size: 9.2ch;
    text-align: right;
    font-size: 13px;
    font-weight: 700;
    color: var(--_sbus-accent-bright);
  }

  .sbus-lcd-sep {
    inline-size: 0;
    block-size: 13px;
    border-inline-start: 1px solid var(--_sbus-border-subtle);
  }

  .sbus-lcd-kv {
    display: inline-flex;
    align-items: baseline;
    gap: 4px;
  }

  .sbus-lcd-k {
    font-family: var(--_sbus-font-sans, sans-serif);
    font-size: 9.5px;
    font-weight: 600;
    text-transform: uppercase;
    color: var(--_sbus-text-muted);
  }

  .sbus-lcd-v {
    display: inline-block;
    text-align: right;
    font-weight: 600;
    color: var(--_sbus-text-primary);
  }

  .sbus-lcd-v.good {
    color: var(--_sbus-success);
  }

  /* Fixed-width compliance status badge so OK -> WARN -> LIMIT never shifts layout */
  .sbus-lcd-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    inline-size: 58px;
    padding: 1px 4px;
    border-radius: 3.5px;
    font-family: var(--_sbus-font-sans, sans-serif);
    font-size: 9.5px;
    font-weight: 700;
    letter-spacing: 0.03em;
  }

  .sbus-lcd-badge.ok {
    background: rgba(16, 185, 129, 0.16);
    color: #34d399;
    border: 1px solid rgba(52, 211, 153, 0.4);
  }

  .sbus-lcd-badge.warn {
    background: rgba(245, 158, 11, 0.22);
    color: #fbbf24;
    border: 1px solid #f59e0b;
  }

  .sbus-lcd-badge.limit {
    background: rgba(239, 68, 68, 0.26);
    color: #f87171;
    border: 1px solid #ef4444;
  }
`;
