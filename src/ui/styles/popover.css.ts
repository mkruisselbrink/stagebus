// Copyright (C) 2026 WebSoundTools Contributors
// SPDX-License-Identifier: MIT

/** Shared Lit stylesheet for anchored top-layer popovers and mobile bottom-sheet layouts. */

import { css } from 'lit';

/**
 * Anchored top-layer `[popover]` panels with CSS Anchor Positioning (`@supports (position-area: block-end)`),
 * JS fixed-viewport fallback on desktop, bottom-sheet presentation on narrow handheld viewports (`< 680 px`),
 * and iOS Safari zoom-safe (`16 px`) coarse-pointer form controls.
 */
export const sbusPopoverCss = css`
  .sbus-popover {
    background: var(--_sbus-bg-header);
    color: var(--_sbus-text-primary);
    border: 1px solid var(--_sbus-border-strong);
    border-radius: var(--_sbus-radius-lg, 6px);
    padding: 10px 12px;
    min-inline-size: 240px;
    max-inline-size: min(340px, 94vw);
    box-shadow: 0 16px 38px rgba(0, 0, 0, 0.72);
    font-size: 11.5px;
  }

  @media (min-width: 680px) {
    @supports (position-area: block-end) {
      .sbus-popover {
        inset: auto;
        margin: 0;
        margin-block: 5px;
        position-area: block-end span-inline-end;
        position-try-fallbacks:
          flip-block,
          flip-inline,
          flip-block flip-inline;
      }
    }

    @supports not (position-area: block-end) {
      .sbus-popover {
        position: fixed;
        inset: auto;
        margin: 0;
      }
    }
  }

  /* Bottom-sheet popover presentation on narrow handheld viewports (< 680px) */
  @media (max-width: 679px) {
    .sbus-popover {
      position: fixed;
      inset: auto 0 0 0;
      inline-size: auto;
      min-inline-size: 0;
      max-inline-size: none;
      max-block-size: min(82dvh, 540px);
      overflow-y: auto;
      margin: 0;
      padding: 14px max(14px, env(safe-area-inset-right, 0px))
        calc(14px + env(safe-area-inset-bottom, 0px)) max(14px, env(safe-area-inset-left, 0px));
      border-radius: 14px 14px 0 0;
      border-bottom: none;
      font-size: 13px;
    }

    .sbus-popover::backdrop {
      background: rgba(12, 12, 13, 0.62);
    }

    @media (display-mode: standalone) and (pointer: coarse) {
      .sbus-popover {
        padding-block-end: max(24px, env(safe-area-inset-bottom, 0px));
      }
    }
  }

  .sbus-popover-title {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--_sbus-text-muted);
    margin-bottom: 8px;
  }

  .sbus-popover-grid {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .sbus-popover-row {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .sbus-popover-row > label,
  .sbus-popover-label {
    font-size: 10.5px;
    color: var(--_sbus-text-secondary);
    font-weight: 500;
  }

  .sbus-popover-row select,
  .sbus-popover-row input[type='number'],
  .sbus-popover-row input[type='text'] {
    inline-size: 100%;
    background-color: var(--_sbus-bg-input);
    color: var(--_sbus-text-primary);
    border: 1px solid var(--_sbus-border-strong);
    border-radius: var(--_sbus-radius-sm, 3px);
    box-shadow: inset 0 1px 2px var(--_sbus-inset-shadow);
    padding: 4px 8px;
    font-size: 11.5px;
  }

  .sbus-popover-row select {
    padding-inline-end: 26px;
  }

  .sbus-popover-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
    padding-top: 8px;
    border-top: 1px solid var(--_sbus-border-subtle);
  }

  @media (pointer: coarse) {
    .sbus-popover-row select,
    .sbus-popover-row input[type='number'],
    .sbus-popover-row input[type='text'] {
      min-block-size: 38px;
      padding: 6px 10px;
    }
  }

  /* Prevent iOS/iPadOS Safari auto-zoom when focusing form controls on touch screens */
  @media (pointer: coarse) and (max-width: 1024px) {
    .sbus-popover-row select,
    .sbus-popover-row input[type='number'],
    .sbus-popover-row input[type='text'] {
      font-size: 16px;
    }
  }
`;
