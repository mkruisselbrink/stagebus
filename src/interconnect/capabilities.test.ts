// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Black-box tests for `deriveInterconnectCapabilities`. */

import { describe, expect, it } from 'vitest';
import { deriveInterconnectCapabilities, type InterconnectSpec } from './index.js';

describe('deriveInterconnectCapabilities', () => {
  it('returns empty array for null or undefined specs', () => {
    expect(deriveInterconnectCapabilities(null)).toEqual([]);
    expect(deriveInterconnectCapabilities(undefined)).toEqual([]);
  });

  it('derives cat-box-send and cat-box-return for CAT boxes and CAT tails', () => {
    const biDirCatBox: InterconnectSpec = {
      signalTypes: ['audio-analog-cat'],
      lengthFt: 0,
      lengthM: null,
      endA: { form: 'chassis', connectors: [{ connectorType: 'ethercon-f', count: 1 }] },
      endB: {
        form: 'chassis',
        connectors: [
          { connectorType: 'xlr-3f', count: 2 },
          { connectorType: 'xlr-3m', count: 2 },
        ],
      },
    };
    expect(deriveInterconnectCapabilities(biDirCatBox)).toEqual([
      { kind: 'cat-box-send', capacity: 1 },
      { kind: 'cat-box-return', capacity: 1 },
    ]);
  });

  it('derives power-outlet capacity from AC power strips and midTaps', () => {
    const stripWithTaps: InterconnectSpec = {
      signalTypes: ['power-ac'],
      lengthFt: 50,
      lengthM: null,
      endA: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-m', count: 1 }] },
      endB: { form: 'chassis', connectors: [{ connectorType: 'nema-5-15-f', count: 4 }] },
      midTaps: [
        { offsetFt: 15, connectors: [{ connectorType: 'nema-5-15-f', count: 2 }] },
        { offsetFt: 30, connectors: [{ connectorType: 'nema-5-15-f', count: 2 }] },
      ],
    };
    expect(deriveInterconnectCapabilities(stripWithTaps)).toEqual([
      { kind: 'power-outlet', capacity: 8 },
    ]);

    const stringerTapsOnly: InterconnectSpec = {
      signalTypes: ['power-ac'],
      lengthFt: 50,
      lengthM: null,
      endA: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-m', count: 1 }] },
      endB: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-f', count: 2 }] },
      midTaps: [{ offsetFt: 25, connectors: [{ connectorType: 'nema-5-15-f', count: 3 }] }],
    };
    expect(deriveInterconnectCapabilities(stringerTapsOnly)).toEqual([
      { kind: 'power-outlet', capacity: 3 },
    ]);
  });

  it('derives cable capabilities for non-zero flying-to-flying cables and looms', () => {
    const xlrLoom: InterconnectSpec = {
      signalTypes: ['audio-analog-mic-line'],
      lengthFt: 25,
      lengthM: null,
      endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 4 }] },
      endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 4 }] },
    };
    expect(deriveInterconnectCapabilities(xlrLoom)).toEqual([{ kind: 'xlr-cable', capacity: 4 }]);

    const danteCat: InterconnectSpec = {
      signalTypes: ['audio-digital-dante'],
      lengthFt: 100,
      lengthM: null,
      endA: { form: 'flying', connectors: [{ connectorType: 'ethercon-m', count: 1 }] },
      endB: { form: 'flying', connectors: [{ connectorType: 'ethercon-m', count: 1 }] },
    };
    expect(deriveInterconnectCapabilities(danteCat)).toEqual([
      { kind: 'shielded-cat6', capacity: 1 },
    ]);

    const iecPower: InterconnectSpec = {
      signalTypes: ['power-ac'],
      lengthFt: 10,
      lengthM: null,
      endA: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-m', count: 1 }] },
      endB: { form: 'flying', connectors: [{ connectorType: 'iec-c13-f', count: 1 }] },
    };
    expect(deriveInterconnectCapabilities(iecPower)).toEqual([
      { kind: 'iec-c13-power', capacity: 1 },
    ]);
  });

  it('excludes zero-length adapters and chassis stageboxes from flying cable capabilities', () => {
    const xlrAdapter: InterconnectSpec = {
      signalTypes: ['audio-analog-mic-line'],
      lengthFt: 0,
      lengthM: null,
      endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
      endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
    };
    expect(deriveInterconnectCapabilities(xlrAdapter)).toEqual([]);

    const stageboxSnake: InterconnectSpec = {
      signalTypes: ['audio-analog-mic-line'],
      lengthFt: 50,
      lengthM: null,
      endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 8 }] },
      endB: { form: 'chassis', connectors: [{ connectorType: 'xlr-3f', count: 8 }] },
    };
    expect(deriveInterconnectCapabilities(stageboxSnake)).toEqual([]);
  });
});
