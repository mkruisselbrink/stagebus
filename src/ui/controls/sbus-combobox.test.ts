// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { SbusComboboxBase, type ComboboxOption } from './sbus-combobox.js';

class TestCombobox extends SbusComboboxBase {
  public options: readonly ComboboxOption[] = [];

  protected override getOptions(): readonly ComboboxOption[] {
    return this.options;
  }
}

if (!customElements.get('test-sbus-combobox')) {
  customElements.define('test-sbus-combobox', TestCombobox);
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('SbusComboboxBase', () => {
  const sampleOptions: readonly ComboboxOption[] = [
    { id: 'sm58', label: 'SM58', sublabel: 'Dynamic', group: 'Mics' },
    { id: 'b52', label: 'Beta 52A', sublabel: 'Kick', group: 'Mics' },
    { id: 'di-1', label: 'Radial J48', sublabel: 'Active DI', group: 'Direct Boxes' },
  ];

  it('filters grouped options, supports keyboard selection, and emits sbus-change', async () => {
    const el = document.createElement('test-sbus-combobox') as TestCombobox;
    el.label = 'Microphone';
    el.options = sampleOptions;
    const onChange = vi.fn();
    el.addEventListener('sbus-change', onChange);
    document.body.appendChild(el);
    await el.updateComplete;

    const input = el.shadowRoot?.querySelector<HTMLInputElement>('#sbus-combo-input');
    expect(input?.getAttribute('role')).toBe('combobox');

    input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await el.updateComplete;
    expect(el.shadowRoot?.querySelectorAll('.sbus-combo-group').length).toBe(2);

    // Filter to Radial
    if (input) {
      input.value = 'radial';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await el.updateComplete;
    const opts = el.shadowRoot?.querySelectorAll('.sbus-combo-option');
    expect(opts?.length).toBe(1);

    input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await el.updateComplete;
    expect(el.value).toBe('di-1');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect((onChange.mock.calls[0]?.[0] as CustomEvent).detail).toEqual({ value: 'di-1' });
  });

  it('emits sbus-create when creatable is enabled and query has no exact match', async () => {
    const el = document.createElement('test-sbus-combobox') as TestCombobox;
    el.options = sampleOptions;
    el.creatable = true;
    const onCreate = vi.fn();
    el.addEventListener('sbus-create', onCreate);
    document.body.appendChild(el);
    await el.updateComplete;

    const input = el.shadowRoot?.querySelector<HTMLInputElement>('#sbus-combo-input');
    if (input) {
      input.value = 'Neumann KMS 105';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('.sbus-combo-create')).not.toBeNull();

    input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await el.updateComplete;
    expect(onCreate).toHaveBeenCalledTimes(1);
    expect((onCreate.mock.calls[0]?.[0] as CustomEvent).detail).toEqual({
      name: 'Neumann KMS 105',
    });
  });
});
