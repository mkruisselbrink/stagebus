// Copyright (C) 2026 WebSoundTools Contributors
// SPDX-License-Identifier: MIT

/** Shared Lit stylesheet and `:root` declarations for `--sbus-*` `light-dark()` design tokens. */

import { css } from 'lit';

/**
 * Single-source High-Contrast MKR Copper design tokens (`--sbus-*`) using CSS `light-dark()`.
 *
 * - **Dark (FOH Studio Obsidian):** Matte neutral-warm obsidian & charcoal surfaces with wide
 *   step separation and high-contrast MKR Copper (`#e5964e` / `#c66f2b`) accents tuned for
 *   low-light venue tablets and consoles.
 * - **Light (Warehouse Architectural Paper):** Warm-neutral stone canvas (`#f2f0ec`) with pure
 *   `#ffffff` work surfaces and deep copper (`#a4541a`) accents tuned for bright warehouse desktops.
 */
const SBUS_ROOT_TOKEN_DECLARATIONS = `
  --sbus-bg-app: light-dark(#f2f0ec, #0c0c0d);
  --sbus-bg-panel: light-dark(#ffffff, #131315);
  --sbus-bg-header: light-dark(#eae7e1, #19191c);
  --sbus-bg-elevated: light-dark(#e3dfd8, #212125);
  --sbus-bg-hover: light-dark(#d8d3ca, #2a2a30);
  --sbus-bg-card: light-dark(#faf9f6, #101012);
  --sbus-bg-input: light-dark(#ffffff, #0a0a0b);
  --sbus-border-subtle: light-dark(#d8d3ca, #262529);
  --sbus-border-card: light-dark(#cbc5ba, #323136);
  --sbus-border-strong: light-dark(#9e978c, #444248);
  --sbus-control-border: light-dark(#878076, #525057);
  --sbus-text-primary: light-dark(#161514, #f4f1ec);
  --sbus-text-secondary: light-dark(#3b3834, #d4cfc8);
  --sbus-text-muted: light-dark(#5c564f, #9c958d);
  --sbus-placeholder: light-dark(#6b645c, #8c857d);
  --sbus-text-on-accent: light-dark(#ffffff, #0c0c0d);
  --sbus-accent: light-dark(#a4541a, #c66f2b);
  --sbus-accent-hover: light-dark(#8b4513, #b26122);
  --sbus-accent-bright: light-dark(#9a4e16, #e5964e);
  --sbus-accent-bg: light-dark(#f8ece2, rgba(229, 150, 78, 0.16));
  --sbus-info: light-dark(#0369a1, #64b5d9);
  --sbus-info-bg: light-dark(#e6f3f8, rgba(100, 181, 217, 0.14));
  --sbus-success: light-dark(#157a3c, #4cc382);
  --sbus-success-hover: light-dark(#116330, #3aa96c);
  --sbus-success-bg: light-dark(#e3f5ea, rgba(76, 195, 130, 0.14));
  --sbus-success-bg-hover: light-dark(#ccebd8, rgba(76, 195, 130, 0.24));
  --sbus-warning: light-dark(#a15c07, #f0b243);
  --sbus-warning-bg: light-dark(#fdf3dc, rgba(240, 178, 67, 0.15));
  --sbus-danger: light-dark(#b91c1c, #e5534b);
  --sbus-danger-hover: light-dark(#991b1b, #f0726b);
  --sbus-danger-text: light-dark(#b91c1c, #f79b96);
  --sbus-danger-bg: light-dark(#fce8e8, rgba(229, 83, 75, 0.14));
  --sbus-danger-bg-hover: light-dark(#f8d0d0, rgba(229, 83, 75, 0.26));
  --sbus-danger-border: light-dark(#dc2626, rgba(229, 83, 75, 0.48));
  --sbus-bevel-top: light-dark(rgba(255, 255, 255, 0.72), rgba(255, 255, 255, 0.06));
  --sbus-bevel-bottom: light-dark(rgba(22, 21, 20, 0.08), rgba(0, 0, 0, 0.38));
  --sbus-inset-shadow: light-dark(rgba(22, 21, 20, 0.06), rgba(0, 0, 0, 0.52));
  --sbus-shadow: light-dark(0 1px 2px rgba(22, 21, 20, 0.08), 0 2px 8px rgba(0, 0, 0, 0.45));
  --sbus-font-sans: 'IBM Plex Sans', 'Space Grotesk', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  --sbus-font-mono: 'IBM Plex Mono', 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  --sbus-radius-sm: 3px;
  --sbus-radius-md: 4px;
  --sbus-radius-lg: 6px;
`;

/**
 * Light-DOM `:root` stylesheet declaring the full `--sbus-*` token scale for apps that
 * render both Light DOM shells and Shadow DOM `stagebus` components.
 */
export const SBUS_ROOT_TOKENS_CSS = `
:root {
  color-scheme: var(--sbus-color-scheme, dark);
${SBUS_ROOT_TOKEN_DECLARATIONS}
}
`;

/**
 * Dual-scheme (`light-dark()`) design tokens (`--sbus-*`) defaulting to High-Contrast MKR Copper
 * dark obsidian for low-light FOH venue environments while allowing consumers to opt into
 * `light dark` or `light` via `--sbus-color-scheme`.
 *
 * Public `--sbus-*` custom properties are left unset on `:host` and read via private `--_sbus-*`
 * shadow aliases so consumer overrides set on `:root` or ancestor containers cascade cleanly
 * across nested Shadow DOM boundaries.
 */
export const sbusTokensCss = css`
  :host {
    color-scheme: dark;
    color-scheme: var(--sbus-color-scheme, dark);
    accent-color: var(--sbus-accent-bright, light-dark(#9a4e16, #e5964e));

    --_sbus-bg-app: var(--sbus-bg-app, light-dark(#f2f0ec, #0c0c0d));
    --_sbus-bg-panel: var(--sbus-bg-panel, light-dark(#ffffff, #131315));
    --_sbus-bg-header: var(--sbus-bg-header, light-dark(#eae7e1, #19191c));
    --_sbus-bg-elevated: var(--sbus-bg-elevated, light-dark(#e3dfd8, #212125));
    --_sbus-bg-hover: var(--sbus-bg-hover, light-dark(#d8d3ca, #2a2a30));
    --_sbus-bg-card: var(--sbus-bg-card, light-dark(#faf9f6, #101012));
    --_sbus-bg-input: var(--sbus-bg-input, light-dark(#ffffff, #0a0a0b));
    --_sbus-border-subtle: var(--sbus-border-subtle, light-dark(#d8d3ca, #262529));
    --_sbus-border-card: var(--sbus-border-card, light-dark(#cbc5ba, #323136));
    --_sbus-border-strong: var(--sbus-border-strong, light-dark(#9e978c, #444248));
    --_sbus-control-border: var(--sbus-control-border, light-dark(#878076, #525057));
    --_sbus-text-primary: var(--sbus-text-primary, light-dark(#161514, #f4f1ec));
    --_sbus-text-secondary: var(--sbus-text-secondary, light-dark(#3b3834, #d4cfc8));
    --_sbus-text-muted: var(--sbus-text-muted, light-dark(#5c564f, #9c958d));
    --_sbus-placeholder: var(--sbus-placeholder, light-dark(#6b645c, #8c857d));
    --_sbus-text-on-accent: var(--sbus-text-on-accent, light-dark(#ffffff, #0c0c0d));
    --_sbus-accent: var(--sbus-accent, light-dark(#a4541a, #c66f2b));
    --_sbus-accent-hover: var(--sbus-accent-hover, light-dark(#8b4513, #b26122));
    --_sbus-accent-bright: var(--sbus-accent-bright, light-dark(#9a4e16, #e5964e));
    --_sbus-accent-bg: var(--sbus-accent-bg, light-dark(#f8ece2, rgba(229, 150, 78, 0.16)));
    --_sbus-info: var(--sbus-info, light-dark(#0369a1, #64b5d9));
    --_sbus-info-bg: var(--sbus-info-bg, light-dark(#e6f3f8, rgba(100, 181, 217, 0.14)));
    --_sbus-success: var(--sbus-success, light-dark(#157a3c, #4cc382));
    --_sbus-success-hover: var(--sbus-success-hover, light-dark(#116330, #3aa96c));
    --_sbus-success-bg: var(--sbus-success-bg, light-dark(#e3f5ea, rgba(76, 195, 130, 0.14)));
    --_sbus-success-bg-hover: var(
      --sbus-success-bg-hover,
      light-dark(#ccebd8, rgba(76, 195, 130, 0.24))
    );
    --_sbus-warning: var(--sbus-warning, light-dark(#a15c07, #f0b243));
    --_sbus-warning-bg: var(--sbus-warning-bg, light-dark(#fdf3dc, rgba(240, 178, 67, 0.15)));
    --_sbus-danger: var(--sbus-danger, light-dark(#b91c1c, #e5534b));
    --_sbus-danger-hover: var(--sbus-danger-hover, light-dark(#991b1b, #f0726b));
    --_sbus-danger-text: var(--sbus-danger-text, light-dark(#b91c1c, #f79b96));
    --_sbus-danger-bg: var(--sbus-danger-bg, light-dark(#fce8e8, rgba(229, 83, 75, 0.14)));
    --_sbus-danger-bg-hover: var(
      --sbus-danger-bg-hover,
      light-dark(#f8d0d0, rgba(229, 83, 75, 0.26))
    );
    --_sbus-danger-border: var(
      --sbus-danger-border,
      light-dark(#dc2626, rgba(229, 83, 75, 0.48))
    );
    --_sbus-bevel-top: var(
      --sbus-bevel-top,
      light-dark(rgba(255, 255, 255, 0.72), rgba(255, 255, 255, 0.06))
    );
    --_sbus-bevel-bottom: var(
      --sbus-bevel-bottom,
      light-dark(rgba(22, 21, 20, 0.08), rgba(0, 0, 0, 0.38))
    );
    --_sbus-inset-shadow: var(
      --sbus-inset-shadow,
      light-dark(rgba(22, 21, 20, 0.06), rgba(0, 0, 0, 0.52))
    );
    --_sbus-shadow: var(
      --sbus-shadow,
      light-dark(0 1px 2px rgba(22, 21, 20, 0.08), 0 2px 8px rgba(0, 0, 0, 0.45))
    );
    --_sbus-font-sans: var(
      --sbus-font-sans,
      'IBM Plex Sans',
      'Space Grotesk',
      system-ui,
      -apple-system,
      BlinkMacSystemFont,
      'Segoe UI',
      Roboto,
      sans-serif
    );
    --_sbus-font-mono: var(
      --sbus-font-mono,
      'IBM Plex Mono',
      'JetBrains Mono',
      ui-monospace,
      SFMono-Regular,
      Menlo,
      Monaco,
      Consolas,
      monospace
    );
    --_sbus-radius-sm: var(--sbus-radius-sm, 3px);
    --_sbus-radius-md: var(--sbus-radius-md, 4px);
    --_sbus-radius-lg: var(--sbus-radius-lg, 6px);
  }
`;
