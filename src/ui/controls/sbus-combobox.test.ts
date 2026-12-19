// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { filterComboboxOptions, type ComboboxOption } from './combobox-filter.js';
import { SbusComboboxBase } from './sbus-combobox.js';
import { SbusMultiComboboxBase } from './sbus-multi-combobox.js';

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

class TestNavMultiCombobox extends SbusMultiComboboxBase<ComboboxOption> {
  public options: readonly ComboboxOption[] = [];

  protected override getCandidates(): readonly ComboboxOption[] {
    return this.options.filter((o) => !this.value.includes(o.id));
  }

  public get isOpen(): boolean {
    return this.open;
  }

  public get currentActiveIndex(): number {
    return this.activeIndex;
  }

  protected override render() {
    const candidates = this.getCandidates();
    return html`
      <div class="sbus-combo-control">
        <input
          type="text"
          class="sbus-combo-input"
          @keydown=${(e: KeyboardEvent) =>
            this.handleComboboxKeyDown(e, {
              onAdd: (idx) => {
                const picked = candidates[idx];
                if (picked) this.emitValue([...this.value, picked.id]);
              },
            })}
        />
      </div>
      <div class="sbus-combo-listbox ${this.open ? 'open' : ''}" role="listbox">
        ${candidates.map(
          (item, idx) =>
            html`<div id="${this.optionIdPrefix}${idx}" role="option">${item.label}</div>`,
        )}
      </div>
    `;
  }
}

if (!customElements.get('test-nav-multi-combobox')) {
  customElements.define('test-nav-multi-combobox', TestNavMultiCombobox);
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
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

  it('attaches zero document/window listeners while closed and detaches on close and disconnect', async () => {
    const docAdd = vi.spyOn(document, 'addEventListener');
    const docRemove = vi.spyOn(document, 'removeEventListener');
    const winAdd = vi.spyOn(window, 'addEventListener');
    const winRemove = vi.spyOn(window, 'removeEventListener');

    const el = document.createElement('test-sbus-combobox') as TestCombobox;
    el.options = sampleOptions;
    document.body.appendChild(el);
    await el.updateComplete;

    const countEvents = (spy: ReturnType<typeof vi.spyOn>, type: string) =>
      spy.mock.calls.filter((call) => call[0] === type).length;

    // Zero listeners attached while closed
    expect(countEvents(docAdd, 'pointerdown')).toBe(0);
    expect(countEvents(winAdd, 'resize')).toBe(0);
    expect(countEvents(winAdd, 'scroll')).toBe(0);

    // Opening attaches document pointerdown + window resize/scroll
    el.focusInput({ open: true });
    await el.updateComplete;
    expect(countEvents(docAdd, 'pointerdown')).toBe(1);
    expect(countEvents(winAdd, 'resize')).toBe(1);
    expect(countEvents(winAdd, 'scroll')).toBe(1);

    // Escape closes and detaches listeners
    const input = el.shadowRoot?.querySelector<HTMLInputElement>('#sbus-combo-input');
    input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await el.updateComplete;
    expect(countEvents(docRemove, 'pointerdown')).toBe(1);
    expect(countEvents(winRemove, 'resize')).toBe(1);
    expect(countEvents(winRemove, 'scroll')).toBe(1);

    // Opening again then disconnecting element while open detaches listeners cleanly
    el.focusInput({ open: true });
    await el.updateComplete;
    expect(countEvents(docAdd, 'pointerdown')).toBe(2);
    expect(countEvents(winAdd, 'resize')).toBe(2);
    expect(countEvents(winAdd, 'scroll')).toBe(2);

    el.remove();
    expect(countEvents(docRemove, 'pointerdown')).toBe(2);
    expect(countEvents(winRemove, 'resize')).toBe(2);
    expect(countEvents(winRemove, 'scroll')).toBe(2);
  });

  it('handles ArrowUp/ArrowDown/Escape(stopPropagation)/Tab/IME-Enter consistently on single and multi comboboxes', async () => {
    // 1) Single combobox
    const single = document.createElement('test-sbus-combobox') as TestCombobox;
    single.allowEmpty = false;
    single.options = sampleOptions;
    const singleParentEscape = vi.fn();
    document.body.addEventListener('keydown', singleParentEscape);
    document.body.appendChild(single);
    await single.updateComplete;

    const singleInput = single.shadowRoot?.querySelector<HTMLInputElement>('#sbus-combo-input');
    // ArrowUp when closed opens dropdown
    singleInput?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    await single.updateComplete;
    expect(singleInput?.getAttribute('aria-expanded')).toBe('true');

    // Escape closes and stops propagation
    singleInput?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
    await single.updateComplete;
    expect(singleInput?.getAttribute('aria-expanded')).toBe('false');
    expect(singleParentEscape).not.toHaveBeenCalled();

    // Tab closes dropdown
    single.focusInput({ open: true });
    await single.updateComplete;
    singleInput?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    await single.updateComplete;
    expect(singleInput?.getAttribute('aria-expanded')).toBe('false');

    document.body.removeEventListener('keydown', singleParentEscape);

    // 2) Multi combobox
    const multi = document.createElement('test-nav-multi-combobox') as TestNavMultiCombobox;
    multi.options = sampleOptions;
    const multiParentEscape = vi.fn();
    document.body.addEventListener('keydown', multiParentEscape);
    document.body.appendChild(multi);
    await multi.updateComplete;

    const multiInput = multi.shadowRoot?.querySelector<HTMLInputElement>('input');
    // ArrowUp opens
    multiInput?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    await multi.updateComplete;
    expect(multi.isOpen).toBe(true);
    expect(multi.currentActiveIndex).toBe(0);

    // ArrowUp wraps to last option; ArrowDown wraps back to 0
    multiInput?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    await multi.updateComplete;
    expect(multi.currentActiveIndex).toBe(2);
    multiInput?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await multi.updateComplete;
    expect(multi.currentActiveIndex).toBe(0);

    // keyCode 229 IME guard prevents Enter commit
    multiInput?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, bubbles: true }),
    );
    await multi.updateComplete;
    expect(multi.value).toEqual([]);

    // Escape closes and stops propagation
    multiInput?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
    await multi.updateComplete;
    expect(multi.isOpen).toBe(false);
    expect(multiParentEscape).not.toHaveBeenCalled();

    // Tab closes dropdown
    multiInput?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await multi.updateComplete;
    expect(multi.isOpen).toBe(true);
    multiInput?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    await multi.updateComplete;
    expect(multi.isOpen).toBe(false);

    document.body.removeEventListener('keydown', multiParentEscape);
  });

  it('attaches zero global listeners while closed on SbusMultiComboboxBase and detaches on close and disconnect', async () => {
    const docAdd = vi.spyOn(document, 'addEventListener');
    const docRemove = vi.spyOn(document, 'removeEventListener');
    const winAdd = vi.spyOn(window, 'addEventListener');
    const winRemove = vi.spyOn(window, 'removeEventListener');

    const countEvents = (spy: ReturnType<typeof vi.spyOn>, type: string) =>
      spy.mock.calls.filter((call) => call[0] === type).length;

    const multi = document.createElement('test-nav-multi-combobox') as TestNavMultiCombobox;
    multi.options = sampleOptions;
    document.body.appendChild(multi);
    await multi.updateComplete;

    expect(countEvents(docAdd, 'pointerdown')).toBe(0);
    expect(countEvents(winAdd, 'resize')).toBe(0);
    expect(countEvents(winAdd, 'scroll')).toBe(0);

    const multiInput = multi.shadowRoot?.querySelector<HTMLInputElement>('input');
    multiInput?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await multi.updateComplete;
    expect(countEvents(docAdd, 'pointerdown')).toBe(1);
    expect(countEvents(winAdd, 'resize')).toBe(1);
    expect(countEvents(winAdd, 'scroll')).toBe(1);

    multiInput?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await multi.updateComplete;
    expect(countEvents(docRemove, 'pointerdown')).toBe(1);
    expect(countEvents(winRemove, 'resize')).toBe(1);
    expect(countEvents(winRemove, 'scroll')).toBe(1);

    multiInput?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await multi.updateComplete;
    expect(countEvents(docAdd, 'pointerdown')).toBe(2);
    multi.remove();
    expect(countEvents(docRemove, 'pointerdown')).toBe(2);
    expect(countEvents(winRemove, 'resize')).toBe(2);
    expect(countEvents(winRemove, 'scroll')).toBe(2);
  });

  it('retains outside-click and resize listeners when moved in the DOM while open', async () => {
    const containerA = document.createElement('div');
    const containerB = document.createElement('div');
    document.body.append(containerA, containerB);

    const el = document.createElement('test-sbus-combobox') as TestCombobox;
    el.options = sampleOptions;
    containerA.appendChild(el);
    await el.updateComplete;

    const input = el.shadowRoot?.querySelector<HTMLInputElement>('#sbus-combo-input');
    el.focusInput({ open: true });
    await el.updateComplete;
    expect(input?.getAttribute('aria-expanded')).toBe('true');

    // Reparent while open (triggers disconnectedCallback -> connectedCallback -> hostConnected)
    const docAdd = vi.spyOn(document, 'addEventListener');
    const winAdd = vi.spyOn(window, 'addEventListener');
    containerB.appendChild(el);
    await el.updateComplete;
    expect(input?.getAttribute('aria-expanded')).toBe('true');
    expect(docAdd.mock.calls.some((call) => call[0] === 'pointerdown')).toBe(true);
    expect(winAdd.mock.calls.some((call) => call[0] === 'resize')).toBe(true);
    expect(winAdd.mock.calls.some((call) => call[0] === 'scroll')).toBe(true);

    // Window resize listener remains active and repositions the listbox
    const listbox = el.shadowRoot?.querySelector<HTMLElement>('.sbus-combo-listbox');
    expect(listbox).not.toBeNull();
    if (listbox) {
      listbox.style.top = '-999px';
    }
    window.dispatchEvent(new Event('resize'));
    expect(listbox?.style.top).not.toBe('-999px');

    // Outside pointerdown still dismisses the open combobox after DOM move
    containerA.dispatchEvent(new Event('pointerdown', { bubbles: true, composed: true }));
    await el.updateComplete;
    expect(input?.getAttribute('aria-expanded')).toBe('false');

    // Also verify remove() + re-append while open retains outside-click dismissal
    el.focusInput({ open: true });
    await el.updateComplete;
    expect(input?.getAttribute('aria-expanded')).toBe('true');
    el.remove();
    containerA.appendChild(el);
    await el.updateComplete;
    expect(input?.getAttribute('aria-expanded')).toBe('true');

    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true, composed: true }));
    await el.updateComplete;
    expect(input?.getAttribute('aria-expanded')).toBe('false');
  });
});
