// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Shared Lit stylesheet for PWA Window Controls Overlay (WCO) safe-area and drag-region rules. */

import { css } from 'lit';

/**
 * Window Controls Overlay (`env(titlebar-area-*)` and `--sbus-wco-*`) safe-area insets,
 * native window drag regions, interactive `.sbus-no-drag` exclusions, and WCO brand mark rules.
 */
export const sbusWcoCss = css`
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

  .sbus-topbar[data-wco-visible='true'] .sbus-brand-mark {
    display: none;
  }

  @media (display-mode: window-controls-overlay) {
    .sbus-brand-mark {
      display: none;
    }
  }
`;
