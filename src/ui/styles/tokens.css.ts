// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Shared Lit stylesheet and `:root` declarations for `--sbus-*` `light-dark()` design tokens. */

import { css, unsafeCSS } from 'lit';

/**
 * Single-source Anodized Graphite & Surgical Bronze design tokens (`--sbus-*`) using CSS `light-dark()`.
 *
 * - **Dark (Anodized Graphite):** Pure neutral-cool graphite surfaces with crisp step separation,
 *   lifted-graphite active states accented by `2px` muted bronze (`#d08c54`) indicator bars, and dark
 *   bronze-bordered primary keycaps (`#241e1a` / `#f2d3b6`)—zero solid orange blocks.
 * - **Light (Warehouse Architectural Paper):** Crisp cool paper (`#f4f5f6`) with pure `#ffffff`
 *   work surfaces, deep graphite ink primary CTAs (`#1f2329`), and muted bronze (`#a36535`) accents.
 */
const SBUS_ROOT_TOKEN_DECLARATIONS = `
  --sbus-bg-app: light-dark(#f4f5f6, #101114);
  --sbus-bg-panel: light-dark(#ffffff, #16181c);
  --sbus-bg-header: light-dark(#eceef1, #1c1f25);
  --sbus-bg-elevated: light-dark(#e4e7ec, #23272f);
  --sbus-bg-hover: light-dark(#d9dde4, #2c313b);
  --sbus-bg-card: light-dark(#f9fafb, #121418);
  --sbus-bg-input: light-dark(#ffffff, #0d0e11);
  --sbus-border-subtle: light-dark(#dcdfe4, #272b33);
  --sbus-border-card: light-dark(#cdd2da, #333844);
  --sbus-border-strong: light-dark(#a6adb8, #444b59);
  --sbus-control-border: light-dark(#8b93a1, #545c6c);
  --sbus-text-primary: light-dark(#15181c, #eef0f3);
  --sbus-text-secondary: light-dark(#3b414a, #c8cdd6);
  --sbus-text-muted: light-dark(#5f6773, #8a919e);
  --sbus-placeholder: light-dark(#6c7482, #7a8290);
  --sbus-text-on-accent: light-dark(#ffffff, #f2d3b6);
  --sbus-accent: light-dark(#1f2329, #241e1a);
  --sbus-accent-hover: light-dark(#111317, #302721);
  --sbus-accent-bright: light-dark(#a36535, #d08c54);
  --sbus-accent-bg: light-dark(#eef0f3, #272b35);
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
  --sbus-bevel-bottom: light-dark(rgba(21, 24, 28, 0.08), rgba(0, 0, 0, 0.4));
  --sbus-inset-shadow: light-dark(rgba(21, 24, 28, 0.06), rgba(0, 0, 0, 0.54));
  --sbus-shadow: light-dark(0 1px 2px rgba(21, 24, 28, 0.08), 0 2px 8px rgba(0, 0, 0, 0.45));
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
 * Dual-scheme (`light-dark()`) design tokens (`--sbus-*`) defaulting to Anodized Graphite &
 * Surgical Bronze dark mode for low-light venue environments while allowing consumers to
 * opt into `light dark` or `light` via `--sbus-color-scheme`.
 *
 * Public `--sbus-*` custom properties are left unset on `:host` and read via private `--_sbus-*`
 * shadow aliases so consumer overrides set on `:root` or ancestor containers cascade cleanly
 * across nested Shadow DOM boundaries.
 */
export const sbusTokensCss = css`
  :host {
    color-scheme: dark;
    color-scheme: var(--sbus-color-scheme, dark);
    accent-color: var(--sbus-accent-bright, light-dark(#a36535, #d08c54));

    --_sbus-bg-app: var(--sbus-bg-app, light-dark(#f4f5f6, #101114));
    --_sbus-bg-panel: var(--sbus-bg-panel, light-dark(#ffffff, #16181c));
    --_sbus-bg-header: var(--sbus-bg-header, light-dark(#eceef1, #1c1f25));
    --_sbus-bg-elevated: var(--sbus-bg-elevated, light-dark(#e4e7ec, #23272f));
    --_sbus-bg-hover: var(--sbus-bg-hover, light-dark(#d9dde4, #2c313b));
    --_sbus-bg-card: var(--sbus-bg-card, light-dark(#f9fafb, #121418));
    --_sbus-bg-input: var(--sbus-bg-input, light-dark(#ffffff, #0d0e11));
    --_sbus-border-subtle: var(--sbus-border-subtle, light-dark(#dcdfe4, #272b33));
    --_sbus-border-card: var(--sbus-border-card, light-dark(#cdd2da, #333844));
    --_sbus-border-strong: var(--sbus-border-strong, light-dark(#a6adb8, #444b59));
    --_sbus-control-border: var(--sbus-control-border, light-dark(#8b93a1, #545c6c));
    --_sbus-text-primary: var(--sbus-text-primary, light-dark(#15181c, #eef0f3));
    --_sbus-text-secondary: var(--sbus-text-secondary, light-dark(#3b414a, #c8cdd6));
    --_sbus-text-muted: var(--sbus-text-muted, light-dark(#5f6773, #8a919e));
    --_sbus-placeholder: var(--sbus-placeholder, light-dark(#6c7482, #7a8290));
    --_sbus-text-on-accent: var(--sbus-text-on-accent, light-dark(#ffffff, #f2d3b6));
    --_sbus-accent: var(--sbus-accent, light-dark(#1f2329, #241e1a));
    --_sbus-accent-hover: var(--sbus-accent-hover, light-dark(#111317, #302721));
    --_sbus-accent-bright: var(--sbus-accent-bright, light-dark(#a36535, #d08c54));
    --_sbus-accent-bg: var(--sbus-accent-bg, light-dark(#eef0f3, #272b35));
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
    --_sbus-danger-border: var(--sbus-danger-border, light-dark(#dc2626, rgba(229, 83, 75, 0.48)));
    --_sbus-bevel-top: var(
      --sbus-bevel-top,
      light-dark(rgba(255, 255, 255, 0.72), rgba(255, 255, 255, 0.06))
    );
    --_sbus-bevel-bottom: var(
      --sbus-bevel-bottom,
      light-dark(rgba(21, 24, 28, 0.08), rgba(0, 0, 0, 0.4))
    );
    --_sbus-inset-shadow: var(
      --sbus-inset-shadow,
      light-dark(rgba(21, 24, 28, 0.06), rgba(0, 0, 0, 0.54))
    );
    --_sbus-shadow: var(
      --sbus-shadow,
      light-dark(0 1px 2px rgba(21, 24, 28, 0.08), 0 2px 8px rgba(0, 0, 0, 0.45))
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

const SBUS_COMFORTABLE_DENSITY_DECLARATIONS = `
  --sbus-control-font-size: 0.88rem;
  --sbus-control-min-height: 36px;
  --sbus-control-padding: 0.45rem 0.65rem;
  --sbus-select-padding-start: 0.65rem;
  --sbus-input-border: var(--sbus-control-border, light-dark(#8b93a1, #545c6c));
  --sbus-input-shadow: none;
  --sbus-combo-input-padding: 0.5rem 2.3rem 0.5rem 0.7rem;
  --sbus-combo-option-padding: 6px 10px;
  --sbus-label-font-size: 0.82rem;
  --sbus-body-font-size: 0.86rem;
  --sbus-sub-font-size: 0.78rem;
  --sbus-btn-bg: var(--sbus-bg-panel, light-dark(#ffffff, #16181c));
  --sbus-btn-color: var(--sbus-text-primary, light-dark(#15181c, #eef0f3));
  --sbus-btn-border: var(--sbus-control-border, light-dark(#8b93a1, #545c6c));
  --sbus-btn-shadow: none;
  --sbus-btn-padding: 0.38rem 0.75rem;
  --sbus-btn-font-size: 0.85rem;
  --sbus-btn-min-height: 32px;
  --sbus-btn-sm-padding: 0.25rem 0.6rem;
  --sbus-btn-sm-font-size: 0.85rem;
  --sbus-btn-sm-min-height: 30px;
  --sbus-badge-font-family: inherit;
  --sbus-badge-font-size: 0.76rem;
  --sbus-badge-font-weight: 600;
  --sbus-badge-color: var(--sbus-text-primary, light-dark(#15181c, #eef0f3));
  --sbus-badge-bg: var(--sbus-bg-header, light-dark(#eceef1, #1c1f25));
  --sbus-badge-radius: 999px;
  --sbus-badge-padding: 0.15rem 0.55rem;
  --sbus-badge-transform: none;
  --sbus-token-box-padding: 0.22rem 2.1rem 0.22rem 0.45rem;
  --sbus-token-padding: 0.15rem 0.35rem 0.15rem 0.55rem;
  --sbus-token-font-size: 0.82rem;
  --sbus-chip-padding: 0.2rem 0.6rem;
  --sbus-editor-surface: var(--sbus-bg-header, light-dark(#eceef1, #1c1f25));
  --sbus-row-padding: 0.5rem 0.7rem;
  --sbus-editor-padding: 0.75rem 0.85rem;
`;

/**
 * Opt-in Light-DOM `:root` stylesheet elevating `stagebus/ui` and `stagebus/audio-ui`
 * form controls from compact FOH instrument density to comfortable desktop/tablet form
 * density (`36px` inputs, `0.88rem` controls, flat borders). Concatenate after
 * `SBUS_ROOT_TOKENS_CSS` in form-oriented apps such as StageManifest or WebStagePlot.
 */
export const SBUS_COMFORTABLE_DENSITY_CSS = `
:root {${SBUS_COMFORTABLE_DENSITY_DECLARATIONS}}
`;

/**
 * Opt-in Lit stylesheet (`:host`) applying comfortable desktop/tablet form density to a
 * Shadow-DOM app shell or scoped subtree (for example, a modal or form drawer inside an
 * otherwise compact FOH workspace).
 */
export const sbusComfortableDensityCss = css`
  :host {
    ${unsafeCSS(SBUS_COMFORTABLE_DENSITY_DECLARATIONS)}
  }
`;
