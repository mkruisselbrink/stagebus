// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Black-box tests for connector<->signal compatibility, counterparts, and smart defaults. */

import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONNECTOR_TYPES,
  DEFAULT_SIGNAL_TYPES,
  getCompatibleSignalTypesForCableEnds,
  getCompatibleSignalTypesForConnector,
  getCounterpartConnector,
  getDefaultCableEndsForSignals,
  getDefaultSignalsForCableEnds,
  getDefaultSignalsForPortConnector,
  type CableEnd,
} from './index.js';

function flying(...ids: readonly string[]): CableEnd {
  return {
    form: 'flying',
    connectors: ids.map((connectorType) => ({ connectorType, count: 1 })),
  };
}

describe('interconnect compatibility and connector-signals helpers', () => {
  describe('getCounterpartConnector', () => {
    it.each([
      { id: 'xlr-3m', form: 'flying' as const, expected: 'xlr-3f' },
      { id: 'xlr-3f', form: 'flying' as const, expected: 'xlr-3m' },
      { id: 'trs-6.35-m', form: 'flying' as const, expected: 'trs-6.35-m' },
      { id: 'nema-5-15-m', form: 'flying' as const, expected: 'iec-c13-f' },
      { id: 'ethercon-m', form: 'flying' as const, expected: 'ethercon-m' },
      { id: 'nema-5-15-m', form: 'chassis' as const, expected: 'nema-5-15-f' },
      { id: 'ethercon-m', form: 'chassis' as const, expected: 'ethercon-f' },
      { id: 'rj45-m', form: 'chassis' as const, expected: 'rj45-f' },
      { id: 'trs-6.35-m', form: 'chassis' as const, expected: 'trs-6.35-m' },
      { id: 'custom-conn', form: 'flying' as const, expected: 'custom-conn' },
    ])('counterpart($id, $form) -> $expected', ({ id, form, expected }) => {
      expect(getCounterpartConnector(id, form)).toBe(expected);
    });
  });

  describe('getDefaultCableEndsForSignals', () => {
    it('selects built-in default cable ends and falls back when unavailable', () => {
      expect(getDefaultCableEndsForSignals(['audio-analog-mic-line'])).toEqual([
        'xlr-3f',
        'xlr-3m',
      ]);
      expect(getDefaultCableEndsForSignals(['control-dmx'])).toEqual(['xlr-5f', 'xlr-5m']);
      expect(getDefaultCableEndsForSignals(['power-ac'])).toEqual(['nema-5-15-m', 'iec-c13-f']);

      const onlyTrs = DEFAULT_CONNECTOR_TYPES.filter((c) => c.id === 'trs-6.35-m');
      expect(getDefaultCableEndsForSignals(['audio-analog-mic-line'], onlyTrs)).toEqual([
        'trs-6.35-m',
        'trs-6.35-m',
      ]);
      expect(getDefaultCableEndsForSignals(['unknown-sig'], [])).toEqual(['xlr-3f', 'xlr-3m']);
    });
  });

  describe('getCompatibleSignalTypesForConnector & getDefaultSignalsForPortConnector', () => {
    it('filters compatible signals for built-in connectors and preserves custom/alwaysInclude', () => {
      const xlrCompat = getCompatibleSignalTypesForConnector('xlr-3m').map((s) => s.id);
      expect(xlrCompat).toContain('audio-analog-mic-line');
      expect(xlrCompat).toContain('audio-digital-aes3');
      expect(xlrCompat).toContain('control-dmx');
      // Standalone XLR-3 port/connector excludes audio-analog-cat
      expect(xlrCompat).not.toContain('audio-analog-cat');
      expect(xlrCompat).not.toContain('power-ac');

      const withCustom = getCompatibleSignalTypesForConnector(
        'xlr-3m',
        [
          ...DEFAULT_SIGNAL_TYPES,
          {
            id: 'custom-sig',
            label: 'Custom',
            groupName: 'Custom',
            notes: '',
            sortOrder: 999,
            isBuiltin: false,
          },
        ],
        { alwaysIncludeIds: ['power-ac'] },
      ).map((s) => s.id);
      expect(withCustom).toContain('custom-sig');
      expect(withCustom).toContain('power-ac');

      expect(getCompatibleSignalTypesForConnector('')).toEqual(DEFAULT_SIGNAL_TYPES);
      expect(getCompatibleSignalTypesForConnector('unknown-custom-jack')).toEqual(
        DEFAULT_SIGNAL_TYPES,
      );
    });

    it('returns sensible port defaults distinct from multi-protocol cable defaults', () => {
      expect(getDefaultSignalsForPortConnector('xlr-3m')).toEqual(['audio-analog-mic-line']);
      expect(getDefaultSignalsForPortConnector('xlr-combo-f')).toEqual([
        'audio-analog-mic-line',
        'audio-analog-inst',
      ]);
      expect(getDefaultSignalsForPortConnector('xlr-5f')).toEqual(['control-dmx']);
      expect(getDefaultSignalsForPortConnector('ethercon-f')).toEqual(['network-ethernet']);
      expect(getDefaultSignalsForPortConnector('trs-6.35-f')).toEqual(['audio-analog-mic-line']);
      expect(getDefaultSignalsForPortConnector('')).toEqual([]);
    });
  });

  describe('getCompatibleSignalTypesForCableEnds & getDefaultSignalsForCableEnds', () => {
    it('includes audio-analog-cat only when a network jack is present on cable ends', () => {
      const xlrOnly = getCompatibleSignalTypesForCableEnds(flying('xlr-3f'), flying('xlr-3m')).map(
        (s) => s.id,
      );
      expect(xlrOnly).not.toContain('audio-analog-cat');

      const catBreakout = getCompatibleSignalTypesForCableEnds(
        flying('ethercon-m'),
        flying('xlr-3f'),
      ).map((s) => s.id);
      expect(catBreakout).toContain('audio-analog-cat');
      expect(catBreakout).toContain('audio-analog-mic-line');

      expect(getCompatibleSignalTypesForCableEnds(flying(), flying())).toEqual(
        DEFAULT_SIGNAL_TYPES,
      );
      expect(getCompatibleSignalTypesForCableEnds(flying('custom-conn'), flying('xlr-3m'))).toEqual(
        DEFAULT_SIGNAL_TYPES,
      );
    });

    it('derives defaults for same-family, mixed-end, CAT breakout, hybrid, and empty ends', () => {
      expect(getDefaultSignalsForCableEnds(flying(), flying())).toEqual([]);
      expect(getDefaultSignalsForCableEnds(flying('xlr-3f'), flying())).toEqual([
        'audio-analog-mic-line',
      ]);
      expect(getDefaultSignalsForCableEnds(flying('xlr-3f'), flying('xlr-3m'))).toEqual([
        'audio-analog-mic-line',
      ]);
      expect(getDefaultSignalsForCableEnds(flying('xlr-5f'), flying('xlr-5m'))).toEqual([
        'control-dmx',
      ]);
      expect(getDefaultSignalsForCableEnds(flying('nema-5-15-m'), flying('iec-c13-f'))).toEqual([
        'power-ac',
      ]);
      expect(getDefaultSignalsForCableEnds(flying('xlr-3f'), flying('trs-6.35-m'))).toEqual([
        'audio-analog-mic-line',
      ]);
      expect(
        getDefaultSignalsForCableEnds(flying('ethercon-m'), {
          form: 'chassis',
          connectors: [{ connectorType: 'xlr-3f', count: 4 }],
        }),
      ).toEqual(['audio-analog-cat']);
      expect(getDefaultSignalsForCableEnds(flying('ethercon-m'), flying('ethercon-m'))).toEqual([
        'audio-analog-cat',
        'audio-digital-aes50',
        'audio-digital-dante',
        'audio-digital-slink',
        'network-ethernet',
      ]);
      // Disjoint pair falls back to union of each end's cable defaults
      expect(getDefaultSignalsForCableEnds(flying('xlr-3f'), flying('hdmi-m'))).toEqual([
        'audio-analog-mic-line',
        'video-hdmi',
      ]);
    });
  });
});
