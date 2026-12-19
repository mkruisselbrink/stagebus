// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Black-box tests for `ModelPort` and port label/expansion/signal helpers. */

import { describe, expect, it } from 'vitest';
import { expandPortNames, formatPortLabel, getPortSignals, type ModelPort } from './index.js';

describe('interconnect ports helpers', () => {
  it('accepts optional id and multi-signal fields on ModelPort', () => {
    const port: ModelPort = {
      id: 'port-main-in-1',
      direction: 'in',
      connector: 'xlr-combo-f',
      signal: 'audio-analog-mic-line',
      signals: ['audio-analog-mic-line', 'audio-analog-inst'],
      count: 2,
      phantomPowerRequired: true,
      label: 'Combo In',
      startNumber: 3,
    };

    expect(port.id).toBe('port-main-in-1');
    expect(formatPortLabel(port)).toBe('Combo In 3–4');
    expect(expandPortNames(port)).toEqual(['Combo In 3', 'Combo In 4']);
    expect(getPortSignals(port)).toEqual(['audio-analog-mic-line', 'audio-analog-inst']);
  });

  describe('formatPortLabel', () => {
    it.each([
      { port: { count: 1 }, expected: null },
      { port: { label: '   ', count: 4 }, expected: null },
      { port: { label: '  Main L  ', count: 1 }, expected: 'Main L' },
      { port: { label: 'Mic In', count: 0 }, expected: 'Mic In' },
      { port: { label: 'Aux', count: 8 }, expected: 'Aux 1–8' },
      { port: { label: 'In', count: 4, startNumber: 5 }, expected: 'In 5–8' },
      { port: { label: 'In 1–8', count: 8 }, expected: 'In 1–8' },
      { port: { label: 'In 1-8', count: 8 }, expected: 'In 1-8' },
      { port: { label: 'In 1-8', count: 4, startNumber: 9 }, expected: 'In 1-8 9–12' },
      { port: { label: 'Aux', count: Number.NaN }, expected: 'Aux' },
      { port: { label: 'Aux', count: 4, startNumber: Number.NaN }, expected: 'Aux 1–4' },
    ])('formats $port as $expected', ({ port, expected }) => {
      expect(formatPortLabel(port)).toBe(expected);
    });
  });

  describe('expandPortNames', () => {
    it('expands single-port labels with fallback', () => {
      expect(expandPortNames({ label: 'Main Out', count: 1 })).toEqual(['Main Out']);
      expect(expandPortNames({ label: '  ', count: 1 })).toEqual(['Port 1']);
      expect(expandPortNames({ count: 1 })).toEqual(['Port 1']);
    });

    it('expands multi-port banks with default and custom startNumber', () => {
      expect(expandPortNames({ label: 'Aux', count: 3 })).toEqual(['Aux 1', 'Aux 2', 'Aux 3']);
      expect(expandPortNames({ label: 'In', count: 4, startNumber: 5 })).toEqual([
        'In 5',
        'In 6',
        'In 7',
        'In 8',
      ]);
      expect(expandPortNames({ count: 2 })).toEqual(['Port 1', 'Port 2']);
    });

    it('falls back to 1 when count or startNumber is NaN', () => {
      expect(expandPortNames({ label: 'Aux', count: Number.NaN })).toEqual(['Aux']);
      expect(expandPortNames({ label: 'Aux', count: 3, startNumber: Number.NaN })).toEqual([
        'Aux 1',
        'Aux 2',
        'Aux 3',
      ]);
    });
  });

  describe('getPortSignals', () => {
    it('falls back to primary signal when signals is absent or empty', () => {
      expect(getPortSignals({ signal: 'audio-analog-mic-line' })).toEqual([
        'audio-analog-mic-line',
      ]);
      expect(getPortSignals({ signal: 'control-dmx', signals: [] })).toEqual(['control-dmx']);
      expect(getPortSignals({ signal: '' })).toEqual([]);
    });

    it('uses signals array, deduplicates, and drops empty IDs', () => {
      expect(
        getPortSignals({
          signal: 'audio-analog-mic-line',
          signals: ['audio-analog-inst', '', 'audio-analog-mic-line', 'audio-analog-inst'],
        }),
      ).toEqual(['audio-analog-inst', 'audio-analog-mic-line']);
    });
  });
});
