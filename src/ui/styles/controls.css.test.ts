// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { SBUS_SELECT_CHEVRON_DATA_URI, sbusControlsCss } from './controls.css.js';
import { sbusPanelsCss } from './panels.css.js';
import {
  SBUS_COMFORTABLE_DENSITY_CSS,
  SBUS_ROOT_TOKENS_CSS,
  sbusComfortableDensityCss,
  sbusTokensCss,
} from './tokens.css.js';

describe('sbusControlsCss & sbusPanelsCss select styling', () => {
  it('applies appearance: none with inset SVG chevron and preserved background-image on select controls', () => {
    expect(SBUS_SELECT_CHEVRON_DATA_URI).toContain('data:image/svg+xml');
    const controlsCss = sbusControlsCss.toString();
    expect(controlsCss).toContain('appearance: none');
    expect(controlsCss).toContain(":where(select, input[type='text'], input[type='number'])");
    expect(controlsCss).toContain(SBUS_SELECT_CHEVRON_DATA_URI);
    expect(controlsCss).toContain('padding-inline-end: 26px');
    expect(controlsCss).toContain('.sbus-tabs');
    expect(controlsCss).toContain(".sbus-tab-btn[aria-selected='true']");

    expect(controlsCss).toContain('.sbus-tree-toggle-btn');

    const tokensCss = sbusTokensCss.toString();
    expect(tokensCss).toContain('color-scheme: var(--sbus-color-scheme, dark)');
    expect(tokensCss).toContain('light-dark(');
    expect(SBUS_ROOT_TOKENS_CSS).toContain('--sbus-accent-bright');
    expect(SBUS_ROOT_TOKENS_CSS).not.toContain('--sbus-control-min-height');
    expect(SBUS_COMFORTABLE_DENSITY_CSS).toContain('--sbus-control-min-height: 36px');
    expect(SBUS_COMFORTABLE_DENSITY_CSS).toContain('var(--sbus-control-border');
    expect(sbusComfortableDensityCss.toString()).toContain(':host');
    expect(sbusComfortableDensityCss.toString()).toContain('--sbus-control-min-height: 36px');

    const panelsCss = sbusPanelsCss.toString();
    expect(panelsCss).toContain('background-color: var(--_sbus-bg-input)');
    expect(panelsCss).not.toMatch(/\.sbus-mini-field select\s*\{[^}]*\bbackground:/);
    expect(panelsCss).not.toMatch(/\.sbus-eq-card-top select\s*\{[^}]*\bbackground:/);
  });
});
