// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import '../../define/sbus-modal.js';
import '../../define/sbus-toast.js';
import { SbusModal } from './sbus-modal.js';
import { SbusToast } from './sbus-toast.js';

describe('sbus-modal and sbus-toast', () => {
  it('defines SbusModal and SbusToast Lit custom elements with expected defaults', () => {
    expect(typeof SbusModal).toBe('function');
    expect(typeof SbusToast).toBe('function');
    const modal = new SbusModal();
    expect(modal.open).toBe(false);
    expect(modal.maxWidth).toBe('580px');

    const toast = new SbusToast();
    expect(toast.message).toBe('');
  });
});
