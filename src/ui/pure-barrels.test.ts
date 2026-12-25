// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';

const UI_TAGS = [
  'sbus-confirm-dialog',
  'sbus-entity-tree',
  'sbus-help-modal',
  'sbus-modal',
  'sbus-session-conflict-dialog',
  'sbus-status-banner',
  'sbus-toast',
] as const;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('stagebus/ui pure barrel', () => {
  it('exports UI classes and controllers without calling customElements.define on import', async () => {
    const defineSpy = vi.spyOn(customElements, 'define');
    const uiBarrel = await import('./index.js');

    expect(defineSpy).not.toHaveBeenCalled();
    for (const tag of UI_TAGS) {
      expect(customElements.get(tag)).toBeUndefined();
    }
    expect(typeof uiBarrel.SbusModal).toBe('function');
    expect(typeof uiBarrel.SbusToast).toBe('function');
    expect(typeof uiBarrel.SbusConfirmDialog).toBe('function');
    expect(typeof uiBarrel.SbusSessionConflictDialog).toBe('function');
    expect(typeof uiBarrel.SbusHelpModal).toBe('function');
    expect(typeof uiBarrel.SbusStatusBanner).toBe('function');
    expect(typeof uiBarrel.SbusEntityTree).toBe('function');
    expect(typeof uiBarrel.LazyElementController).toBe('function');
  });
});
