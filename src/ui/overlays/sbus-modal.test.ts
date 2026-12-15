// Copyright (C) 2026 WebSoundTools Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { SbusModal } from './sbus-modal.js';
import { SbusToast } from './sbus-toast.js';

describe('sbus-modal & sbus-toast', () => {
  it('defines SbusModal and SbusToast with dark color-scheme and native <dialog> / popover styles', () => {
    const modalCss = SbusModal.styles.map((s) => s.toString()).join('\n');
    expect(modalCss).toContain('color-scheme: dark');
    expect(modalCss).toContain('dialog[open]');
    expect(modalCss).toContain('overscroll-behavior: contain');
    expect(modalCss).toContain('dialog::backdrop');

    const toastCss = SbusToast.styles.map((s) => s.toString()).join('\n');
    expect(toastCss).toContain(':popover-open');
    expect(toastCss).toContain('focus-visible');
  });
});
