// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import '../define/sbus-knob.js';
import { type SbusKnob, knobNormToValue, valueToKnobNorm } from './sbus-knob.js';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('sbus-knob', () => {
  it('maps linear and logarithmic values cleanly between value and normalized [0, 1]', () => {
    expect(valueToKnobNorm(50, 0, 100, false)).toBeCloseTo(0.5);
    expect(knobNormToValue(0.5, 0, 100, 1, false)).toBe(50);

    // Log scale: geometric midpoint of 20..20000 Hz is ~632.46 Hz
    const midNorm = valueToKnobNorm(632.4555, 20, 20000, true);
    expect(midNorm).toBeCloseTo(0.5, 3);
    expect(knobNormToValue(0.5, 20, 20000, 1, true)).toBe(632);
  });

  it('supports keyboard arrows, Home/dblclick reset, and inline numeric editing', async () => {
    const knob = document.createElement('sbus-knob') as SbusKnob;
    knob.label = 'Gain';
    knob.min = -18;
    knob.max = 18;
    knob.step = 0.5;
    knob.value = 0;
    knob.defaultValue = 0;
    knob.bipolar = true;
    const onChange = vi.fn();
    knob.addEventListener('knob-change', onChange);
    document.body.appendChild(knob);
    await knob.updateComplete;

    const slider = knob.shadowRoot?.querySelector<HTMLElement>('.knob-hit');
    expect(slider?.getAttribute('role')).toBe('slider');

    slider?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    await knob.updateComplete;
    expect(knob.value).toBeGreaterThan(0);

    slider?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    await knob.updateComplete;
    expect(knob.value).toBe(0);

    // Inline edit
    knob.shadowRoot?.querySelector<HTMLElement>('.knob-val')?.click();
    await knob.updateComplete;
    const input = knob.shadowRoot?.querySelector<HTMLInputElement>('.knob-val-input');
    expect(input).not.toBeNull();
    if (input) {
      input.value = '6.5';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    }
    await knob.updateComplete;
    expect(knob.value).toBe(6.5);

    // Double-click resets to defaultValue
    slider?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await knob.updateComplete;
    expect(knob.value).toBe(0);
    expect(onChange).toHaveBeenCalled();
  });
});
