// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

import { afterEach, describe, expect, it } from 'vitest';
import '../define/sbus-speaker-acoustics-card.js';
import type { AcousticProfileSummary } from '../contracts/wss/types.js';
import {
  type SbusSpeakerAcousticsCard,
  buildFrPolyline,
  buildPolarPolygon,
} from './sbus-speaker-acoustics-card.js';

afterEach(() => {
  document.body.innerHTML = '';
});

const SAMPLE_SUMMARY: AcousticProfileSummary = {
  id: 'spk-1',
  name: 'StageBus X12',
  category: 'point_source',
  symmetry: 'quadrant',
  maxContinuousSpl1mDb: 131,
  sensitivity1W1mDbSpl: 99,
  nominalDispersionDeg: { horizontal: 90, vertical: 50 },
  passbandHz: { low3dB: 55, high3dB: 18500 },
  onAxis: {
    frequenciesHz: [50, 200, 1000, 5000, 18000],
    magDb: [96, 99, 100, 99.5, 95],
  },
  horizontalPolar: [
    {
      frequencyHz: 2000,
      anglesDeg: [0, 45, 90, 180, -90, -45],
      attenuationDb: [0, -3, -9, -18, -9, -3],
    },
  ],
  verticalPolar: [
    {
      frequencyHz: 2000,
      anglesDeg: [0, 45, 90, 180, -90, -45],
      attenuationDb: [0, -6, -14, -20, -14, -6],
    },
  ],
};

describe('sbus-speaker-acoustics-card', () => {
  it('computes FR polyline and polar polygon geometry', () => {
    const fr = buildFrPolyline(SAMPLE_SUMMARY.onAxis.frequenciesHz, SAMPLE_SUMMARY.onAxis.magDb);
    expect(fr.split(' ').length).toBe(5);
    const polar = buildPolarPolygon(SAMPLE_SUMMARY.horizontalPolar[0]);
    expect(polar.split(' ').length).toBe(6);
    expect(buildFrPolyline([], [])).toBe('');
    expect(buildPolarPolygon(undefined)).toBe('');
  });

  it('renders speaker metrics, SVG plots, and optional actions slot', async () => {
    const card = document.createElement('sbus-speaker-acoustics-card') as SbusSpeakerAcousticsCard;
    card.summary = SAMPLE_SUMMARY;
    const btn = document.createElement('button');
    btn.slot = 'actions';
    btn.textContent = 'Apply Specs';
    card.appendChild(btn);
    document.body.appendChild(card);
    await card.updateComplete;

    expect(card.shadowRoot?.textContent).toContain('StageBus X12');
    expect(card.shadowRoot?.textContent).toContain('H/V Symmetric');
    expect(card.shadowRoot?.textContent).toContain('131 dB');
    expect(card.shadowRoot?.querySelectorAll('svg').length).toBe(2);
    expect(card.shadowRoot?.querySelector('slot[name="actions"]')).not.toBeNull();

    card.compact = true;
    await card.updateComplete;
    expect(card.shadowRoot?.querySelector('.acoustics-header')).toBeNull();
    expect(card.shadowRoot?.querySelector('.acoustics-metrics')).toBeNull();
    expect(card.shadowRoot?.querySelectorAll('svg').length).toBe(2);
  });
});
