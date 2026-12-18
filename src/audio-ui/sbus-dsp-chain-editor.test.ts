// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import '../define/sbus-dsp-chain-editor.js';
import { DEFAULT_SOURCE_DSP_CONFIG } from '../dsp/dsp-chain.js';
import {
  CROSSOVER_TOPOLOGY_OPTIONS,
  EQ_FILTER_TYPE_OPTIONS,
  type SbusDspChainEditor,
} from './sbus-dsp-chain-editor.js';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('sbus-dsp-chain-editor', () => {
  it('exposes full crossover topologies and biquad filter types', () => {
    expect(CROSSOVER_TOPOLOGY_OPTIONS.map((o) => o.value)).toContain('linkwitz-riley-24');
    expect(CROSSOVER_TOPOLOGY_OPTIONS.map((o) => o.value)).toContain('butterworth-48');
    expect(EQ_FILTER_TYPE_OPTIONS.map((o) => o.value)).toContain('allpass');
  });

  it('renders properties, respects boolean flags and testIds, and emits all 4 custom events', async () => {
    const el = document.createElement('sbus-dsp-chain-editor') as SbusDspChainEditor;
    document.body.appendChild(el);
    await el.updateComplete;
    expect(el.shadowRoot?.children.length).toBe(0);

    el.entityId = 'grp-1';
    el.maxEqBands = 4;
    el.allowNegativeDelay = false;
    el.muteLabel = 'Channel Mute';
    el.tipText = 'Drag EQ handles on the chart';
    el.testIds = {
      gainDb: 'custom-gain',
      delayMs: 'custom-delay',
      addEqBand: 'custom-add-eq',
      eqBandCardPrefix: 'custom-band-',
    };
    el.dsp = {
      ...DEFAULT_SOURCE_DSP_CONFIG,
      gainDb: 1.5,
      delayMs: 4.25,
      highPass: { topology: 'linkwitz-riley-24', frequencyHz: 80 },
      eqBands: [
        {
          id: 'b1',
          enabled: true,
          type: 'peaking',
          frequencyHz: 1000,
          gainDb: -3,
          q: 2.0,
        },
      ],
    };
    await el.updateComplete;

    const root = el.shadowRoot!;
    expect(root.textContent).toContain('Parametric EQ (1/4)');
    expect(root.textContent).toContain('Drag EQ handles on the chart');
    expect(root.textContent).toContain('Channel Mute');

    const gainInput = root.querySelector<HTMLInputElement>('[data-testid="custom-gain"]')!;
    const delayInput = root.querySelector<HTMLInputElement>('[data-testid="custom-delay"]')!;
    expect(gainInput.value).toBe('1.5');
    expect(delayInput.min).toBe('0');

    // 1. dsp-patch (gain input + negative delay clamping + crossover change)
    const onDspPatch = vi.fn();
    el.addEventListener('dsp-patch', onDspPatch);
    gainInput.value = '3.5';
    gainInput.dispatchEvent(new Event('input', { bubbles: true }));
    expect(onDspPatch).toHaveBeenCalledTimes(1);
    const gainEv = onDspPatch.mock.calls[0]?.[0] as CustomEvent;
    expect(gainEv.bubbles).toBe(true);
    expect(gainEv.composed).toBe(true);
    expect(gainEv.detail).toEqual({
      entityId: 'grp-1',
      patch: { gainDb: 3.5 },
      transactionKey: 'dsp-gain-grp-1',
    });

    delayInput.value = '-5';
    delayInput.dispatchEvent(new Event('input', { bubbles: true }));
    expect((onDspPatch.mock.calls[1]?.[0] as CustomEvent).detail).toEqual({
      entityId: 'grp-1',
      patch: { delayMs: 0 },
      transactionKey: 'dsp-dly-grp-1',
    });

    const hpfSelect = root.querySelector<HTMLSelectElement>('[data-testid="sbus-hpf-topology"]')!;
    hpfSelect.value = 'butterworth-24';
    hpfSelect.dispatchEvent(new Event('change', { bubbles: true }));
    expect((onDspPatch.mock.calls[2]?.[0] as CustomEvent).detail).toEqual({
      entityId: 'grp-1',
      patch: { highPass: { topology: 'butterworth-24', frequencyHz: 80 } },
    });

    // 2. eq-band-patch
    const onEqBandPatch = vi.fn();
    el.addEventListener('eq-band-patch', onEqBandPatch);
    const bandCard = root.querySelector<HTMLElement>('[data-testid="custom-band-0"]')!;
    const bandFreqInput = bandCard.querySelector<HTMLInputElement>(
      'input[name="eq-freq-grp-1-0"]',
    )!;
    bandFreqInput.value = '1250';
    bandFreqInput.dispatchEvent(new Event('input', { bubbles: true }));
    expect(onEqBandPatch).toHaveBeenCalledTimes(1);
    const bandPatchEv = onEqBandPatch.mock.calls[0]?.[0] as CustomEvent;
    expect(bandPatchEv.bubbles).toBe(true);
    expect(bandPatchEv.composed).toBe(true);
    expect(bandPatchEv.detail).toEqual({
      entityId: 'grp-1',
      bandIndex: 0,
      bandId: 'b1',
      patch: { frequencyHz: 1250 },
      transactionKey: 'eq-f-grp-1-b1',
    });

    // 3. eq-band-add
    const onEqBandAdd = vi.fn();
    el.addEventListener('eq-band-add', onEqBandAdd);
    const addBtn = root.querySelector<HTMLButtonElement>('[data-testid="custom-add-eq"]')!;
    addBtn.click();
    expect(onEqBandAdd).toHaveBeenCalledTimes(1);
    const addEv = onEqBandAdd.mock.calls[0]?.[0] as CustomEvent;
    expect(addEv.bubbles).toBe(true);
    expect(addEv.composed).toBe(true);
    expect(addEv.detail).toEqual({ entityId: 'grp-1' });

    // 4. eq-band-remove
    const onEqBandRemove = vi.fn();
    el.addEventListener('eq-band-remove', onEqBandRemove);
    const removeBtn = bandCard.querySelector<HTMLButtonElement>(
      'button[aria-label="Remove EQ Band 1"]',
    )!;
    removeBtn.click();
    expect(onEqBandRemove).toHaveBeenCalledTimes(1);
    const removeEv = onEqBandRemove.mock.calls[0]?.[0] as CustomEvent;
    expect(removeEv.bubbles).toBe(true);
    expect(removeEv.composed).toBe(true);
    expect(removeEv.detail).toEqual({
      entityId: 'grp-1',
      bandIndex: 0,
      bandId: 'b1',
    });

    // canAddEqBand=false & canRemoveEqBand=false & allowNegativeDelay=true
    el.canAddEqBand = false;
    el.canRemoveEqBand = false;
    el.allowNegativeDelay = true;
    await el.updateComplete;

    expect(root.textContent).toContain('Parametric EQ (1)');
    expect(root.querySelector('[data-testid="custom-add-eq"]')).toBeNull();
    expect(root.querySelector('button[aria-label="Remove EQ Band 1"]')).toBeNull();
    expect(delayInput.hasAttribute('min')).toBe(false);
  });
});
