// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Shared Lit stylesheet for self-contained {@link LazyElementController.renderFallback} banners. */

import { css } from 'lit';

/**
 * Self-contained styles for `.sbus-lazy-fallback` alert banners and their Retry/Reload buttons,
 * using `--_sbus-*` / `--sbus-*` design tokens with concrete fallbacks so hosts without
 * `sbusControlsCss` render crisp fallback actions.
 */
export const sbusLazyFallbackCss = css`
  .sbus-lazy-fallback {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding: 10px 12px;
    border-radius: var(--_sbus-radius-md, var(--sbus-radius-md, 6px));
    border: 1px solid var(--_sbus-danger, var(--sbus-danger, #ef4444));
    background: var(--_sbus-danger-bg, var(--sbus-danger-bg, rgba(239, 68, 68, 0.12)));
    color: var(--_sbus-danger-text, var(--sbus-danger-text, #fecaca));
    font-size: 12px;
  }

  .sbus-lazy-fallback-actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .sbus-lazy-fallback .sbus-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    font: inherit;
    font-size: 11px;
    font-weight: 500;
    padding: 3px 8px;
    border-radius: var(--_sbus-radius-sm, var(--sbus-radius-sm, 3px));
    border: 1px solid var(--_sbus-border-strong, var(--sbus-border-strong, #444b59));
    background: var(--_sbus-bg-elevated, var(--sbus-bg-elevated, #23272f));
    color: var(--_sbus-text-secondary, var(--sbus-text-secondary, #c8cdd6));
    cursor: pointer;
    white-space: nowrap;
  }

  .sbus-lazy-fallback .sbus-btn-primary {
    border-color: var(--_sbus-accent-bright, var(--sbus-accent-bright, #d08c54));
    background: var(--_sbus-accent, var(--sbus-accent, #241e1a));
    color: var(--_sbus-text-on-accent, var(--sbus-text-on-accent, #f2d3b6));
  }

  .sbus-lazy-fallback .sbus-btn:focus-visible {
    outline: 2px solid var(--_sbus-accent-bright, var(--sbus-accent-bright, #d08c54));
    outline-offset: 2px;
  }
`;
