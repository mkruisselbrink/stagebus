// Copyright (C) 2026 WebSoundTools Contributors
// SPDX-License-Identifier: MIT

/** Shared Lit stylesheet for the unified single-row application topbar, WCO titlebar, and LCD readouts. */

import { css } from 'lit';
import { sbusPopoverCss } from './popover.css.js';

/**
 * Unified single-row (`40 px`) FOH Studio Header, PWA Window Controls Overlay (`env(titlebar-area-*)`)
 * safe-area & drag-region rules, `@container topbar` progressive compaction tiers, segmented pill groups,
 * split-action pills, recessed zero-jitter `.sbus-lcd` telemetry bezel, and anchored `[popover]` panels.
 */
export const sbusTopbarCss = css`
  .sbus-topbar {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    inline-size: 100%;
    min-inline-size: 0;
    padding-block-start: env(safe-area-inset-top, 0px);
    min-block-size: calc(40px + env(safe-area-inset-top, 0px));
    block-size: calc(40px + env(safe-area-inset-top, 0px));
    padding-inline-start: calc(env(safe-area-inset-left, 0px) + 10px);
    padding-inline-end: calc(env(safe-area-inset-right, 0px) + 10px);
    background: var(--_sbus-bg-panel);
    border-bottom: 1px solid var(--_sbus-border-subtle);
    overflow: hidden;
    flex-shrink: 0;
    z-index: 20;
    user-select: none;
  }

  /* Match OS titlebar height (>= 40px so 26px pills stay vertically centered with macOS traffic lights)
     & horizontal caption insets strictly when WCO is active (avoiding env(titlebar-area-width) === 0px
     collapse when WCO is toggled off in an installed PWA). */
  .sbus-topbar[data-wco-visible='true'] {
    padding-block-start: max(var(--sbus-wco-top, 0px), env(titlebar-area-y, 0px));
    min-block-size: max(
      40px,
      calc(
        max(var(--sbus-wco-height, 0px), env(titlebar-area-height, 0px)) +
          max(var(--sbus-wco-top, 0px), env(titlebar-area-y, 0px))
      )
    );
    block-size: max(
      40px,
      calc(
        max(var(--sbus-wco-height, 0px), env(titlebar-area-height, 0px)) +
          max(var(--sbus-wco-top, 0px), env(titlebar-area-y, 0px))
      )
    );
    padding-inline-start: calc(max(var(--sbus-wco-left, 0px), env(titlebar-area-x, 0px)) + 8px);
    padding-inline-end: calc(
      max(
          var(--sbus-wco-right, 0px),
          100% - env(titlebar-area-width, 100%) - env(titlebar-area-x, 0px)
        ) +
        8px
    );
  }

  @media (display-mode: window-controls-overlay) {
    .sbus-topbar:not([data-wco-visible='false']) {
      padding-block-start: max(var(--sbus-wco-top, 0px), env(titlebar-area-y, 0px));
      min-block-size: max(
        40px,
        calc(
          max(var(--sbus-wco-height, 0px), env(titlebar-area-height, 0px)) +
            max(var(--sbus-wco-top, 0px), env(titlebar-area-y, 0px))
        )
      );
      block-size: max(
        40px,
        calc(
          max(var(--sbus-wco-height, 0px), env(titlebar-area-height, 0px)) +
            max(var(--sbus-wco-top, 0px), env(titlebar-area-y, 0px))
        )
      );
      padding-inline-start: calc(max(var(--sbus-wco-left, 0px), env(titlebar-area-x, 0px)) + 8px);
      padding-inline-end: calc(
        max(
            var(--sbus-wco-right, 0px),
            100% - env(titlebar-area-width, 100%) - env(titlebar-area-x, 0px)
          ) +
          8px
      );
    }
  }

  /* Enable native OS window dragging across empty titlebar regions when WCO is active,
     disabling drag while any top-layer popover is open so outside clicks light-dismiss cleanly. */
  .sbus-topbar[data-wco-visible='true']:not(:has([popover]:popover-open)) {
    -webkit-app-region: drag;
    app-region: drag;
  }

  @media (display-mode: window-controls-overlay) {
    .sbus-topbar:not(:has([popover]:popover-open)) {
      -webkit-app-region: drag;
      app-region: drag;
    }
  }

  .sbus-topbar :is(button, select, input, a, label, [popover], .sbus-no-drag) {
    -webkit-app-region: no-drag;
    app-region: no-drag;
  }

  /* Inner size container measures true remaining width AFTER subtracting macOS/Windows WCO insets */
  .sbus-topbar-track {
    container: topbar / inline-size;
    display: flex;
    align-items: center;
    flex-wrap: nowrap;
    flex: 1 1 0%;
    inline-size: 100%;
    block-size: 100%;
    gap: 4px;
    min-inline-size: 0;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: none;
  }

  .sbus-topbar-track::-webkit-scrollbar {
    display: none;
  }

  .sbus-topbar-zone {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .sbus-topbar-spacer {
    flex: 1 1 12px;
    min-inline-size: 12px;
    block-size: 100%;
  }

  /* Border-drawn separator (forced-colors safe) */
  .sbus-tb-sep {
    inline-size: 0;
    block-size: 16px;
    border-inline-start: 1px solid var(--_sbus-border-subtle, #1e293b);
    margin-inline: 1px;
    flex-shrink: 0;
  }

  /* Window-aware app branding: rounded-square mark in Browser, no extra dot/icon in WCO,
     full wordmark when >= 1080px and cleanly hidden (never abbreviated) when narrower. */
  .sbus-brand {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 12.5px;
    font-weight: 600;
    letter-spacing: -0.01em;
    color: var(--_sbus-text-primary, #f8fafc);
    padding-inline-end: 2px;
    flex-shrink: 0;
  }

  .sbus-brand-mark {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .sbus-topbar[data-wco-visible='true'] .sbus-brand-mark {
    display: none;
  }

  @media (display-mode: window-controls-overlay) {
    .sbus-brand-mark {
      display: none;
    }
  }

  /* Segmented button group (styled strictly from [aria-pressed="true"]) */
  .sbus-segmented {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 2px;
    background: var(--_sbus-bg-input);
    border: 1px solid var(--_sbus-border-subtle);
    border-radius: var(--_sbus-radius-md, 4px);
    box-shadow: inset 0 1px 2px var(--_sbus-inset-shadow);
    min-block-size: 26px;
    flex-shrink: 0;
  }

  .sbus-seg-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    font: inherit;
    font-size: 11px;
    font-weight: 600;
    color: var(--_sbus-text-muted);
    background: transparent;
    border: 1px solid transparent;
    border-radius: var(--_sbus-radius-sm, 3px);
    padding: 2px 8px;
    min-block-size: 22px;
    min-inline-size: 24px;
    cursor: pointer;
    white-space: nowrap;
  }

  @media (hover: hover) {
    .sbus-seg-btn:hover:not(:disabled):not([aria-pressed='true']) {
      color: var(--_sbus-text-primary);
      background: var(--_sbus-bg-hover);
    }
  }

  .sbus-seg-btn[aria-pressed='true'] {
    background: var(--_sbus-bg-elevated);
    border-color: var(--_sbus-border-strong);
    color: var(--_sbus-accent-bright);
    box-shadow:
      inset 0 1px 0 var(--_sbus-bevel-top),
      0 1px 1px var(--_sbus-bevel-bottom);
  }

  .sbus-seg-btn[data-variant='show'][aria-pressed='true'] {
    background: var(--_sbus-success-bg);
    border-color: var(--_sbus-success);
    color: var(--_sbus-success);
  }

  .sbus-seg-btn:is(:disabled, [aria-disabled='true']) {
    opacity: 0.38;
    cursor: not-allowed;
  }

  /* Trigger pills & icon buttons */
  .sbus-tb-pill {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    font: inherit;
    font-size: 11px;
    font-weight: 500;
    color: var(--_sbus-text-secondary);
    background: var(--_sbus-bg-elevated);
    border: 1px solid var(--_sbus-border-card);
    border-radius: var(--_sbus-radius-md, 4px);
    box-shadow:
      inset 0 1px 0 var(--_sbus-bevel-top),
      0 1px 1px var(--_sbus-bevel-bottom);
    padding: 0 8px;
    block-size: 26px;
    min-block-size: 26px;
    min-inline-size: 26px;
    cursor: pointer;
    white-space: nowrap;
    text-decoration: none;
    flex-shrink: 0;
  }

  .sbus-tb-icon-btn {
    position: relative;
    padding: 0 6px;
  }

  .sbus-update-dot {
    position: absolute;
    top: 3px;
    right: 3px;
    inline-size: 6px;
    block-size: 6px;
    border-radius: 50%;
    background: var(--_sbus-accent-bright);
    box-shadow: 0 0 0 1.5px var(--_sbus-bg-elevated);
    pointer-events: none;
  }

  @media (hover: hover) {
    .sbus-tb-pill:hover:not(:disabled) {
      border-color: var(--_sbus-accent-bright);
      color: var(--_sbus-text-primary);
    }
  }

  .sbus-tb-pill:is([aria-pressed='true'], [aria-expanded='true']) {
    background: var(--_sbus-accent-bg);
    border-color: var(--_sbus-accent-bright);
    color: var(--_sbus-text-primary);
  }

  .sbus-tb-pill.sbus-tb-primary {
    background: var(--_sbus-accent);
    border-color: var(--_sbus-accent-bright);
    color: var(--_sbus-text-on-accent);
    font-weight: 600;
  }

  @media (hover: hover) {
    .sbus-tb-pill.sbus-tb-primary:hover:not(:disabled) {
      background: var(--_sbus-accent-hover);
    }
  }

  .sbus-tb-pill.sbus-tb-paused {
    background: var(--_sbus-danger);
    border-color: var(--_sbus-danger-border);
    color: var(--_sbus-text-on-accent);
  }

  .sbus-pill-k {
    color: var(--_sbus-text-muted);
    font-size: 10.5px;
    font-weight: 500;
  }

  .sbus-pill-val {
    color: var(--_sbus-text-primary);
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .sbus-dirty-dot {
    inline-size: 6px;
    block-size: 6px;
    border-radius: 50%;
    background: var(--_sbus-accent-bright);
    flex-shrink: 0;
  }

  /* Split-action pill (e.g. [Gen ON | Pink -12dB ▾] or [Bounce | Heatmap ▾]) */
  .sbus-split-pill {
    display: inline-flex;
    align-items: stretch;
    block-size: 26px;
    min-block-size: 26px;
    border-radius: var(--_sbus-radius-md, 4px);
    border: 1px solid var(--_sbus-border-card);
    background: var(--_sbus-bg-elevated);
    box-shadow:
      inset 0 1px 0 var(--_sbus-bevel-top),
      0 1px 1px var(--_sbus-bevel-bottom);
    overflow: hidden;
    flex-shrink: 0;
  }

  .sbus-split-pill > button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    font: inherit;
    font-size: 11px;
    font-weight: 500;
    color: var(--_sbus-text-secondary);
    background: transparent;
    border: 0;
    border-radius: 0;
    padding: 0 8px;
    min-inline-size: 24px;
    cursor: pointer;
    white-space: nowrap;
  }

  .sbus-split-pill > button + button {
    border-inline-start: 1px solid var(--_sbus-border-card);
  }

  @media (hover: hover) {
    .sbus-split-pill > button:hover:not(:disabled) {
      background: var(--_sbus-bg-hover);
      color: var(--_sbus-text-primary);
    }
  }

  .sbus-split-pill > button:disabled {
    opacity: 0.36;
    cursor: not-allowed;
  }

  .sbus-split-pill > button[aria-pressed='true'] {
    background: var(--_sbus-accent);
    color: var(--_sbus-text-on-accent);
    font-weight: 600;
  }

  .sbus-split-pill > button.sbus-tb-paused[aria-pressed='true'] {
    background: var(--_sbus-danger);
    color: var(--_sbus-text-on-accent);
  }

  .sbus-split-pill > button.sbus-tb-standby[aria-pressed='true'] {
    background: var(--_sbus-warning-bg);
    color: var(--_sbus-warning);
  }

  .sbus-split-pill > button[data-variant='gen'][aria-pressed='true'] {
    background: var(--_sbus-success-bg);
    color: var(--_sbus-success);
    font-weight: 600;
  }

  .sbus-split-pill > button[aria-expanded='true'] {
    background: var(--_sbus-accent-bg);
    color: var(--_sbus-text-primary);
  }

  /* Compact inline select styled identically to .sbus-tb-pill */
  .sbus-tb-select {
    block-size: 26px;
    min-block-size: 26px;
    background-color: var(--_sbus-bg-elevated);
    color: var(--_sbus-text-primary);
    border: 1px solid var(--_sbus-border-card);
    border-radius: var(--_sbus-radius-md, 4px);
    padding: 0 24px 0 8px;
    font-size: 11px;
    font-weight: 600;
    background-position: right 7px center;
  }

  /* Recessed Zero-Jitter FOH LCD Readout */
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

  ${sbusPopoverCss}

  /* Coarse touch pointer sizing (Tablet & Phone) — generous vertical height with compact inline padding */
  @media (pointer: coarse) {
    .sbus-topbar {
      min-block-size: max(
        calc(46px + env(safe-area-inset-top, 0px)),
        env(titlebar-area-height, 0px)
      );
      block-size: max(calc(46px + env(safe-area-inset-top, 0px)), env(titlebar-area-height, 0px));
    }

    .sbus-tb-pill,
    .sbus-split-pill,
    .sbus-tb-select,
    .sbus-segmented,
    .sbus-lcd {
      min-block-size: 36px;
      block-size: 36px;
    }

    .sbus-seg-btn {
      min-block-size: 30px;
      min-inline-size: 28px;
      padding: 2px 8px;
      font-size: 11.5px;
    }

    .sbus-split-pill > button {
      min-inline-size: 28px;
      padding: 0 8px;
      font-size: 11.5px;
    }

    .sbus-lcd-trigger {
      min-block-size: 28px;
      padding: 2px 6px;
      font-size: 11px;
    }
  }

  /* @container topbar Progressive Compaction Tiers (measured on .sbus-topbar-track AFTER WCO insets)
   * >= 1580px: Full Widescreen Studio Bar (all secondary KPIs + generator waveform/level summary)
   * 1380-1579px: 1440px Desktop Browser — keeps LAeq1m, LAeq15m, LC-LA, 1x/2x/3x & ? fully visible
   * 1220-1379px: 13"/14" MacBook WCO Titlebars (~1240-1320px track) — keeps brand, LAeq15m/Mean, 1x/2x/3x & ? with drag space
   * 1020-1219px: Compact Laptop / Tablet Landscape — hides wordmark & Undo/Redo buttons (Cmd+Z active)
   * 780-1019px: Narrow WCO / Tablet Split — iconifies secondary triggers
   * < 780px: Half-Screen WCO / Tablet Portrait — collapses 1x/2x/3x into [▾] preset menu
   */
  @container topbar (max-width: 1579px) {
    .sbus-hide-below-xlarge {
      display: none !important;
    }
  }

  @container topbar (max-width: 1379px) {
    .sbus-topbar-zone {
      gap: 5px;
    }
    .sbus-topbar-spacer {
      flex: 1 1 8px;
      min-inline-size: 8px;
    }
    .sbus-hide-below-full {
      display: none !important;
    }
  }

  @container topbar (max-width: 1219px) {
    .sbus-brand-name {
      display: none;
    }
    .sbus-hide-below-wide {
      display: none !important;
    }
  }

  @container topbar (max-width: 1019px) {
    .sbus-brand {
      display: none;
    }
    .sbus-hide-below-medium {
      display: none !important;
    }
    .sbus-topbar-zone {
      gap: 4px;
    }
    .sbus-topbar-spacer {
      flex: 1 1 4px;
      min-inline-size: 4px;
    }
    .sbus-seg-btn {
      padding: 2px 6px;
      min-inline-size: 26px;
    }
    .sbus-tb-pill {
      padding: 0 6px;
    }
    .sbus-lcd {
      gap: 5px;
      padding: 0 6px;
    }
  }

  @container topbar (max-width: 779px) {
    .sbus-seg-btn {
      padding: 2px 5px;
      min-inline-size: 24px;
    }
    .sbus-lcd-primary {
      inline-size: 8.4ch;
      font-size: 12px;
    }
    .sbus-lcd-badge {
      inline-size: 48px;
      font-size: 9px;
      padding: 1px 2px;
    }
  }

  @container topbar (max-width: 639px) {
    .sbus-hide-below-narrow {
      display: none !important;
    }
  }

  @container topbar (max-width: 479px) {
    .sbus-popover-row select {
      padding-inline-end: 28px;
    }
  }
`;
