// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

import { afterEach, describe, expect, it } from 'vitest';
import '../../define/sbus-status-banner.js';
import { sbusStatusBannerCss, type SbusStatusBanner } from './sbus-status-banner.js';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('sbus-status-banner', () => {
  it('renders status/alert roles per tone, supports right-side action slot, and hides on print', async () => {
    expect(sbusStatusBannerCss.toString()).toContain('@media print');

    const banner = document.createElement('sbus-status-banner') as SbusStatusBanner;
    banner.tone = 'warning';
    banner.message = 'Offline — Read-Only Venue Mode';
    const actionBtn = document.createElement('button');
    actionBtn.slot = 'actions';
    actionBtn.textContent = 'Retry';
    banner.appendChild(actionBtn);
    document.body.appendChild(banner);
    await banner.updateComplete;

    const inner = banner.shadowRoot?.querySelector('.sbus-status-banner');
    expect(inner?.className).toContain('sbus-status-banner--warning');
    expect(inner?.getAttribute('role')).toBe('status');
    expect(banner.shadowRoot?.querySelector('slot[name="actions"]')).not.toBeNull();

    banner.tone = 'danger';
    await banner.updateComplete;
    expect(banner.shadowRoot?.querySelector('.sbus-status-banner')?.getAttribute('role')).toBe(
      'alert',
    );

    banner.open = false;
    await banner.updateComplete;
    expect(banner.shadowRoot?.querySelector('.sbus-status-banner')).toBeNull();
  });
});
