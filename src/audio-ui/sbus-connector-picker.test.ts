// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

/** Black-box unit tests for `<sbus-connector-picker>`. */

import { afterEach, describe, expect, it, vi } from 'vitest';
import '../define/sbus-connector-picker.js';
import type { SbusConnectorPicker } from './sbus-connector-picker.js';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('sbus-connector-picker', () => {
  it('filters connector options and emits sbus-change with { value } on selection', async () => {
    const el = document.createElement('sbus-connector-picker') as SbusConnectorPicker;
    el.label = 'Input Connector';
    document.body.appendChild(el);
    await el.updateComplete;

    const root = el.shadowRoot!;
    const input = root.querySelector<HTMLInputElement>('#sbus-combo-input')!;
    const onChange = vi.fn();
    el.addEventListener('sbus-change', onChange);

    // Open and filter for EtherCON
    input.dispatchEvent(new FocusEvent('focus'));
    input.value = 'EtherCON';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await el.updateComplete;

    const options = [...root.querySelectorAll<HTMLElement>('[role="option"]')];
    expect(options.length).toBeGreaterThanOrEqual(2);
    expect(options.every((o) => o.textContent?.includes('EtherCON'))).toBe(true);

    // Select first filtered option (ethercon-m)
    options[0]!.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
    await el.updateComplete;

    expect(el.value).toBe('ethercon-m');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect((onChange.mock.calls[0]?.[0] as CustomEvent).detail).toEqual({ value: 'ethercon-m' });

    // Clear button emits { value: null } when allowEmpty is true
    const clearBtn = root.querySelector<HTMLButtonElement>('.sbus-combo-clear-btn')!;
    clearBtn.click();
    await el.updateComplete;

    expect(el.value).toBe('');
    expect(onChange).toHaveBeenCalledTimes(2);
    expect((onChange.mock.calls[1]?.[0] as CustomEvent).detail).toEqual({ value: null });
  });

  it('supports keyboard ArrowDown/Enter selection and custom connectorTypes', async () => {
    const el = document.createElement('sbus-connector-picker') as SbusConnectorPicker;
    el.allowEmpty = false;
    el.connectorTypes = [
      {
        id: 'conn-a',
        label: 'Alpha Plug',
        family: 'Alpha',
        gender: 'male',
        matesWith: [],
        warnMatesWith: [],
        sortOrder: 1,
        isBuiltin: false,
      },
      {
        id: 'conn-b',
        label: 'Beta Jack',
        family: 'Beta',
        gender: 'female',
        matesWith: [],
        warnMatesWith: [],
        sortOrder: 2,
        isBuiltin: false,
      },
    ];
    document.body.appendChild(el);
    await el.updateComplete;

    const root = el.shadowRoot!;
    const input = root.querySelector<HTMLInputElement>('#sbus-combo-input')!;
    const onChange = vi.fn();
    el.addEventListener('sbus-change', onChange);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await el.updateComplete;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await el.updateComplete;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await el.updateComplete;

    expect(el.value).toBe('conn-b');
    expect((onChange.mock.calls[0]?.[0] as CustomEvent).detail).toEqual({ value: 'conn-b' });
  });
});
