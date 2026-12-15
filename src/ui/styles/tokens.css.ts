// Copyright (C) 2026 WebSoundTools Contributors
// SPDX-License-Identifier: MIT

/** Shared Lit stylesheet declaring `--sbus-*` dark-theme CSS custom property design tokens. */

import { css } from 'lit';

/**
 * High-contrast dark Slate-950 design tokens (`--sbus-*`) tuned for low-light venue environments.
 *
 * Public `--sbus-*` custom properties are left unset on `:host` and read via private `--_sbus-*`
 * shadow aliases so consumer overrides set on `:root` or ancestor containers cascade cleanly
 * across nested Shadow DOM boundaries.
 */
export const sbusTokensCss = css`
  :host {
    color-scheme: dark;
    accent-color: var(--sbus-accent-bright, #38bdf8);

    --_sbus-bg-app: var(--sbus-bg-app, #060911);
    --_sbus-bg-panel: var(--sbus-bg-panel, #0b1120);
    --_sbus-bg-header: var(--sbus-bg-header, #0f172a);
    --_sbus-bg-elevated: var(--sbus-bg-elevated, #162033);
    --_sbus-bg-card: var(--sbus-bg-card, #080d19);
    --_sbus-bg-input: var(--sbus-bg-input, #090d16);
    --_sbus-border-subtle: var(--sbus-border-subtle, #1e293b);
    --_sbus-border-card: var(--sbus-border-card, #263554);
    --_sbus-border-strong: var(--sbus-border-strong, #334155);
    --_sbus-text-primary: var(--sbus-text-primary, #f8fafc);
    --_sbus-text-secondary: var(--sbus-text-secondary, #cbd5e1);
    --_sbus-text-muted: var(--sbus-text-muted, #94a3b8);
    --_sbus-accent: var(--sbus-accent, #0284c7);
    --_sbus-accent-hover: var(--sbus-accent-hover, #0369a1);
    --_sbus-accent-bright: var(--sbus-accent-bright, #38bdf8);
    --_sbus-success: var(--sbus-success, #10b981);
    --_sbus-warning: var(--sbus-warning, #f59e0b);
    --_sbus-danger: var(--sbus-danger, #ef4444);
    --_sbus-font-sans: var(
      --sbus-font-sans,
      system-ui,
      -apple-system,
      BlinkMacSystemFont,
      'Segoe UI',
      Roboto,
      Oxygen,
      Ubuntu,
      sans-serif
    );
    --_sbus-font-mono: var(
      --sbus-font-mono,
      ui-monospace,
      SFMono-Regular,
      Menlo,
      Monaco,
      Consolas,
      monospace
    );
    --_sbus-radius-sm: var(--sbus-radius-sm, 4px);
    --_sbus-radius-md: var(--sbus-radius-md, 6px);
    --_sbus-radius-lg: var(--sbus-radius-lg, 8px);
  }
`;
