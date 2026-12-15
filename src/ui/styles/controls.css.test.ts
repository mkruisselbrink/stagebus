// Copyright (C) 2026 WebSoundTools Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { SBUS_SELECT_CHEVRON_DATA_URI, sbusControlsCss } from './controls.css.js';
import { sbusPanelsCss } from './panels.css.js';

describe('sbusControlsCss & sbusPanelsCss select styling', () => {
  it('applies appearance: none with inset SVG chevron and preserved background-image on select controls', () => {
    expect(SBUS_SELECT_CHEVRON_DATA_URI).toContain('data:image/svg+xml');
    const controlsCss = sbusControlsCss.toString();
    expect(controlsCss).toContain('appearance: none');
    expect(controlsCss).toContain(SBUS_SELECT_CHEVRON_DATA_URI);
    expect(controlsCss).toContain('padding-inline-end: 26px');

    const panelsCss = sbusPanelsCss.toString();
    expect(panelsCss).toContain('background-color: var(--_sbus-bg-input, #090d16)');
    expect(panelsCss).not.toMatch(/\.sbus-mini-field select\s*\{[^}]*\bbackground:/);
    expect(panelsCss).not.toMatch(/\.sbus-eq-card-top select\s*\{[^}]*\bbackground:/);
  });
});
