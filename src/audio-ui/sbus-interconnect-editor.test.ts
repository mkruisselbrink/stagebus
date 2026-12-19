// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

/** Black-box unit tests for `<sbus-interconnect-editor>` and transitive registration. */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineSbusInterconnectEditor } from '../define/sbus-interconnect-editor.js';
import type { InterconnectSpec } from '../interconnect/types.js';
import type { SbusConnectorPicker } from './sbus-connector-picker.js';
import type { SbusInterconnectEditor } from './sbus-interconnect-editor.js';
import type { SbusSignalMultiPicker } from './sbus-signal-multi-picker.js';

afterEach(() => {
  document.body.innerHTML = '';
});

function buttonWithText(root: ShadowRoot, label: string): HTMLButtonElement | undefined {
  return [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
}

describe('sbus-interconnect-editor', () => {
  it('transitively registers sbus-interconnect-editor and child pickers', () => {
    expect(customElements.get('sbus-interconnect-editor')).toBeDefined();
    expect(customElements.get('sbus-connector-picker')).toBeDefined();
    expect(customElements.get('sbus-signal-multi-picker')).toBeDefined();
    expect(() => defineSbusInterconnectEditor()).not.toThrow();
  });

  it('auto-mirrors End B and derives signals from starter End A without leaking child sbus-change', async () => {
    const el = document.createElement('sbus-interconnect-editor') as SbusInterconnectEditor;
    document.body.appendChild(el);
    await el.updateComplete;

    const events: CustomEvent[] = [];
    el.addEventListener('sbus-change', (e) => events.push(e as CustomEvent));

    const root = el.shadowRoot!;
    const starterPicker = root.querySelector<SbusConnectorPicker>(
      '.sbus-ic-starter-row sbus-connector-picker',
    )!;
    starterPicker.dispatchEvent(
      new CustomEvent('sbus-change', {
        detail: { value: 'xlr-3f' },
        bubbles: true,
        composed: true,
      }),
    );
    await el.updateComplete;

    // Only { interconnect } emitted; child { value } stopped
    expect(events).toHaveLength(1);
    expect(events[0]!.detail).toEqual({
      interconnect: {
        signalTypes: ['audio-analog-mic-line'],
        lengthFt: null,
        lengthM: null,
        endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
        endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
      },
    });
  });

  it('preserves manual signal overrides when compatible and resets when incompatible', async () => {
    const el = document.createElement('sbus-interconnect-editor') as SbusInterconnectEditor;
    el.value = {
      signalTypes: ['audio-analog-mic-line'],
      lengthFt: 25,
      lengthM: 7.62,
      endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
      endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
    };
    document.body.appendChild(el);
    await el.updateComplete;

    const onChange = vi.fn();
    el.addEventListener('sbus-change', onChange);
    const root = el.shadowRoot!;

    // Manually override signal to DMX on XLR-3
    const sigPicker = root.querySelector<SbusSignalMultiPicker>('sbus-signal-multi-picker')!;
    sigPicker.dispatchEvent(
      new CustomEvent('sbus-change', {
        detail: { value: ['control-dmx'] },
        bubbles: true,
        composed: true,
      }),
    );
    await el.updateComplete;

    const afterManual = (
      onChange.mock.calls[0]?.[0] as CustomEvent<{ interconnect: InterconnectSpec }>
    ).detail.interconnect;
    expect(afterManual.signalTypes).toEqual(['control-dmx']);
    el.value = afterManual;
    await el.updateComplete;

    // Switch End A to xlr-5f (mirrors End B to xlr-5m) -> DMX stays preserved
    const endAPicker = root.querySelector<SbusConnectorPicker>(
      'sbus-connector-picker[accessible-label="End A connector 1"]',
    )!;
    endAPicker.dispatchEvent(
      new CustomEvent('sbus-change', {
        detail: { value: 'xlr-5f' },
        bubbles: true,
        composed: true,
      }),
    );
    await el.updateComplete;

    const afterXlr5 = (
      onChange.mock.calls[1]?.[0] as CustomEvent<{ interconnect: InterconnectSpec }>
    ).detail.interconnect;
    expect(afterXlr5.signalTypes).toEqual(['control-dmx']);
    expect(afterXlr5.endB.connectors[0]?.connectorType).toBe('xlr-5m');

    // Switch End A to nema-5-15-m (incompatible with DMX) -> resets to power-ac
    el.value = afterXlr5;
    await el.updateComplete;
    endAPicker.dispatchEvent(
      new CustomEvent('sbus-change', {
        detail: { value: 'nema-5-15-m' },
        bubbles: true,
        composed: true,
      }),
    );
    await el.updateComplete;

    const afterAc = (onChange.mock.calls[2]?.[0] as CustomEvent<{ interconnect: InterconnectSpec }>)
      .detail.interconnect;
    expect(afterAc.signalTypes).toEqual(['power-ac']);
  });

  it('handles length ft/m, coiled toggle, midTaps add/edit/remove, and NaN numeric guards', async () => {
    const el = document.createElement('sbus-interconnect-editor') as SbusInterconnectEditor;
    el.unitSystem = 'metric';
    el.value = {
      signalTypes: ['power-ac'],
      lengthFt: 50,
      lengthM: 15.24,
      endA: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-m', count: 1 }] },
      endB: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-f', count: 2 }] },
    };
    document.body.appendChild(el);
    await el.updateComplete;

    const onChange = vi.fn();
    el.addEventListener('sbus-change', onChange);
    const root = el.shadowRoot!;

    // NaN guard on length input (non-finite string does not emit NaN)
    const lenInput = root.querySelector<HTMLInputElement>('#sbus-ic-len')!;
    Object.defineProperty(lenInput, 'value', {
      value: '12x',
      writable: true,
      configurable: true,
    });
    lenInput.dispatchEvent(new Event('input', { bubbles: true }));
    expect(onChange).not.toHaveBeenCalled();
    delete (lenInput as { value?: string }).value;

    // Valid metric input (10 m -> ~32.81 ft), then imperial input (25 ft -> 7.62 m)
    lenInput.value = '10';
    lenInput.dispatchEvent(new Event('input', { bubbles: true }));
    await el.updateComplete;
    const afterLen = (
      onChange.mock.calls[0]?.[0] as CustomEvent<{ interconnect: InterconnectSpec }>
    ).detail.interconnect;
    expect(afterLen.lengthM).toBe(10);
    expect(afterLen.lengthFt).toBeCloseTo(32.81, 2);

    el.unitSystem = 'imperial';
    el.value = afterLen;
    await el.updateComplete;
    lenInput.value = '25';
    lenInput.dispatchEvent(new Event('input', { bubbles: true }));
    await el.updateComplete;
    const afterFt = (onChange.mock.calls[1]?.[0] as CustomEvent<{ interconnect: InterconnectSpec }>)
      .detail.interconnect;
    expect(afterFt.lengthFt).toBe(25);
    expect(afterFt.lengthM).toBeCloseTo(7.62, 2);

    // Coiled toggle
    el.value = afterFt;
    await el.updateComplete;
    const coiledCb = root.querySelector<HTMLInputElement>('.sbus-ic-coiled-toggle input')!;
    coiledCb.checked = true;
    coiledCb.dispatchEvent(new Event('change', { bubbles: true }));
    await el.updateComplete;
    const afterCoiled = (
      onChange.mock.calls[2]?.[0] as CustomEvent<{ interconnect: InterconnectSpec }>
    ).detail.interconnect;
    expect(afterCoiled.coiled).toBe(true);

    // Add mid-tap, test NaN guards on offset/qty, edit qty, and remove tap
    el.value = afterCoiled;
    await el.updateComplete;
    buttonWithText(root, '+ Add Mid-Cable Tap')!.click();
    await el.updateComplete;

    const afterAddTap = (
      onChange.mock.calls[3]?.[0] as CustomEvent<{ interconnect: InterconnectSpec }>
    ).detail.interconnect;
    expect(afterAddTap.midTaps).toEqual([
      { offsetFt: 10, connectors: [{ connectorType: 'nema-5-15-f', count: 1 }] },
    ]);

    el.value = afterAddTap;
    await el.updateComplete;

    const offsetInput = root.querySelector<HTMLInputElement>('input.sbus-ic-tap-offset')!;
    const qtyInput = root.querySelector<HTMLInputElement>('input.sbus-ic-tap-qty')!;
    Object.defineProperty(offsetInput, 'value', {
      value: 'bad',
      writable: true,
      configurable: true,
    });
    offsetInput.dispatchEvent(new Event('input', { bubbles: true }));
    delete (offsetInput as { value?: string }).value;
    Object.defineProperty(qtyInput, 'value', {
      value: 'bad',
      writable: true,
      configurable: true,
    });
    qtyInput.dispatchEvent(new Event('input', { bubbles: true }));
    delete (qtyInput as { value?: string }).value;
    expect(onChange).toHaveBeenCalledTimes(4);

    qtyInput.value = '4';
    qtyInput.dispatchEvent(new Event('input', { bubbles: true }));
    await el.updateComplete;
    const afterQty = (
      onChange.mock.calls[4]?.[0] as CustomEvent<{ interconnect: InterconnectSpec }>
    ).detail.interconnect;
    expect(afterQty.midTaps?.[0]?.connectors[0]?.count).toBe(4);

    el.value = afterQty;
    await el.updateComplete;
    root.querySelector<HTMLButtonElement>('button[aria-label="Remove mid-cable tap"]')!.click();
    await el.updateComplete;
    const afterRemove = (
      onChange.mock.calls[5]?.[0] as CustomEvent<{ interconnect: InterconnectSpec }>
    ).detail.interconnect;
    expect(afterRemove.midTaps).toBeUndefined();
  });

  it('renders readonly summary and mid-tap summary without edit controls', async () => {
    const el = document.createElement('sbus-interconnect-editor') as SbusInterconnectEditor;
    el.readonly = true;
    el.value = {
      signalTypes: ['power-ac'],
      lengthFt: 50,
      lengthM: null,
      endA: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-m', count: 1 }] },
      endB: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-f', count: 2 }] },
      midTaps: [{ offsetFt: 20, connectors: [{ connectorType: 'nema-5-15-f', count: 2 }] }],
    };
    document.body.appendChild(el);
    await el.updateComplete;

    const root = el.shadowRoot!;
    expect(root.querySelector('input')).toBeNull();
    expect(root.querySelector('.sbus-ic-badge-accent')?.textContent).toBe('Stringer');
    expect(root.querySelector('.sbus-ic-taps-readonly')?.textContent).toContain('@ 20 ft');
  });
});
