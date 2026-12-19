// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

/** Black-box unit tests for `<sbus-connector-multi-picker>`. */

import { afterEach, describe, expect, it, vi } from 'vitest';
import '../define/sbus-connector-multi-picker.js';
import type { ConnectorTypeRecord } from '../interconnect/types.js';
import type { SbusConnectorMultiPicker } from './sbus-connector-multi-picker.js';

afterEach(() => {
  document.body.innerHTML = '';
});

function makeRecord(id: string, label: string, family: string): ConnectorTypeRecord {
  return {
    id,
    label,
    family,
    gender: 'male',
    matesWith: [],
    warnMatesWith: [],
    sortOrder: 1,
    isBuiltin: false,
  };
}

describe('sbus-connector-multi-picker', () => {
  it('clusters interleaved custom connector groups to align keyboard activeIndex 1:1 with DOM options', async () => {
    const el = document.createElement('sbus-connector-multi-picker') as SbusConnectorMultiPicker;
    el.connectorTypes = [
      makeRecord('xlr-1', 'XLR One', 'XLR'),
      makeRecord('phone-1', 'Phone One', 'Phone'),
      makeRecord('xlr-custom', 'XLR Custom Late', 'XLR'),
    ];
    document.body.appendChild(el);
    await el.updateComplete;

    const root = el.shadowRoot!;
    const input = root.querySelector<HTMLInputElement>('#sbus-conn-combo')!;
    const onChange = vi.fn();
    el.addEventListener('sbus-change', onChange);

    // Open dropdown, advance once to index 1 (must be 'xlr-custom' clustered under XLR, NOT 'phone-1')
    input.dispatchEvent(new FocusEvent('focus'));
    await el.updateComplete;

    const opts = [...root.querySelectorAll<HTMLElement>('[role="option"]')];
    expect(opts.map((o) => o.id)).toEqual([
      'sbus-conn-opt-0',
      'sbus-conn-opt-1',
      'sbus-conn-opt-2',
    ]);
    expect(opts[1]!.textContent).toContain('xlr-custom');

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await el.updateComplete;
    expect(input.getAttribute('aria-activedescendant')).toBe('sbus-conn-opt-1');
    expect(root.querySelector('#sbus-conn-opt-1')?.classList.contains('active')).toBe(true);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await el.updateComplete;

    expect(el.value).toEqual(['xlr-custom']);
    expect((onChange.mock.calls[0]?.[0] as CustomEvent).detail).toEqual({
      value: ['xlr-custom'],
    });
  });

  it('respects exclude-id, adds via click, and removes chips emitting sbus-change', async () => {
    const el = document.createElement('sbus-connector-multi-picker') as SbusConnectorMultiPicker;
    el.setAttribute('exclude-id', 'xlr-3m');
    el.value = ['xlr-3f'];
    document.body.appendChild(el);
    await el.updateComplete;

    const root = el.shadowRoot!;
    const input = root.querySelector<HTMLInputElement>('#sbus-conn-combo')!;
    const onChange = vi.fn();
    el.addEventListener('sbus-change', onChange);

    input.dispatchEvent(new FocusEvent('focus'));
    input.value = 'xlr-3';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await el.updateComplete;

    const optionTexts = [...root.querySelectorAll('[role="option"]')].map((o) => o.textContent);
    expect(optionTexts.some((t) => t?.includes('xlr-3m'))).toBe(false);
    expect(optionTexts.some((t) => t?.includes('xlr-3f'))).toBe(false);

    // Clear search and select xlr-5m
    input.value = 'xlr-5m';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await el.updateComplete;

    const opt = root.querySelector<HTMLElement>('[role="option"]')!;
    opt.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
    await el.updateComplete;

    expect(el.value).toEqual(['xlr-3f', 'xlr-5m']);
    expect((onChange.mock.calls[0]?.[0] as CustomEvent).detail).toEqual({
      value: ['xlr-3f', 'xlr-5m'],
    });

    // Remove first chip
    const removeBtn = root.querySelector<HTMLButtonElement>('button[aria-label="Remove xlr-3f"]')!;
    removeBtn.click();
    await el.updateComplete;

    expect(el.value).toEqual(['xlr-5m']);
    expect((onChange.mock.calls[1]?.[0] as CustomEvent).detail).toEqual({ value: ['xlr-5m'] });
  });

  it('closes open dropdown and disables input, toggle, and chip remove buttons when disabled', async () => {
    const el = document.createElement('sbus-connector-multi-picker') as SbusConnectorMultiPicker;
    el.value = ['xlr-3f'];
    document.body.appendChild(el);
    await el.updateComplete;

    const root = el.shadowRoot!;
    const input = root.querySelector<HTMLInputElement>('#sbus-conn-combo')!;
    input.dispatchEvent(new FocusEvent('focus'));
    await el.updateComplete;
    expect(input.getAttribute('aria-expanded')).toBe('true');

    el.disabled = true;
    await el.updateComplete;

    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.disabled).toBe(true);
    expect(
      root.querySelector<HTMLButtonElement>('button[aria-label="Toggle connectors"]')?.disabled,
    ).toBe(true);
    expect(
      root.querySelector<HTMLButtonElement>('button[aria-label="Remove xlr-3f"]')?.disabled,
    ).toBe(true);

    const onChange = vi.fn();
    el.addEventListener('sbus-change', onChange);
    root.querySelector<HTMLButtonElement>('button[aria-label="Remove xlr-3f"]')?.click();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await el.updateComplete;

    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(onChange).not.toHaveBeenCalled();
  });
});
