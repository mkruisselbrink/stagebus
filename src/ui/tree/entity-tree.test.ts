// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../define/sbus-entity-tree.js';
import type {
  EntitySelectEventDetail,
  EntityToggleEventDetail,
  SbusEntityTree,
} from './entity-tree.js';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('sbus-entity-tree', () => {
  it('renders selectable rows with checkbox/button toggles and dispatches entity-select and entity-toggle', async () => {
    const tree = document.createElement('sbus-entity-tree') as SbusEntityTree;
    tree.sectionTitle = 'Sources (2)';
    tree.sectionId = 'sources';
    tree.listTestId = 'source-list';
    tree.items = [
      {
        id: 'live-1',
        title: 'Stage Mic',
        selected: true,
        color: '#38bdf8',
        badge: 'measurement',
        testId: 'source-item-live-1',
        toggle: {
          kind: 'checkbox',
          active: true,
          ariaLabel: 'Toggle visibility for Stage Mic',
        },
      },
      {
        id: 'ps-1',
        title: 'Main L/R',
        selected: false,
        color: '#22c55e',
        badge: 'L/R',
        testId: 'tree-ps-1',
        toggle: {
          kind: 'button',
          active: false,
          activeLabel: 'On',
          inactiveLabel: 'Muted',
          dangerWhenInactive: true,
        },
      },
    ];

    const onSelect = vi.fn<(ev: CustomEvent<EntitySelectEventDetail>) => void>();
    const onToggle = vi.fn<(ev: CustomEvent<EntityToggleEventDetail>) => void>();
    tree.addEventListener('entity-select', onSelect as EventListener);
    tree.addEventListener('entity-toggle', onToggle as EventListener);

    document.body.appendChild(tree);
    await tree.updateComplete;

    const list = tree.shadowRoot?.querySelector('[data-testid="source-list"]');
    expect(list).not.toBeNull();
    const rows = tree.shadowRoot?.querySelectorAll('.sbus-tree-row');
    expect(rows?.length).toBe(2);

    const header = tree.shadowRoot?.querySelector<HTMLElement>('.sbus-tree-header');
    expect(header?.hasAttribute('hidden')).toBe(false);
    expect(header?.textContent).toContain('Sources (2)');

    // Clicking the row select button emits entity-select
    const selectButtons =
      tree.shadowRoot?.querySelectorAll<HTMLButtonElement>('.sbus-tree-row-select');
    expect(selectButtons?.[0]?.getAttribute('aria-pressed')).toBe('true');
    expect(selectButtons?.[1]?.getAttribute('aria-pressed')).toBe('false');
    selectButtons?.[1]?.click();
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0]?.[0].detail).toEqual({ id: 'ps-1', sectionId: 'sources' });

    // Toggling the checkbox emits entity-toggle with next checked state without firing entity-select
    const checkbox = tree.shadowRoot?.querySelector<HTMLInputElement>('input[type="checkbox"]');
    expect(checkbox?.checked).toBe(true);
    if (checkbox) {
      checkbox.checked = false;
      checkbox.dispatchEvent(new Event('change', { bubbles: true }));
    }
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle.mock.calls[0]?.[0].detail).toEqual({
      id: 'live-1',
      active: false,
      sectionId: 'sources',
    });
    expect(onSelect).toHaveBeenCalledTimes(1);

    // Toggling the button emits entity-toggle with negated active state
    const toggleBtn = tree.shadowRoot?.querySelector<HTMLButtonElement>('.sbus-tree-toggle-btn');
    expect(toggleBtn?.className).toContain('sbus-btn-danger');
    toggleBtn?.click();
    expect(onToggle).toHaveBeenCalledTimes(2);
    expect(onToggle.mock.calls[1]?.[0].detail).toEqual({
      id: 'ps-1',
      active: true,
      sectionId: 'sources',
    });
  });

  it('keeps header-actions slot visible when sectionTitle is omitted and hides header only when both are empty', async () => {
    const tree = document.createElement('sbus-entity-tree') as SbusEntityTree;
    tree.items = [{ id: 'a', title: 'Channel 1', selected: false }];
    document.body.appendChild(tree);
    await tree.updateComplete;

    const header = tree.shadowRoot?.querySelector<HTMLElement>('.sbus-tree-header');
    expect(header).not.toBeNull();
    expect(header?.hasAttribute('hidden')).toBe(true);

    // Slotting an action with empty sectionTitle reveals the header bar
    const actionBtn = document.createElement('button');
    actionBtn.slot = 'header-actions';
    actionBtn.textContent = '+ Add';
    tree.appendChild(actionBtn);
    await Promise.resolve();
    await tree.updateComplete;

    expect(header?.hasAttribute('hidden')).toBe(false);
    const slot = tree.shadowRoot?.querySelector<HTMLSlotElement>('slot[name="header-actions"]');
    expect(slot?.assignedElements().length).toBe(1);

    // Removing the slotted action hides the header again
    actionBtn.remove();
    await Promise.resolve();
    await tree.updateComplete;
    expect(header?.hasAttribute('hidden')).toBe(true);
  });

  it('renders multi-section mode and forwards section.id in events', async () => {
    const tree = document.createElement('sbus-entity-tree') as SbusEntityTree;
    tree.sections = [
      {
        id: 'group-a',
        title: 'Inputs',
        listTestId: 'list-a',
        items: [{ id: 'in-1', title: 'Kick', selected: false }],
      },
      {
        id: 'group-b',
        title: 'Outputs',
        listTestId: 'list-b',
        items: [{ id: 'out-1', title: 'Main', selected: true }],
      },
    ];
    const onSelect = vi.fn<(ev: CustomEvent<EntitySelectEventDetail>) => void>();
    tree.addEventListener('entity-select', onSelect as EventListener);
    document.body.appendChild(tree);
    await tree.updateComplete;

    expect(tree.shadowRoot?.querySelectorAll('.sbus-tree-section').length).toBe(2);
    tree.shadowRoot
      ?.querySelector<HTMLButtonElement>('[data-testid="list-b"] .sbus-tree-row-select')
      ?.click();
    expect(onSelect.mock.calls[0]?.[0].detail).toEqual({ id: 'out-1', sectionId: 'group-b' });
  });
});
