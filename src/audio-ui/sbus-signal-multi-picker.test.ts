// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

/** Black-box unit tests for `<sbus-signal-multi-picker>`. */

import { afterEach, describe, expect, it, vi } from 'vitest';
import '../define/sbus-signal-multi-picker.js';
import type { SignalTypeRecord } from '../interconnect/types.js';
import type { SbusSignalMultiPicker } from './sbus-signal-multi-picker.js';

afterEach(() => {
  document.body.innerHTML = '';
});

function makeSignal(id: string, label: string, groupName: string): SignalTypeRecord {
  return { id, label, groupName, notes: '', sortOrder: 1, isBuiltin: false };
}

describe('sbus-signal-multi-picker', () => {
  it('clusters interleaved custom signal groups to align ArrowDown/Enter with DOM options', async () => {
    const el = document.createElement('sbus-signal-multi-picker') as SbusSignalMultiPicker;
    el.signalTypes = [
      makeSignal('sig-a1', 'Analog Mic', 'Audio'),
      makeSignal('sig-p1', 'AC Power', 'Power'),
      makeSignal('sig-a2', 'Analog Custom Late', 'Audio'),
    ];
    document.body.appendChild(el);
    await el.updateComplete;

    const root = el.shadowRoot!;
    const input = root.querySelector<HTMLInputElement>('#sbus-sig-token-input')!;
    const onChange = vi.fn();
    el.addEventListener('sbus-change', onChange);

    input.dispatchEvent(new FocusEvent('focus'));
    await el.updateComplete;

    const opts = [...root.querySelectorAll<HTMLElement>('[role="option"]')];
    expect(opts.map((o) => o.textContent?.trim())).toEqual([
      'Analog Mic',
      'Analog Custom Late',
      'AC Power',
    ]);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await el.updateComplete;
    expect(input.getAttribute('aria-activedescendant')).toBe('sbus-sig-opt-1');

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await el.updateComplete;

    expect(el.value).toEqual(['sig-a2']);
    expect((onChange.mock.calls[0]?.[0] as CustomEvent).detail).toEqual({ value: ['sig-a2'] });
  });

  it('adds tokens, removes via click and Backspace, and resolves labels from allSignalTypes', async () => {
    const el = document.createElement('sbus-signal-multi-picker') as SbusSignalMultiPicker;
    const extra = makeSignal('sig-extra', 'Extra Legacy Signal', 'Custom');
    el.allSignalTypes = [
      extra,
      makeSignal('sig-1', 'Signal One', 'Group A'),
      makeSignal('sig-2', 'Signal Two', 'Group A'),
    ];
    el.signalTypes = [
      makeSignal('sig-1', 'Signal One', 'Group A'),
      makeSignal('sig-2', 'Signal Two', 'Group A'),
    ];
    el.value = ['sig-extra'];
    document.body.appendChild(el);
    await el.updateComplete;

    const root = el.shadowRoot!;
    expect(root.querySelector('.sbus-token-label')?.textContent).toBe('Extra Legacy Signal');

    const input = root.querySelector<HTMLInputElement>('#sbus-sig-token-input')!;
    const onChange = vi.fn();
    el.addEventListener('sbus-change', onChange);

    // Add sig-1 via mousedown
    input.dispatchEvent(new FocusEvent('focus'));
    await el.updateComplete;
    root
      .querySelector<HTMLElement>('#sbus-sig-opt-0')!
      .dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
    await el.updateComplete;
    expect(el.value).toEqual(['sig-extra', 'sig-1']);

    // Backspace when searchQuery is empty removes last token
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }));
    await el.updateComplete;
    expect(el.value).toEqual(['sig-extra']);

    // Remove remaining token via × button
    root
      .querySelector<HTMLButtonElement>('button[aria-label="Remove Extra Legacy Signal"]')
      ?.click();
    await el.updateComplete;
    expect(el.value).toEqual([]);
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it('closes dropdown and disables controls/remove buttons when disabled', async () => {
    const el = document.createElement('sbus-signal-multi-picker') as SbusSignalMultiPicker;
    el.value = ['audio-analog-mic-line'];
    document.body.appendChild(el);
    await el.updateComplete;

    const root = el.shadowRoot!;
    const input = root.querySelector<HTMLInputElement>('#sbus-sig-token-input')!;
    input.dispatchEvent(new FocusEvent('focus'));
    await el.updateComplete;
    expect(input.getAttribute('aria-expanded')).toBe('true');

    el.disabled = true;
    await el.updateComplete;

    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.disabled).toBe(true);
    expect(root.querySelector('.sbus-token-remove')).toBeNull();
    expect(
      root.querySelector<HTMLButtonElement>('button[aria-label="Toggle Signal Types"]')?.disabled,
    ).toBe(true);
  });
});
