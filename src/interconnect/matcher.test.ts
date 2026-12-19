// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Black-box tests for connector mating, endpoint matching, summaries, and cable inventory matching. */

import { describe, expect, it } from 'vitest';
import {
  cableMatchesEndpoints,
  checkConnectorMating,
  deriveInterconnectKindLabel,
  formatInterconnectSummary,
  matchCableRunsToInventory,
  type CableRunDemand,
  type ConnectorTypeRecord,
  type InterconnectSpec,
  type InventoryCableSupply,
} from './index.js';

function makeFlyingCable(
  endAConns: readonly { connectorType: string; count: number }[],
  endBConns: readonly { connectorType: string; count: number }[],
  lengthFt: number | null = 25,
  signalTypes: readonly string[] = ['audio-analog-mic-line'],
): InterconnectSpec {
  return {
    signalTypes,
    lengthFt,
    lengthM: null,
    endA: { form: 'flying', connectors: endAConns },
    endB: { form: 'flying', connectors: endBConns },
  };
}

describe('interconnect matcher helpers', () => {
  describe('checkConnectorMating', () => {
    it.each([
      { a: 'xlr-3m', b: 'xlr-3f', expected: 'clean' },
      { a: 'xlr-3f', b: 'xlr-3m', expected: 'clean' },
      { a: 'trs-6.35-m', b: 'xlr-combo-f', expected: 'clean' },
      { a: 'rj45-m', b: 'ethercon-f', expected: 'clean' },
      { a: 'trs-6.35-m', b: 'ts-6.35-f', expected: 'warn' },
      { a: 'nl2-m', b: 'nl4-f', expected: 'warn' },
      { a: 'dc-barrel-2.1-m', b: 'dc-barrel-2.1-lock-f', expected: 'warn' },
      { a: 'xlr-3m', b: 'xlr-3m', expected: 'incompatible' },
      { a: 'xlr-3m', b: 'xlr-5f', expected: 'incompatible' },
      { a: 'unknown-plug', b: 'xlr-3f', expected: 'incompatible' },
      { a: 'xlr-3m', b: 'unknown-jack', expected: 'incompatible' },
    ])('mates $a with $b -> $expected', ({ a, b, expected }) => {
      expect(checkConnectorMating(a, b)).toBe(expected);
    });

    it('supports custom registries asymmetrically declared on one record', () => {
      const custom: ConnectorTypeRecord[] = [
        {
          id: 'c-m',
          label: 'Custom M',
          family: 'Custom',
          gender: 'male',
          matesWith: ['c-f'],
          warnMatesWith: [],
          sortOrder: 1,
          isBuiltin: false,
        },
        {
          id: 'c-f',
          label: 'Custom F',
          family: 'Custom',
          gender: 'female',
          matesWith: [],
          warnMatesWith: [],
          sortOrder: 2,
          isBuiltin: false,
        },
      ];
      expect(checkConnectorMating('c-f', 'c-m', custom)).toBe('clean');
    });
  });

  describe('cableMatchesEndpoints', () => {
    it('rejects non-flying ends (chassis boxes/snakes)', () => {
      const box: InterconnectSpec = {
        signalTypes: ['audio-analog-mic-line'],
        lengthFt: 25,
        lengthM: null,
        endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
        endB: { form: 'chassis', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
      };
      expect(cableMatchesEndpoints(box, 'xlr-3m', 'xlr-3f')).toEqual({ ok: false, warn: false });
    });

    it('matches forward and reverse orientations cleanly', () => {
      const xlr = makeFlyingCable(
        [{ connectorType: 'xlr-3f', count: 1 }],
        [{ connectorType: 'xlr-3m', count: 1 }],
      );
      expect(cableMatchesEndpoints(xlr, 'xlr-3m', 'xlr-3f')).toEqual({ ok: true, warn: false });
      expect(cableMatchesEndpoints(xlr, 'xlr-3f', 'xlr-3m')).toEqual({ ok: true, warn: false });
    });

    it('prefers clean orientation over warn orientation', () => {
      const hybrid = makeFlyingCable(
        [{ connectorType: 'trs-6.35-m', count: 1 }],
        [{ connectorType: 'ts-6.35-m', count: 1 }],
      );
      // Forward: trs-6.35-m -> ts-6.35-f (warn), ts-6.35-m -> trs-6.35-f (warn)
      // Reverse: ts-6.35-m -> ts-6.35-f (clean), trs-6.35-m -> trs-6.35-f (clean)
      expect(cableMatchesEndpoints(hybrid, 'ts-6.35-f', 'trs-6.35-f')).toEqual({
        ok: true,
        warn: false,
      });

      const pureWarn = makeFlyingCable(
        [{ connectorType: 'nl2-m', count: 1 }],
        [{ connectorType: 'nl2-m', count: 1 }],
        25,
        ['audio-analog-speaker'],
      );
      expect(cableMatchesEndpoints(pureWarn, 'nl4-f', 'nl4-f')).toEqual({ ok: true, warn: true });
    });
  });

  describe('matchCableRunsToInventory', () => {
    const xlr25 = makeFlyingCable(
      [{ connectorType: 'xlr-3f', count: 1 }],
      [{ connectorType: 'xlr-3m', count: 1 }],
      25,
    );
    const xlr50 = makeFlyingCable(
      [{ connectorType: 'xlr-3f', count: 1 }],
      [{ connectorType: 'xlr-3m', count: 1 }],
      50,
    );
    const xlr100 = makeFlyingCable(
      [{ connectorType: 'xlr-3f', count: 1 }],
      [{ connectorType: 'xlr-3m', count: 1 }],
      100,
    );

    it('allocates longest runs first and picks shortest sufficient cable', () => {
      const runs: CableRunDemand[] = [
        {
          id: 'short-run',
          label: 'Short',
          signalType: 'audio-analog-mic-line',
          requiredLengthFt: 20,
          sourceConnectorType: 'xlr-3m',
          destinationConnectorType: 'xlr-3f',
        },
        {
          id: 'long-run',
          label: 'Long',
          signalType: 'audio-analog-mic-line',
          requiredLengthFt: 45,
          sourceConnectorType: 'xlr-3m',
          destinationConnectorType: 'xlr-3f',
        },
      ];
      const supply: InventoryCableSupply[] = [
        { modelId: 'm25', modelName: 'XLR 25', quantity: 1, interconnect: xlr25 },
        { modelId: 'm50', modelName: 'XLR 50', quantity: 1, interconnect: xlr50 },
      ];

      const res = matchCableRunsToInventory(runs, supply);
      // Preserves input order: short-run first, long-run second
      expect(res.map((r) => r.runId)).toEqual(['short-run', 'long-run']);
      expect(res[0]).toMatchObject({
        status: 'ok',
        matchedModelId: 'm25',
        allocatedLengthFt: 25,
      });
      expect(res[1]).toMatchObject({
        status: 'ok',
        matchedModelId: 'm50',
        allocatedLengthFt: 50,
      });
    });

    it('honors preferredModelId when sufficient and in stock', () => {
      const runs: CableRunDemand[] = [
        {
          id: 'r1',
          label: 'Pref',
          signalType: 'audio-analog-mic-line',
          requiredLengthFt: 20,
          sourceConnectorType: 'xlr-3m',
          destinationConnectorType: 'xlr-3f',
          preferredModelId: 'm50',
        },
      ];
      const supply: InventoryCableSupply[] = [
        { modelId: 'm25', modelName: 'XLR 25', quantity: 1, interconnect: xlr25 },
        { modelId: 'm50', modelName: 'XLR 50', quantity: 1, interconnect: xlr50 },
      ];
      const [r1] = matchCableRunsToInventory(runs, supply);
      expect(r1.matchedModelId).toBe('m50');
      expect(r1.status).toBe('ok');
    });

    it('flags oversized_warning only when >2.5x required AND >=25 ft excess', () => {
      const runs: CableRunDemand[] = [
        {
          id: 'warn-run',
          label: '26 ft run on 100 ft',
          signalType: 'audio-analog-mic-line',
          requiredLengthFt: 26,
          sourceConnectorType: 'xlr-3m',
          destinationConnectorType: 'xlr-3f',
        },
        {
          id: 'ok-short-excess',
          label: '8 ft run on 25 ft',
          signalType: 'audio-analog-mic-line',
          requiredLengthFt: 8,
          sourceConnectorType: 'xlr-3m',
          destinationConnectorType: 'xlr-3f',
        },
      ];
      const supply: InventoryCableSupply[] = [
        { modelId: 'm25', modelName: 'XLR 25', quantity: 1, interconnect: xlr25 },
        { modelId: 'm100', modelName: 'XLR 100', quantity: 1, interconnect: xlr100 },
      ];
      const res = matchCableRunsToInventory(runs, supply);
      expect(res[0]).toMatchObject({ status: 'oversized_warning', matchedModelId: 'm100' });
      // 25 > 8 * 2.5 (20) but excess is 17 ft (< 25 ft), so status remains 'ok'
      expect(res[1]).toMatchObject({ status: 'ok', matchedModelId: 'm25' });
    });

    it('decrements stock per allocated run and reports exhausted stock as missing', () => {
      const runs: CableRunDemand[] = [
        {
          id: 'r1',
          label: 'Run 1',
          signalType: 'audio-analog-mic-line',
          requiredLengthFt: 20,
          sourceConnectorType: 'xlr-3m',
          destinationConnectorType: 'xlr-3f',
        },
        {
          id: 'r2',
          label: 'Run 2',
          signalType: 'audio-analog-mic-line',
          requiredLengthFt: 15,
          sourceConnectorType: 'xlr-3m',
          destinationConnectorType: 'xlr-3f',
        },
      ];
      const supply: InventoryCableSupply[] = [
        { modelId: 'm25', modelName: 'XLR 25', quantity: 1, interconnect: xlr25 },
      ];
      const res = matchCableRunsToInventory(runs, supply);
      expect(res[0]).toMatchObject({ status: 'ok', matchedModelId: 'm25' });
      expect(res[1]).toMatchObject({ status: 'missing', matchedModelId: null });
    });

    it('reports too_short, missing, stock depletion, and metric length conversion', () => {
      const metricTrs: InterconnectSpec = {
        signalTypes: ['audio-analog-mic-line'],
        lengthFt: null,
        lengthM: 10, // ~32.81 ft
        endA: { form: 'flying', connectors: [{ connectorType: 'trs-6.35-m', count: 1 }] },
        endB: { form: 'flying', connectors: [{ connectorType: 'trs-6.35-m', count: 1 }] },
      };
      const runs: CableRunDemand[] = [
        {
          id: 'ok-metric',
          label: 'Metric TRS',
          signalType: 'audio-analog-mic-line',
          requiredLengthFt: 30,
          sourceConnectorType: 'trs-6.35-f',
          destinationConnectorType: 'ts-6.35-f',
        },
        {
          id: 'short-xlr',
          label: 'Too short',
          signalType: 'audio-analog-mic-line',
          requiredLengthFt: 60,
          sourceConnectorType: 'xlr-3m',
          destinationConnectorType: 'xlr-3f',
        },
        {
          id: 'missing-dmx',
          label: 'Missing DMX',
          signalType: 'control-dmx',
          requiredLengthFt: 10,
          sourceConnectorType: 'xlr-5m',
          destinationConnectorType: 'xlr-5f',
        },
      ];
      const supply: InventoryCableSupply[] = [
        { modelId: 'm-trs', modelName: 'TRS 10m', quantity: 1, interconnect: metricTrs },
        { modelId: 'm-xlr25', modelName: 'XLR 25', quantity: 1, interconnect: xlr25 },
      ];
      const res = matchCableRunsToInventory(runs, supply);
      expect(res[0]).toMatchObject({
        status: 'ok',
        matchedModelId: 'm-trs',
        connectorWarning: true,
      });
      expect(res[0].allocatedLengthFt).toBeCloseTo(32.8084, 3);
      expect(res[1]).toEqual({
        runId: 'short-xlr',
        status: 'too_short',
        matchedModelId: null,
        matchedModelName: null,
        allocatedLengthFt: null,
        connectorWarning: false,
        longestAvailableFt: 25,
      });
      expect(res[2]).toEqual({
        runId: 'missing-dmx',
        status: 'missing',
        matchedModelId: null,
        matchedModelName: null,
        allocatedLengthFt: null,
        connectorWarning: false,
        longestAvailableFt: null,
      });
    });
  });

  describe('deriveInterconnectKindLabel & formatInterconnectSummary', () => {
    it('derives Adapter, Box, Stringer, Snake, and Cable labels', () => {
      expect(
        deriveInterconnectKindLabel(
          makeFlyingCable(
            [{ connectorType: 'xlr-3f', count: 1 }],
            [{ connectorType: 'trs-6.35-m', count: 1 }],
            0,
          ),
        ),
      ).toBe('Adapter');

      expect(
        deriveInterconnectKindLabel({
          signalTypes: ['audio-analog-cat'],
          lengthFt: 0,
          lengthM: null,
          endA: { form: 'chassis', connectors: [{ connectorType: 'ethercon-f', count: 1 }] },
          endB: { form: 'chassis', connectors: [{ connectorType: 'xlr-3f', count: 4 }] },
        }),
      ).toBe('Box');

      expect(
        deriveInterconnectKindLabel({
          signalTypes: ['power-ac'],
          lengthFt: 50,
          lengthM: null,
          endA: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-m', count: 1 }] },
          endB: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-f', count: 2 }] },
          midTaps: [{ offsetFt: 15, connectors: [{ connectorType: 'nema-5-15-f', count: 2 }] }],
        }),
      ).toBe('Stringer');

      expect(
        deriveInterconnectKindLabel(
          makeFlyingCable(
            [{ connectorType: 'xlr-3f', count: 4 }],
            [{ connectorType: 'xlr-3m', count: 4 }],
            50,
          ),
        ),
      ).toBe('Snake');

      expect(
        deriveInterconnectKindLabel(
          makeFlyingCable(
            [{ connectorType: 'xlr-3f', count: 2 }],
            [{ connectorType: 'xlr-3m', count: 2 }],
            25,
          ),
        ),
      ).toBe('Cable');
    });

    it('formats summaries across zero-length, metric/imperial, coiled, midTaps, and chassis ends', () => {
      const adapterSummary = formatInterconnectSummary(
        makeFlyingCable(
          [{ connectorType: 'xlr-3f', count: 1 }],
          [{ connectorType: 'trs-6.35-m', count: 1 }],
          0,
        ),
      );
      expect(adapterSummary).toBe('XLR 3-pin Female ↔ 1/4" TRS Plug (Male)');

      const stringerSummary = formatInterconnectSummary({
        signalTypes: ['power-ac'],
        lengthFt: 50,
        lengthM: null,
        coiled: true,
        endA: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-m', count: 1 }] },
        endB: { form: 'chassis', connectors: [{ connectorType: 'nema-5-15-f', count: 4 }] },
        midTaps: [
          { offsetFt: 15, connectors: [{ connectorType: 'nema-5-15-f', count: 2 }] },
          { offsetFt: 30, connectors: [{ connectorType: 'nema-5-15-f', count: 2 }] },
        ],
      });
      expect(stringerSummary).toBe(
        'NEMA 5-15P Plug (Male) ── 50 ft coiled (+2 mid-taps) ── [4× NEMA 5-15R Outlet (Female)]',
      );

      const metricSummary = formatInterconnectSummary({
        signalTypes: ['audio-analog-mic-line'],
        lengthFt: null,
        lengthM: 10,
        endA: { form: 'chassis', connectors: [] },
        endB: { form: 'flying', connectors: [] },
      });
      expect(metricSummary).toBe('Chassis ── 10 m ── —');
    });
  });
});
