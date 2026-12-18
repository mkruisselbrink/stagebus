// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SbusMultiComboboxBase } from './sbus-multi-combobox.js';

interface TestItem {
  readonly id: string;
  readonly name: string;
  readonly category: string;
}

class TestMultiCombobox extends SbusMultiComboboxBase<TestItem> {
  public items: readonly TestItem[] = [];

  protected override getCandidates(): readonly TestItem[] {
    const q = this.searchQuery.trim().toLowerCase();
    return this.items.filter(
      (item) => !this.value.includes(item.id) && (!q || item.name.toLowerCase().includes(q)),
    );
  }

  protected override getGroupName(item: TestItem): string {
    return item.category;
  }

  public get groupedSnapshot() {
    return this.getGroupedCandidates();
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
          .value=${this.searchQuery}
          ?disabled=${this.disabled}
          @focus=${() => this.openDropdown()}
          @input=${(e: Event) => {
            this.searchQuery = (e.target as HTMLInputElement).value;
            this.activeIndex = 0;
            this.scheduleReposition();
          }}
          @keydown=${(e: KeyboardEvent) =>
            this.handleComboboxKeyDown(e, {
              onAdd: (idx) => {
                const picked = candidates[idx];
                if (picked) this.emitValue([...this.value, picked.id]);
              },
              onBackspaceRemove: () => {
                this.emitValue(this.value.slice(0, -1));
              },
            })}
        />
      </div>
      <div class="sbus-combo-listbox ${this.open ? 'open' : ''}" role="listbox">
        ${candidates.map(
          (item, idx) => html`
            <div id="${this.optionIdPrefix}${idx}" role="option">${item.name}</div>
          `,
        )}
      </div>
    `;
  }
}

if (!customElements.get('test-sbus-multi-combobox')) {
  customElements.define('test-sbus-multi-combobox', TestMultiCombobox);
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('SbusMultiComboboxBase', () => {
  const sampleItems: readonly TestItem[] = [
    { id: 'ch1', name: 'Kick In', category: 'Drums' },
    { id: 'ch2', name: 'Snare Top', category: 'Drums' },
    { id: 'ch3', name: 'Lead Vox', category: 'Vocals' },
  ];

  it('groups unselected candidates, supports keyboard navigation/add/backspace, and emits sbus-change', async () => {
    const el = document.createElement('test-sbus-multi-combobox') as TestMultiCombobox;
    el.items = sampleItems;
    const onChange = vi.fn();
    el.addEventListener('sbus-change', onChange);
    document.body.appendChild(el);
    await el.updateComplete;

    expect(el.groupedSnapshot).toEqual([
      {
        group: 'Drums',
        items: [
          { id: 'ch1', name: 'Kick In', category: 'Drums' },
          { id: 'ch2', name: 'Snare Top', category: 'Drums' },
        ],
      },
      {
        group: 'Vocals',
        items: [{ id: 'ch3', name: 'Lead Vox', category: 'Vocals' }],
      },
    ]);

    const input = el.shadowRoot?.querySelector<HTMLInputElement>('input');
    input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await el.updateComplete;
    expect(el.isOpen).toBe(true);
    expect(el.currentActiveIndex).toBe(0);

    // Move to index 1 and press Enter
    input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await el.updateComplete;
    expect(el.currentActiveIndex).toBe(1);

    input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await el.updateComplete;
    expect(el.value).toEqual(['ch2']);
    expect((onChange.mock.calls[0]?.[0] as CustomEvent).detail).toEqual({ value: ['ch2'] });

    // Backspace when searchQuery is empty removes last selected item
    input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }));
    await el.updateComplete;
    expect(el.value).toEqual([]);

    // Escape closes dropdown
    input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await el.updateComplete;
    expect(el.isOpen).toBe(false);
  });

  it('does not open when disabled and ignores IME Enter', async () => {
    const el = document.createElement('test-sbus-multi-combobox') as TestMultiCombobox;
    el.items = sampleItems;
    el.disabled = true;
    document.body.appendChild(el);
    await el.updateComplete;

    const input = el.shadowRoot?.querySelector<HTMLInputElement>('input');
    input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await el.updateComplete;
    expect(el.isOpen).toBe(false);

    el.disabled = false;
    await el.updateComplete;
    input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await el.updateComplete;
    expect(el.isOpen).toBe(true);

    const imeEnter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true });
    Object.defineProperty(imeEnter, 'isComposing', { value: true });
    input?.dispatchEvent(imeEnter);
    await el.updateComplete;
    expect(el.value).toEqual([]);
  });
});
