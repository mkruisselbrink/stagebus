// Copyright (C) 2026 WebSoundTools Contributors
// SPDX-License-Identifier: MIT

/** Shared Lit stylesheet declaring `--sbus-*` `light-dark()` CSS custom property design tokens. */

import { css } from 'lit';

/**
 * Dual-scheme (`light-dark()`) design tokens (`--sbus-*`) defaulting to dark Slate-950
 * for low-light FOH venue environments while allowing consumers to opt into `light dark`
 * or `light` via `--sbus-color-scheme`.
 *
 * Public `--sbus-*` custom properties are left unset on `:host` and read via private `--_sbus-*`
 * shadow aliases so consumer overrides set on `:root` or ancestor containers cascade cleanly
 * across nested Shadow DOM boundaries.
 */
export const sbusTokensCss = css`
  :host {
    color-scheme: dark;
    color-scheme: var(--sbus-color-scheme, dark);
    accent-color: var(--sbus-accent-bright, light-dark(#0284c7, #38bdf8));

    --_sbus-bg-app: var(--sbus-bg-app, light-dark(#f8fafc, #060911));
    --_sbus-bg-panel: var(--sbus-bg-panel, light-dark(#ffffff, #0b1120));
    --_sbus-bg-header: var(--sbus-bg-header, light-dark(#f1f5f9, #0f172a));
    --_sbus-bg-elevated: var(--sbus-bg-elevated, light-dark(#e2e8f0, #162033));
    --_sbus-bg-hover: var(--sbus-bg-hover, light-dark(#cbd5e1, #1e293b));
    --_sbus-bg-card: var(--sbus-bg-card, light-dark(#f8fafc, #080d19));
    --_sbus-bg-input: var(--sbus-bg-input, light-dark(#ffffff, #090d16));
    --_sbus-border-subtle: var(--sbus-border-subtle, light-dark(#cbd5e1, #1e293b));
    --_sbus-border-card: var(--sbus-border-card, light-dark(#cbd5e1, #263554));
    --_sbus-border-strong: var(--sbus-border-strong, light-dark(#94a3b8, #334155));
    --_sbus-text-primary: var(--sbus-text-primary, light-dark(#0f172a, #f8fafc));
    --_sbus-text-secondary: var(--sbus-text-secondary, light-dark(#334155, #cbd5e1));
    --_sbus-text-muted: var(--sbus-text-muted, light-dark(#475569, #94a3b8));
    --_sbus-text-on-accent: var(--sbus-text-on-accent, #ffffff);
    --_sbus-accent: var(--sbus-accent, light-dark(#0284c7, #0284c7));
    --_sbus-accent-hover: var(--sbus-accent-hover, light-dark(#0369a1, #0369a1));
    --_sbus-accent-bright: var(--sbus-accent-bright, light-dark(#0284c7, #38bdf8));
    --_sbus-accent-bg: var(--sbus-accent-bg, light-dark(#e0f2fe, rgba(2, 132, 199, 0.22)));
    --_sbus-info: var(--sbus-info, light-dark(#0369a1, #38bdf8));
    --_sbus-info-bg: var(--sbus-info-bg, light-dark(#e0f2fe, #0c2940));
    --_sbus-success: var(--sbus-success, light-dark(#15803d, #10b981));
    --_sbus-success-hover: var(--sbus-success-hover, light-dark(#166534, #047857));
    --_sbus-success-bg: var(--sbus-success-bg, light-dark(#dcfce7, #122c1d));
    --_sbus-warning: var(--sbus-warning, light-dark(#b45309, #f59e0b));
    --_sbus-warning-bg: var(--sbus-warning-bg, light-dark(#fef3c7, #33250d));
    --_sbus-danger: var(--sbus-danger, light-dark(#b91c1c, #ef4444));
    --_sbus-danger-text: var(--sbus-danger-text, light-dark(#b91c1c, #fca5a5));
    --_sbus-danger-bg: var(--sbus-danger-bg, light-dark(#fee2e2, rgba(239, 68, 68, 0.14)));
    --_sbus-danger-bg-hover: var(
      --sbus-danger-bg-hover,
      light-dark(#fecaca, rgba(239, 68, 68, 0.28))
    );
    --_sbus-danger-border: var(--sbus-danger-border, light-dark(#dc2626, rgba(239, 68, 68, 0.45)));
    --_sbus-shadow: var(
      --sbus-shadow,
      light-dark(0 1px 3px rgba(15, 23, 42, 0.08), 0 2px 8px rgba(0, 0, 0, 0.4))
    );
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
