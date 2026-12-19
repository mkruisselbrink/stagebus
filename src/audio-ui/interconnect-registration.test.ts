// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

/** Registration and pure-barrel isolation tests for `stagebus/audio-ui` interconnect editors. */

import { afterEach, describe, expect, it, vi } from 'vitest';

const NEW_INTERCONNECT_TAGS = [
  'sbus-connector-picker',
  'sbus-connector-multi-picker',
  'sbus-signal-multi-picker',
  'sbus-port-list-editor',
  'sbus-interconnect-editor',
] as const;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('stagebus/audio-ui interconnect registration', () => {
  it('pure barrel exports classes without registering custom elements', async () => {
    const defineSpy = vi.spyOn(customElements, 'define');
    const barrel = await import('./index.js');

    expect(defineSpy).not.toHaveBeenCalled();
    for (const tag of NEW_INTERCONNECT_TAGS) {
      expect(customElements.get(tag)).toBeUndefined();
    }
    expect(typeof barrel.SbusConnectorPicker).toBe('function');
    expect(typeof barrel.SbusConnectorMultiPicker).toBe('function');
    expect(typeof barrel.SbusSignalMultiPicker).toBe('function');
    expect(typeof barrel.SbusPortListEditor).toBe('function');
    expect(typeof barrel.SbusInterconnectEditor).toBe('function');
    expect(typeof barrel.renderMidTapsEditor).toBe('function');
  });

  it('defineSbusPortListEditor transitively registers child pickers and is idempotent', async () => {
    const { defineSbusPortListEditor } = await import('../define/sbus-port-list-editor.js');
    expect(customElements.get('sbus-port-list-editor')).toBeDefined();
    expect(customElements.get('sbus-connector-picker')).toBeDefined();
    expect(customElements.get('sbus-signal-multi-picker')).toBeDefined();

    expect(() => defineSbusPortListEditor()).not.toThrow();
  });

  it('audio-ui/all registers all interconnect tags idempotently alongside defineSbus* helpers', async () => {
    await import('./all.js');
    for (const tag of NEW_INTERCONNECT_TAGS) {
      expect(customElements.get(tag)).toBeDefined();
    }

    const { defineSbusConnectorPicker } = await import('../define/sbus-connector-picker.js');
    const { defineSbusConnectorMultiPicker } =
      await import('../define/sbus-connector-multi-picker.js');
    const { defineSbusSignalMultiPicker } = await import('../define/sbus-signal-multi-picker.js');
    const { defineSbusInterconnectEditor } = await import('../define/sbus-interconnect-editor.js');

    expect(() => {
      defineSbusConnectorPicker();
      defineSbusConnectorMultiPicker();
      defineSbusSignalMultiPicker();
      defineSbusInterconnectEditor();
    }).not.toThrow();
  });
});
