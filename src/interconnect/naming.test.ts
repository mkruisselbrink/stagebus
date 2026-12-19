// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Black-box tests for automatic interconnect model naming (`suggestInterconnectModelName`). */

import { describe, expect, it } from 'vitest';
import {
  suggestInterconnectModelName,
  type ConnectorTypeRecord,
  type InterconnectSpec,
} from './index.js';

describe('suggestInterconnectModelName', () => {
  it('returns empty string for null, undefined, or empty-connector specs', () => {
    expect(suggestInterconnectModelName(null)).toBe('');
    expect(suggestInterconnectModelName(undefined)).toBe('');
    expect(
      suggestInterconnectModelName({
        signalTypes: [],
        lengthFt: 10,
        lengthM: null,
        endA: { form: 'flying', connectors: [] },
        endB: { form: 'flying', connectors: [] },
      }),
    ).toBe('');
  });

  it('names CAT boxes and CAT tails accurately', () => {
    const catBox: InterconnectSpec = {
      signalTypes: ['audio-analog-cat'],
      lengthFt: 0,
      lengthM: null,
      endA: { form: 'chassis', connectors: [{ connectorType: 'ethercon-f', count: 1 }] },
      endB: { form: 'chassis', connectors: [{ connectorType: 'xlr-3f', count: 4 }] },
    };
    expect(suggestInterconnectModelName(catBox, { manufacturerName: 'Radial' })).toBe(
      'Radial 4-ch XLR-F CAT Box',
    );

    const catTails: InterconnectSpec = {
      signalTypes: ['audio-analog-cat'],
      lengthFt: 15,
      lengthM: null,
      endA: { form: 'flying', connectors: [{ connectorType: 'ethercon-m', count: 1 }] },
      endB: {
        form: 'flying',
        connectors: [
          { connectorType: 'xlr-3f', count: 2 },
          { connectorType: 'xlr-3m', count: 2 },
        ],
      },
    };
    expect(suggestInterconnectModelName(catTails)).toBe('4-ch XLR CAT Tails 15 ft');
  });

  it('names AC power strips and multi-channel XLR snakes', () => {
    const strip: InterconnectSpec = {
      signalTypes: ['power-ac'],
      lengthFt: 15,
      lengthM: null,
      endA: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-m', count: 1 }] },
      endB: { form: 'chassis', connectors: [{ connectorType: 'nema-5-15-f', count: 6 }] },
    };
    expect(suggestInterconnectModelName(strip)).toBe('AC Power Strip (6-Outlet) 15 ft');

    const snake: InterconnectSpec = {
      signalTypes: ['audio-analog-mic-line'],
      lengthFt: 30,
      lengthM: null,
      endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 6 }] },
      endB: {
        form: 'chassis',
        connectors: [
          { connectorType: 'xlr-3f', count: 6 },
          { connectorType: 'xlr-3m', count: 2 },
        ],
      },
    };
    expect(suggestInterconnectModelName(snake)).toBe('6×2 XLR Snake 30 ft');
  });

  it('names standard single-pair cables with signal disambiguation, metric units, and coiled flag', () => {
    const dmx3: InterconnectSpec = {
      signalTypes: ['control-dmx'],
      lengthFt: 25,
      lengthM: 7.5,
      coiled: true,
      endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
      endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
    };
    expect(
      suggestInterconnectModelName(dmx3, { manufacturerName: 'Chauvet', unitSystem: 'metric' }),
    ).toBe('Chauvet DMX 3-pin Cable 7.5 m (Coiled)');

    const sdi: InterconnectSpec = {
      signalTypes: ['video-sdi'],
      lengthFt: 50,
      lengthM: null,
      endA: { form: 'flying', connectors: [{ connectorType: 'bnc-75-m', count: 1 }] },
      endB: { form: 'flying', connectors: [{ connectorType: 'bnc-75-m', count: 1 }] },
    };
    expect(suggestInterconnectModelName(sdi)).toBe('SDI Cable 50 ft');

    const iec: InterconnectSpec = {
      signalTypes: ['power-ac'],
      lengthFt: 6,
      lengthM: null,
      endA: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-m', count: 1 }] },
      endB: { form: 'flying', connectors: [{ connectorType: 'iec-c13-f', count: 1 }] },
    };
    expect(suggestInterconnectModelName(iec)).toBe('IEC C13 Power Cord 6 ft');
  });

  it('uses fallback naming for adapters and custom connectors', () => {
    const customConnectors: ConnectorTypeRecord[] = [
      {
        id: 'x-plug',
        label: 'X-Plug',
        family: 'Custom',
        gender: 'male',
        matesWith: [],
        warnMatesWith: [],
        sortOrder: 1,
        isBuiltin: false,
      },
    ];
    const adapter: InterconnectSpec = {
      signalTypes: ['audio-analog-mic-line'],
      lengthFt: 0,
      lengthM: null,
      endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
      endB: { form: 'flying', connectors: [{ connectorType: 'x-plug', count: 1 }] },
    };
    expect(suggestInterconnectModelName(adapter, { connectorTypes: customConnectors })).toBe(
      'XLR-F to X-Plug Adapter',
    );
  });
});
