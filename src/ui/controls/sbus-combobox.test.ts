// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { SbusComboboxBase, filterComboboxOptions, type ComboboxOption } from './sbus-combobox.js';

class TestCombobox extends SbusComboboxBase {
  public options: readonly ComboboxOption[] = [];
  public customCreateFormatter?: (query: string) => string;

  protected override getOptions(): readonly ComboboxOption[] {
    return this.options;
  }

  protected override formatCreateLabel(query: string): string {
    return this.customCreateFormatter
      ? this.customCreateFormatter(query)
      : super.formatCreateLabel(query);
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

  it('ranks multi-token matches with exact/prefix/leaf priority via filterComboboxOptions', () => {
    const accounts: readonly ComboboxOption[] = [
      { id: '1', label: 'Expenses:Food:Coffee Shops' },
      { id: '2', label: 'Assets:Bank:Coffee Fund' },
      { id: '3', label: 'Expenses:Office:Coffee' },
      { id: '4', label: 'Coffee' },
      { id: '5', label: 'Liabilities:Card', searchText: 'coffee rewards' },
    ];

    const ranked = filterComboboxOptions(accounts, 'coffee');
    expect(ranked.map((o) => o.id)).toEqual(['4', '3', '1', '2', '5']);

    // Multi-token search matches across segments in any order
    const multi = filterComboboxOptions(accounts, 'food coffee');
    expect(multi.map((o) => o.id)).toEqual(['1']);
  });

  it('ignores IME composing Enter, supports test IDs, focusInput, formatCreateLabel, and commitOnDismiss', async () => {
    const el = document.createElement('test-sbus-combobox') as TestCombobox;
    el.options = sampleOptions;
    el.inputTestId = 'mic-input';
    el.optionTestIdPrefix = 'mic-opt';
    el.creatable = true;
    el.commitOnDismiss = true;
    el.customCreateFormatter = (q) => `Add new "${q}"`;
    const onChange = vi.fn();
    el.addEventListener('sbus-change', onChange);
    document.body.appendChild(el);
    await el.updateComplete;

    const input = el.shadowRoot?.querySelector<HTMLInputElement>('#sbus-combo-input');
    expect(input?.getAttribute('data-testid')).toBe('mic-input');
    expect(input?.getAttribute('data-selected-id')).toBe('');

    // focusInput() focuses without opening dropdown unless { open: true }
    el.focusInput();
    await el.updateComplete;
    expect(input?.getAttribute('aria-expanded')).toBe('false');

    el.focusInput({ open: true });
    await el.updateComplete;
    expect(input?.getAttribute('aria-expanded')).toBe('true');
    expect(el.shadowRoot?.querySelector('[data-testid="mic-opt-sm58"]')).not.toBeNull();

    // IME composition Enter must not commit
    if (input) {
      input.value = 'radial';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('.sbus-combo-create')?.textContent).toContain(
      'Add new "radial"',
    );

    const imeEvent = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true });
    Object.defineProperty(imeEvent, 'isComposing', { value: true });
    input?.dispatchEvent(imeEvent);
    await el.updateComplete;
    expect(el.value).toBe('');
    expect(onChange).not.toHaveBeenCalled();

    // Blurring outside with commitOnDismiss=true commits active filtered option
    input?.dispatchEvent(new FocusEvent('blur', { relatedTarget: null }));
    await el.updateComplete;
    expect(el.value).toBe('di-1');
    expect(input?.getAttribute('data-selected-id')).toBe('di-1');
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
