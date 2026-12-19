// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Shared Lit stylesheet defining form controls, buttons, tabs, badges, swatches, and accessibility helpers. */

import { css, unsafeCSS } from 'lit';

/**
 * URL-encoded `10x6` SVG chevron (`#9c958d` warm-neutral midtone, legible on both light and dark inputs)
 * paired with `appearance: none` for consistent cross-browser `<select>` arrow spacing.
 */
export const SBUS_SELECT_CHEVRON_DATA_URI =
  'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2210%22 height=%226%22 viewBox=%220 0 10 6%22 fill=%22none%22%3E%3Cpath d=%22M1.5 1.25L5 4.75L8.5 1.25%22 stroke=%22%238a919e%22 stroke-width=%221.5%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22/%3E%3C/svg%3E';

/**
 * Shared button, input, select, checkbox, tablist, swatch, badge, focus-ring, and SR-only styles.
 */
export const sbusControlsCss = css`
  :where(button, select, input, textarea) {
    font: inherit;
  }

  :where(button, select, input, a, [tabindex]):focus-visible {
    outline: 2px solid var(--_sbus-accent-bright);
    outline-offset: 2px;
  }

  :where(select, input[type='text'], input[type='number']) {
    background-color: var(--_sbus-bg-input);
    color: var(--_sbus-text-primary);
    border: 1px solid var(--sbus-input-border, var(--_sbus-border-strong));
    border-radius: var(--_sbus-radius-sm, 3px);
    box-shadow: var(--sbus-input-shadow, inset 0 1px 2px var(--_sbus-inset-shadow));
    padding: var(--sbus-control-padding, 3px 6px);
    font-size: var(--sbus-control-font-size, 11.5px);
    min-height: var(--sbus-control-min-height, auto);
    box-sizing: border-box;
  }

  input[type='number'] {
    font-family: var(--_sbus-font-mono, monospace);
    font-variant-numeric: tabular-nums;
    -moz-appearance: textfield;
    appearance: textfield;
  }

  input[type='number']::-webkit-inner-spin-button,
  input[type='number']::-webkit-outer-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }

  select:disabled,
  input[type='text']:disabled,
  input[type='number']:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  select {
    -webkit-appearance: none;
    appearance: none;
    background-image: url('${unsafeCSS(SBUS_SELECT_CHEVRON_DATA_URI)}');
    background-repeat: no-repeat;
    background-position: right 8px center;
    background-size: 10px 6px;
    padding-inline-start: var(--sbus-select-padding-start, 7px);
    padding-inline-end: 26px;
    cursor: pointer;
  }

  select option,
  select optgroup {
    background-color: var(--_sbus-bg-header);
    color: var(--_sbus-text-primary);
  }

  .sbus-sr-only:where(:not(:focus-within, :active)) {
    position: absolute !important;
    clip-path: inset(50%) !important;
    overflow: hidden !important;
    width: 1px !important;
    height: 1px !important;
    margin: -1px !important;
    padding: 0 !important;
    border: 0 !important;
    white-space: nowrap !important;
  }

  .sbus-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    font: inherit;
    background: var(--sbus-btn-bg, var(--_sbus-bg-elevated));
    color: var(--sbus-btn-color, var(--_sbus-text-secondary));
    border: 1px solid var(--sbus-btn-border, var(--_sbus-border-strong));
    border-radius: var(--_sbus-radius-sm, 3px);
    box-shadow: var(
      --sbus-btn-shadow,
      inset 0 1px 0 var(--_sbus-bevel-top),
      0 1px 1px var(--_sbus-bevel-bottom)
    );
    padding: var(--sbus-btn-padding, 3px 8px);
    font-size: var(--sbus-btn-font-size, 11px);
    min-height: var(--sbus-btn-min-height, auto);
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
  }

  @media (prefers-reduced-motion: no-preference) {
    .sbus-btn {
      transition:
        background 0.12s,
        border-color 0.12s,
        color 0.12s;
    }
  }

  @media (hover: hover) {
    .sbus-btn:hover:not(:disabled) {
      background: var(--_sbus-bg-hover);
      border-color: var(--_sbus-accent-bright);
      color: var(--_sbus-text-primary);
    }
  }

  .sbus-btn:disabled {
    opacity: 0.42;
    cursor: not-allowed;
  }

  .sbus-btn-primary {
    background: var(--_sbus-accent);
    border-color: var(--_sbus-accent-bright);
    color: var(--_sbus-text-on-accent, #ffffff);
  }

  @media (hover: hover) {
    .sbus-btn-primary:hover:not(:disabled) {
      background: var(--_sbus-accent-hover);
      color: var(--_sbus-text-on-accent, #ffffff);
    }
  }

  .sbus-btn-accent {
    background: var(--_sbus-success);
    border-color: var(--_sbus-success);
    color: light-dark(#ffffff, #101114);
  }

  @media (hover: hover) {
    .sbus-btn-accent:hover:not(:disabled) {
      background: var(--_sbus-success-hover);
      color: light-dark(#ffffff, #101114);
    }
  }

  .sbus-btn-warning {
    background: var(--_sbus-warning-bg);
    border-color: var(--_sbus-warning);
    color: var(--_sbus-warning);
    font-weight: 600;
  }

  @media (hover: hover) {
    .sbus-btn-warning:hover:not(:disabled) {
      background: color-mix(in srgb, var(--_sbus-warning) 24%, var(--_sbus-warning-bg));
      border-color: var(--_sbus-warning);
      color: var(--_sbus-warning);
    }
  }

  .sbus-btn-danger {
    background: var(--_sbus-danger-bg);
    border-color: var(--_sbus-danger-border);
    color: var(--_sbus-danger-text);
  }

  @media (hover: hover) {
    .sbus-btn-danger:hover:not(:disabled) {
      background: var(--_sbus-danger-bg-hover);
      border-color: var(--_sbus-danger);
      color: var(--_sbus-text-primary);
    }
  }

  .sbus-btn-xs {
    padding: var(--sbus-btn-sm-padding, 1px 6px);
    font-size: var(--sbus-btn-sm-font-size, 10.5px);
    min-height: var(--sbus-btn-sm-min-height, auto);
  }

  .sbus-btn-link {
    text-decoration: none;
  }

  .sbus-btn-active {
    background: var(--_sbus-danger);
    border-color: var(--_sbus-danger-border);
    color: #ffffff;
  }

  .sbus-btn:is([aria-pressed='true'], [data-active='true']) {
    background: var(--_sbus-accent-bg);
    border-color: var(--_sbus-border-strong);
    color: var(--_sbus-text-primary);
    box-shadow: inset 0 -2px 0 var(--_sbus-accent-bright);
  }

  /* Hardware LED-pip keycap toggle for repeated inspector/tree On-Off switches */
  .sbus-btn.sbus-tree-toggle-btn::before {
    content: '';
    inline-size: 6px;
    block-size: 6px;
    border-radius: 50%;
    background: var(--_sbus-border-strong);
    flex-shrink: 0;
  }

  .sbus-btn.sbus-tree-toggle-btn:is([aria-pressed='true'], [data-active='true']) {
    background: var(--_sbus-bg-elevated);
    border-color: var(--_sbus-border-strong);
    color: var(--_sbus-text-primary);
  }

  .sbus-btn.sbus-tree-toggle-btn:is([aria-pressed='true'], [data-active='true'])::before {
    background: var(--_sbus-accent-bright);
    box-shadow: 0 0 6px var(--_sbus-accent-bright);
  }

  .sbus-btn.sbus-tree-toggle-btn.sbus-btn-danger::before {
    background: var(--_sbus-danger);
  }

  .sbus-tabs {
    display: flex;
    align-items: center;
    gap: 4px;
    border-bottom: 1px solid var(--_sbus-border-subtle);
    overflow-x: auto;
    scrollbar-width: thin;
  }

  .sbus-tab-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    padding: 6px 10px;
    background: transparent;
    border: 0;
    border-bottom: 2px solid transparent;
    border-radius: var(--_sbus-radius-sm, 4px) var(--_sbus-radius-sm, 4px) 0 0;
    color: var(--_sbus-text-muted);
    font: inherit;
    font-size: 11.5px;
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
  }

  @media (hover: hover) {
    .sbus-tab-btn:hover:not(:disabled) {
      color: var(--_sbus-text-primary);
      background: var(--_sbus-bg-hover);
    }
  }

  .sbus-tab-btn[aria-selected='true'] {
    color: var(--_sbus-accent-bright);
    border-bottom-color: var(--_sbus-accent-bright);
    font-weight: 600;
  }

  .sbus-tab-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  @media (pointer: coarse) {
    .sbus-btn,
    .sbus-btn-xs,
    .sbus-tab-btn,
    select {
      min-block-size: 32px;
      min-inline-size: 32px;
    }
  }

  .sbus-badge {
    font-family: var(--sbus-badge-font-family, var(--_sbus-font-mono, monospace));
    font-size: var(--sbus-badge-font-size, 9.5px);
    font-weight: var(--sbus-badge-font-weight, 500);
    color: var(--sbus-badge-color, var(--_sbus-text-muted));
    background: var(--sbus-badge-bg, var(--_sbus-bg-input));
    border: 1px solid var(--_sbus-border-subtle);
    border-radius: var(--sbus-badge-radius, 3px);
    padding: var(--sbus-badge-padding, 0 5px);
    text-transform: var(--sbus-badge-transform, uppercase);
    flex-shrink: 0;
  }

  .sbus-swatch {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    display: inline-block;
    flex-shrink: 0;
  }

  .sbus-check-row {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    margin-top: 4px;
  }

  .sbus-check-label {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 11px;
    color: var(--_sbus-text-secondary);
    cursor: pointer;
  }

  @supports not (accent-color: #e5964e) {
    input[type='range'] {
      -webkit-appearance: none;
      appearance: none;
      background: transparent;
    }

    input[type='range']::-webkit-slider-runnable-track {
      height: 6px;
      background: var(--_sbus-border-strong);
      border-radius: 3px;
    }

    input[type='range']::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: var(--_sbus-accent-bright);
      margin-top: -4px;
      cursor: pointer;
    }

    input[type='range']::-moz-range-track {
      height: 6px;
      background: var(--_sbus-border-strong);
      border-radius: 3px;
    }

    input[type='range']::-moz-range-thumb {
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: var(--_sbus-accent-bright);
      border: 0;
      cursor: pointer;
    }
  }
`;
