// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

/** Black-box unit tests for `<sbus-port-list-editor>`. */

import { afterEach, describe, expect, it, vi } from 'vitest';
import '../define/sbus-port-list-editor.js';
import type { ModelPort } from '../interconnect/types.js';
import type { SbusConnectorPicker } from './sbus-connector-picker.js';
import type { SbusPortListEditor } from './sbus-port-list-editor.js';
import type { SbusSignalMultiPicker } from './sbus-signal-multi-picker.js';

afterEach(() => {
  document.body.innerHTML = '';
});

function buttonWithText(root: ShadowRoot, label: string): HTMLButtonElement | undefined {
  return [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
}

describe('sbus-port-list-editor', () => {
  it('renders collapsed read-only view and custom emptyText', async () => {
    const el = document.createElement('sbus-port-list-editor') as SbusPortListEditor;
    el.emptyText = 'No hardware ports configured.';
    document.body.appendChild(el);
    await el.updateComplete;

    expect(el.shadowRoot!.textContent).toContain('No hardware ports configured.');
    expect(buttonWithText(el.shadowRoot!, '+ Add Port')).toBeUndefined();

    el.ports = [
      {
        id: 'p1',
        direction: 'in',
        connector: 'xlr-3f',
        signal: 'audio-analog-mic-line',
        count: 4,
        label: 'Mic In',
        startNumber: 5,
      },
    ];
    await el.updateComplete;

    const text = el.shadowRoot!.textContent ?? '';
    expect(text).toContain('Input');
    expect(text).toContain('×4');
    expect(text).toContain('Mic In 5–8');
    expect(text).toContain('XLR 3-pin Female');
    expect(buttonWithText(el.shadowRoot!, '+ Add Port')).toBeUndefined();
    expect(el.shadowRoot!.querySelector('button[aria-label^="Edit "]')).toBeNull();
  });

  it('autofills signals from connector, previews channel bank, stops child sbus-change, and supports Add & Next', async () => {
    const el = document.createElement('sbus-port-list-editor') as SbusPortListEditor;
    el.editing = true;
    document.body.appendChild(el);
    await el.updateComplete;

    const leakedChildChange = vi.fn();
    const onPortsChange = vi.fn();
    el.addEventListener('sbus-change', leakedChildChange);
    el.addEventListener('sbus-ports-change', onPortsChange);

    const root = el.shadowRoot!;
    buttonWithText(root, '+ Add Port')!.click();
    await el.updateComplete;

    const connPicker = root.querySelector<SbusConnectorPicker>('sbus-connector-picker')!;
    const sigPicker = root.querySelector<SbusSignalMultiPicker>('sbus-signal-multi-picker')!;
    expect(sigPicker.disabled).toBe(true);

    // Pick combo jack -> autofills Mic/Line + Instrument
    connPicker.dispatchEvent(
      new CustomEvent('sbus-change', {
        detail: { value: 'xlr-combo-f' },
        bubbles: true,
        composed: true,
      }),
    );
    await el.updateComplete;

    expect(leakedChildChange).not.toHaveBeenCalled();
    expect(sigPicker.disabled).toBe(false);
    expect(sigPicker.value).toEqual(['audio-analog-mic-line', 'audio-analog-inst']);

    // Set Qty > 1, Start #, and Label -> verify bank preview
    const qtyInput = root.querySelector<HTMLInputElement>('#sbus-port-qty')!;
    qtyInput.value = '3';
    qtyInput.dispatchEvent(new Event('input', { bubbles: true }));
    await el.updateComplete;

    const startInput = root.querySelector<HTMLInputElement>('#sbus-port-start')!;
    startInput.value = '5';
    startInput.dispatchEvent(new Event('input', { bubbles: true }));

    const labelInput = root.querySelector<HTMLInputElement>('#sbus-port-label')!;
    labelInput.value = 'Aux';
    labelInput.dispatchEvent(new Event('input', { bubbles: true }));
    await el.updateComplete;

    expect(root.querySelector('.sbus-port-bank-preview')?.textContent).toContain(
      'Channels: Aux 5, Aux 6, Aux 7',
    );

    // Add & Next emits port and keeps editor open
    buttonWithText(root, 'Add & Next')!.click();
    await el.updateComplete;

    expect(onPortsChange).toHaveBeenCalledTimes(1);
    const addedPorts = (onPortsChange.mock.calls[0]?.[0] as CustomEvent<{ ports: ModelPort[] }>)
      .detail.ports;
    expect(addedPorts).toEqual([
      {
        direction: 'in',
        connector: 'xlr-combo-f',
        signal: 'audio-analog-mic-line',
        signals: ['audio-analog-mic-line', 'audio-analog-inst'],
        count: 3,
        label: 'Aux',
        startNumber: 5,
      },
    ]);
    expect(root.querySelector('.sbus-port-editor')).not.toBeNull();
  });

  it('preserves ModelPort.id and phantomPowerRequired on edit and supports Remove', async () => {
    const initial: ModelPort[] = [
      {
        id: 'stable-port-id',
        direction: 'in',
        connector: 'xlr-3f',
        signal: 'audio-analog-mic-line',
        count: 1,
        phantomPowerRequired: true,
        label: 'Vocal',
      },
      {
        id: 'second-port-id',
        direction: 'out',
        connector: 'xlr-3m',
        signal: 'audio-analog-mic-line',
        count: 1,
        label: 'Main Out',
      },
    ];
    const el = document.createElement('sbus-port-list-editor') as SbusPortListEditor;
    el.ports = initial;
    el.editing = true;
    document.body.appendChild(el);
    await el.updateComplete;

    const onPortsChange = vi.fn();
    el.addEventListener('sbus-ports-change', onPortsChange);
    const root = el.shadowRoot!;

    // Edit first port label and save
    root.querySelector<HTMLButtonElement>('button[aria-label="Edit Vocal port"]')!.click();
    await el.updateComplete;

    const labelInput = root.querySelector<HTMLInputElement>('#sbus-port-label')!;
    labelInput.value = 'Lead Vocal';
    labelInput.dispatchEvent(new Event('input', { bubbles: true }));
    await el.updateComplete;

    buttonWithText(root, 'Save Port')!.click();
    await el.updateComplete;

    const afterEdit = (onPortsChange.mock.calls[0]?.[0] as CustomEvent<{ ports: ModelPort[] }>)
      .detail.ports;
    expect(afterEdit[0]).toMatchObject({
      id: 'stable-port-id',
      phantomPowerRequired: true,
      label: 'Lead Vocal',
      connector: 'xlr-3f',
    });

    // Remove second port
    el.ports = afterEdit;
    await el.updateComplete;
    root.querySelector<HTMLButtonElement>('button[aria-label="Remove Main Out port"]')!.click();
    await el.updateComplete;

    const afterRemove = (onPortsChange.mock.calls[1]?.[0] as CustomEvent<{ ports: ModelPort[] }>)
      .detail.ports;
    expect(afterRemove).toHaveLength(1);
    expect(afterRemove[0]?.id).toBe('stable-port-id');
  });
});
