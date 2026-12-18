// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';

const AUDIO_UI_TAGS = [
  'sbus-dsp-chain-editor',
  'sbus-knob',
  'sbus-speaker-acoustics-card',
] as const;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('stagebus/audio-ui pure barrel', () => {
  it('exports audio-ui classes without calling customElements.define on import', async () => {
    const defineSpy = vi.spyOn(customElements, 'define');
    const audioUiBarrel = await import('./index.js');

    expect(defineSpy).not.toHaveBeenCalled();
    for (const tag of AUDIO_UI_TAGS) {
      expect(customElements.get(tag)).toBeUndefined();
    }
    expect(typeof audioUiBarrel.SbusDspChainEditor).toBe('function');
    expect(typeof audioUiBarrel.SbusKnob).toBe('function');
    expect(typeof audioUiBarrel.SbusSpeakerAcousticsCard).toBe('function');
  });
});
