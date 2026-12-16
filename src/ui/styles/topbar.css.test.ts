// Copyright (C) 2026 WebSoundTools Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { sbusTopbarCss } from './topbar.css.js';

describe('sbusTopbarCss WCO, container queries & zero-jitter rules', () => {
  it('defines WCO env(titlebar-area-*) insets, @container topbar tiers, and @supports-gated popover anchoring', () => {
    const cssText = sbusTopbarCss.toString();
    expect(cssText).toContain('env(titlebar-area-x, 0px)');
    expect(cssText).toContain('env(titlebar-area-width, 100%)');
    expect(cssText).toContain('env(titlebar-area-height, 0px)');
    expect(cssText).toContain('--sbus-wco-left');
    expect(cssText).toContain('--sbus-wco-right');
    expect(cssText).toContain('app-region: drag');
    expect(cssText).toContain('app-region: no-drag');
    expect(cssText).toContain('container: topbar / inline-size');
    expect(cssText).toContain('@container topbar (max-width: 1579px)');
    expect(cssText).toContain('@container topbar (max-width: 1379px)');
    expect(cssText).toContain('@container topbar (max-width: 1019px)');
    expect(cssText).toContain('@supports (position-area: block-end)');
    expect(cssText).toContain('env(safe-area-inset-bottom, 0px)');
    expect(cssText).toContain('@media (display-mode: standalone) and (pointer: coarse)');
    expect(cssText).toContain('padding-block-end: max(24px, env(safe-area-inset-bottom, 0px))');
    expect(cssText).toContain('font-size: 16px');
    expect(cssText).toContain('font-variant-numeric: tabular-nums');
    expect(cssText).toContain("aria-pressed='true'");
  });
});
