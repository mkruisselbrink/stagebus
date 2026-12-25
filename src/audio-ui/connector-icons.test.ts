// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Unit tests for `connector-icons.ts` archetype resolution, M/F distinction, and monochrome mode. */

import { render } from 'lit';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONNECTOR_TYPES } from '../interconnect/defaults.js';
import {
  renderConnectorIconMarkup,
  renderConnectorIconSvg,
  renderInterconnectDiagram,
  renderInterconnectThumbnailMarkup,
  renderInterconnectThumbnailSvg,
  resolveConnectorIconArchetype,
} from './connector-icons.js';

const EXTRA_WSP_AC_IDS = [
  'nema-5-20-f',
  'nema-l5-20-f',
  'cee-7-3-f',
  'nema-5-15-p',
  'schuko-f',
  'schuko-p',
] as const;

describe('connector-icons', () => {
  it('resolves every built-in DEFAULT_CONNECTOR_TYPES entry to a specific archetype', () => {
    for (const rec of DEFAULT_CONNECTOR_TYPES) {
      const resolved = resolveConnectorIconArchetype(rec.id, {
        gender: rec.gender,
        family: rec.family,
      });
      expect(resolved.isSpecificMatch, `missing specific archetype for ${rec.id}`).toBe(true);
      expect(resolved.archetype, `fell back to generic for ${rec.id}`).not.toBe('generic');
      expect(resolved.gender, `gender mismatch for ${rec.id}`).toBe(rec.gender);

      const markup = renderConnectorIconMarkup(rec.id, {
        gender: rec.gender,
        family: rec.family,
      });
      expect(markup).toContain('<svg');
      expect(markup).toContain('viewBox="0 0 24 24"');
      expect(markup).toContain('aria-hidden="true"');
    }
  });

  it('resolves all extra WebStagePlot AC receptacle and plug IDs to specific archetypes', () => {
    for (const id of EXTRA_WSP_AC_IDS) {
      const resolved = resolveConnectorIconArchetype(id);
      expect(resolved.isSpecificMatch, `missing specific archetype for ${id}`).toBe(true);
      expect(resolved.archetype).not.toBe('generic');
    }
    expect(resolveConnectorIconArchetype('nema-5-15-p').gender).toBe('male');
    expect(resolveConnectorIconArchetype('schuko-p').gender).toBe('male');
    expect(resolveConnectorIconArchetype('schuko-f').gender).toBe('female');
    expect(resolveConnectorIconArchetype('cee-7-3-f').gender).toBe('female');
  });

  it('produces distinct SVG markup for every male/female pair of the same archetype', () => {
    const byArchetype = new Map<string, { male?: string; female?: string }>();
    for (const rec of DEFAULT_CONNECTOR_TYPES) {
      const resolved = resolveConnectorIconArchetype(rec.id, { gender: rec.gender });
      const bucket = byArchetype.get(resolved.archetype) ?? {};
      bucket[rec.gender] = renderConnectorIconMarkup(rec.id, { gender: rec.gender });
      byArchetype.set(resolved.archetype, bucket);
    }
    for (const [archetype, pair] of byArchetype) {
      if (pair.male && pair.female) {
        expect(pair.male, `male and female markup identical for ${archetype}`).not.toBe(
          pair.female,
        );
      }
    }
  });

  it('keeps powerCON Blue, Grey, and TRUE1 distinct even in monochrome mode', () => {
    const blue = renderConnectorIconMarkup('powercon-blue-f', { monochrome: true });
    const grey = renderConnectorIconMarkup('powercon-grey-f', { monochrome: true });
    const true1 = renderConnectorIconMarkup('powercon-true1-f', { monochrome: true });

    expect(blue).not.toContain('--sbus-conn-powercon');
    expect(grey).not.toContain('--sbus-conn-powercon');
    expect(true1).not.toContain('--sbus-conn-powercon');
    expect(blue).not.toBe(grey);
    expect(blue).not.toBe(true1);
    expect(grey).not.toBe(true1);

    // Non-monochrome mode includes CSS accent tokens with fallback
    expect(renderConnectorIconMarkup('powercon-blue-f')).toContain('--sbus-conn-powercon-blue');
    expect(renderConnectorIconMarkup('powercon-grey-f')).toContain('--sbus-conn-powercon-grey');
    expect(renderConnectorIconMarkup('powercon-true1-f')).toContain('--sbus-conn-powercon-true1');
  });

  it('falls back gracefully via family and then generic for custom connector IDs', () => {
    const familyFallback = resolveConnectorIconArchetype('custom-xlr-7m', {
      gender: 'male',
      family: 'XLR',
    });
    expect(familyFallback.isSpecificMatch).toBe(false);
    expect(familyFallback.archetype).toBe('xlr-3');
    expect(familyFallback.gender).toBe('male');

    const genericFallback = resolveConnectorIconArchetype('custom-proprietary-f', {
      family: 'Custom',
    });
    expect(genericFallback.isSpecificMatch).toBe(false);
    expect(genericFallback.archetype).toBe('generic');
    expect(genericFallback.gender).toBe('female');
  });

  it('renders valid Lit SVG elements via renderConnectorIconSvg', () => {
    const host = document.createElement('div');
    render(renderConnectorIconSvg('xlr-3m', { size: 22 }), host);
    const svgEl = host.querySelector('svg');
    expect(svgEl).not.toBeNull();
    expect(svgEl?.getAttribute('width')).toBe('22');
    expect(svgEl?.getAttribute('height')).toBe('22');
    expect(svgEl?.getAttribute('aria-hidden')).toBe('true');
    expect(svgEl?.querySelectorAll('circle').length).toBeGreaterThanOrEqual(4);
  });

  it('renders sm/md/lg interconnect schematic thumbnails for cables, adapters, snakes, and stringers', () => {
    const micCable = {
      signalTypes: ['audio-analog-balanced'],
      lengthFt: 25,
      lengthM: 7.62,
      endA: { form: 'flying' as const, connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
      endB: { form: 'flying' as const, connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
    };
    const sm = renderInterconnectThumbnailMarkup(micCable, DEFAULT_CONNECTOR_TYPES, { size: 38 });
    const md = renderInterconnectThumbnailMarkup(micCable, DEFAULT_CONNECTOR_TYPES, { size: 60 });
    const lg = renderInterconnectThumbnailMarkup(micCable, DEFAULT_CONNECTOR_TYPES, { size: 112 });

    expect(sm).toContain('viewBox="0 0 40 40"');
    expect(md).toContain('viewBox="0 0 60 60"');
    expect(lg).toContain('viewBox="0 0 112 112"');
    expect(lg).toContain('25 ft');

    const host = document.createElement('div');
    render(renderInterconnectThumbnailSvg(micCable, DEFAULT_CONNECTOR_TYPES, { size: 60 }), host);
    expect(host.querySelector('svg')?.getAttribute('width')).toBe('60');

    const diagramHost = document.createElement('div');
    render(renderInterconnectDiagram(micCable, DEFAULT_CONNECTOR_TYPES), diagramHost);
    const inline = diagramHost.querySelector('.sbus-ic-inline');
    expect(inline?.getAttribute('aria-label')).toContain('25 ft');
    expect(diagramHost.querySelectorAll('svg').length).toBe(2);
    expect(diagramHost.textContent).toContain('25 ft');
  });
});
