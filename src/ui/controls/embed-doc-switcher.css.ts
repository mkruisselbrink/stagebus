// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Shared Lit stylesheet for the in-embed guest document switcher (`stagebus/ui/embed-doc-switcher`). */

import { css } from 'lit';
import { sbusPopoverCss } from '../styles/popover.css.js';

/**
 * Compact, theme-aware (`light-dark()`) styles for `renderSbusEmbedDocSwitcher`.
 * Customizable via `--sbus-doc-ctl-height`, `--sbus-doc-ctl-font-size`,
 * `--sbus-doc-title-max-width`, and `--sbus-doc-ctl-padding`.
 */
export const sbusEmbedDocSwitcherCss = css`
  ${sbusPopoverCss}

  .sbus-embed-doc-switcher {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    max-width: 100%;
    flex: 0 1 auto;
  }

  .sbus-embed-doc-btn {
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    font: inherit;
    font-size: var(--sbus-doc-ctl-font-size, 11px);
    font-weight: 500;
    color: var(--_sbus-text-secondary);
    background: var(--_sbus-bg-elevated);
    border: 1px solid var(--_sbus-border-card);
    border-radius: var(--_sbus-radius-md, 4px);
    box-shadow:
      inset 0 1px 0 var(--_sbus-bevel-top),
      0 1px 1px var(--_sbus-bevel-bottom);
    height: var(--sbus-doc-ctl-height, 26px);
    min-height: var(--sbus-doc-ctl-height, 26px);
    padding: var(--sbus-doc-ctl-padding, 0 8px);
    cursor: pointer;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .sbus-embed-doc-trigger {
    min-width: 0;
    max-width: 100%;
    flex: 0 1 auto;
  }

  .sbus-embed-doc-icon-btn {
    min-width: var(--sbus-doc-ctl-height, 26px);
    padding: 0 7px;
    font-weight: 700;
  }

  @media (hover: hover) {
    .sbus-embed-doc-btn:hover:not(:disabled) {
      border-color: var(--_sbus-accent-bright);
      color: var(--_sbus-text-primary);
    }
  }

  .sbus-embed-doc-btn:focus-visible {
    outline: 2px solid var(--_sbus-accent-bright);
    outline-offset: 2px;
  }

  .sbus-embed-doc-btn[aria-expanded='true'] {
    background: var(--_sbus-accent-bg);
    border-color: var(--_sbus-accent-bright);
    color: var(--_sbus-text-primary);
  }

  .sbus-embed-doc-label {
    color: var(--_sbus-text-primary);
    font-weight: 600;
    max-width: var(--sbus-doc-title-max-width, 160px);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }

  .sbus-embed-doc-caret {
    display: inline-flex;
    align-items: center;
    color: var(--_sbus-text-muted);
    flex-shrink: 0;
  }

  .sbus-embed-doc-dirty {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--_sbus-accent-bright);
    flex-shrink: 0;
  }

  .sbus-embed-doc-ro {
    display: inline-flex;
    align-items: center;
    font-size: 9.5px;
    font-weight: 600;
    color: var(--_sbus-info);
    background: var(--_sbus-info-bg);
    border: 1px solid color-mix(in srgb, var(--_sbus-info) 38%, transparent);
    border-radius: var(--_sbus-radius-sm, 3px);
    padding: 0 5px;
    line-height: 1.4;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .sbus-embed-doc-popover {
    min-inline-size: 210px;
    max-inline-size: min(300px, 92vw);
    padding: 8px;
  }

  .sbus-embed-doc-more-popover {
    min-inline-size: 184px;
  }

  [popover].sbus-embed-doc-popover[data-open] {
    display: block;
  }

  .sbus-embed-doc-list {
    display: flex;
    flex-direction: column;
    gap: 3px;
    max-block-size: min(50dvh, 320px);
    overflow-y: auto;
  }

  .sbus-embed-doc-empty {
    font-size: 11px;
    color: var(--_sbus-text-muted);
    padding: 4px 6px;
  }

  .sbus-embed-doc-item {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 7px;
    width: 100%;
    min-height: 30px;
    padding: 4px 8px;
    border: 1px solid transparent;
    border-radius: var(--_sbus-radius-sm, 3px);
    background: transparent;
    color: var(--_sbus-text-primary);
    font: inherit;
    font-size: 11.5px;
    font-weight: 500;
    text-align: left;
    cursor: pointer;
  }

  @media (hover: hover) {
    .sbus-embed-doc-item:hover:not(:disabled) {
      background: var(--_sbus-bg-hover);
      border-color: var(--_sbus-border-subtle);
    }
  }

  .sbus-embed-doc-item:focus-visible {
    outline: 2px solid var(--_sbus-accent-bright);
    outline-offset: -2px;
  }

  .sbus-embed-doc-item[data-active='true'] {
    background: var(--_sbus-accent-bg);
    border-color: var(--_sbus-border-strong);
    font-weight: 600;
  }

  .sbus-embed-doc-check {
    width: 12px;
    flex-shrink: 0;
    text-align: center;
    color: var(--_sbus-accent-bright);
    font-weight: 700;
  }

  .sbus-embed-doc-item-label {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .sbus-embed-doc-rev {
    flex-shrink: 0;
    font-family: var(--_sbus-font-mono);
    font-size: 10px;
    color: var(--_sbus-text-muted);
  }

  .sbus-embed-doc-item-danger {
    color: var(--_sbus-danger-text);
  }

  @media (hover: hover) {
    .sbus-embed-doc-item-danger:hover:not(:disabled) {
      background: var(--_sbus-danger-bg);
      border-color: var(--_sbus-danger-border);
    }
  }

  @media (pointer: coarse) {
    .sbus-embed-doc-item {
      min-height: 40px;
      font-size: 13px;
    }
  }
`;
