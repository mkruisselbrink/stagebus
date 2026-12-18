// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  KILOGRAMS_PER_POUND,
  METERS_PER_FOOT,
  createId,
  downloadTextFile,
  feetToMeters,
  kilogramsToPounds,
  metersToFeet,
  normalizeInstant,
  poundsToKilograms,
  slugify,
  slugifyFilename,
} from './index.js';

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('stagebus/utils', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('createId', () => {
    it('generates unique UUIDs with and without a prefix', () => {
      const a = createId();
      const b = createId();
      expect(a).not.toBe(b);
      expect(a).toMatch(UUID_V4_RE);

      const prefixed = createId('evt');
      expect(prefixed.startsWith('evt-')).toBe(true);
      expect(prefixed.slice(4)).toMatch(UUID_V4_RE);

      expect(createId('   ')).toMatch(UUID_V4_RE);
    });

    it('falls back cleanly when crypto.randomUUID is unavailable', () => {
      vi.stubGlobal('crypto', {
        getRandomValues: (arr: Uint8Array) => {
          for (let i = 0; i < arr.length; i += 1) {
            arr[i] = (i * 17 + 5) & 0xff;
          }
          return arr;
        },
      });
      const id = createId('box');
      expect(id.startsWith('box-')).toBe(true);
      expect(id.slice(4)).toMatch(UUID_V4_RE);
    });

    it('falls back to Math.random when crypto is completely absent', () => {
      vi.stubGlobal('crypto', undefined);
      const id = createId();
      expect(id).toMatch(UUID_V4_RE);
    });
  });

  describe('slugify', () => {
    it('normalizes display strings into lowercase hyphenated slugs', () => {
      expect(slugify('Main PA Left (12" Top)')).toBe('main-pa-left-12-top');
      expect(slugify('  FOH   Console / Stagebox #1  ')).toBe('foh-console-stagebox-1');
      expect(slugify('Café Acoustique — Étage 2')).toBe('cafe-acoustique-etage-2');
    });

    it('returns empty string or custom fallback when input has no alphanumerics', () => {
      expect(slugify('   ---   ')).toBe('');
      expect(slugify('***', 'item')).toBe('item');
    });
  });

  describe('slugifyFilename', () => {
    it('normalizes display names into kebab-case filenames and defaults fallback to "export"', () => {
      expect(slugifyFilename('Main PA Left (12" Top)')).toBe('main-pa-left-12-top');
      expect(slugifyFilename('Café Acoustique — Étage 2')).toBe('cafe-acoustique-etage-2');
      expect(slugifyFilename('   ---   ')).toBe('export');
      expect(slugifyFilename('***', 'venue-patch')).toBe('venue-patch');
    });
  });

  describe('normalizeInstant', () => {
    it('normalizes Date instances and offset ISO strings to canonical UTC ISO-8601', () => {
      expect(normalizeInstant(new Date('2026-07-15T18:30:00Z'))).toBe('2026-07-15T18:30:00.000Z');
      expect(normalizeInstant('2026-07-15T20:30:00+02:00')).toBe('2026-07-15T18:30:00.000Z');
    });

    it('throws on empty or unparseable timestamps', () => {
      expect(() => normalizeInstant('')).toThrow(/Invalid ISO timestamp/);
      expect(() => normalizeInstant('not-a-date')).toThrow(/Invalid ISO timestamp/);
      expect(() => normalizeInstant(new Date(Number.NaN))).toThrow(/Invalid ISO timestamp/);
    });
  });

  describe('downloadTextFile', () => {
    it('safely no-ops when browser DOM globals are absent', () => {
      vi.stubGlobal('document', undefined);
      expect(() => downloadTextFile('{}', 'test.json', 'application/json')).not.toThrow();
    });

    it('creates a Blob URL, clicks an anchor, cleans up, and revokes the URL in browsers', () => {
      const click = vi.fn();
      const remove = vi.fn();
      const appendChild = vi.fn();
      const anchor = {
        href: '',
        download: '',
        style: { display: '' },
        click,
        remove,
      };
      const createElement = vi.fn(() => anchor);
      const createObjectURL = vi.fn(() => 'blob:stagebus-test');
      const revokeObjectURL = vi.fn();
      const createdBlobs: Array<{ parts: readonly string[]; type?: string }> = [];

      class MockBlob {
        constructor(parts: readonly string[], options?: { readonly type?: string }) {
          createdBlobs.push({ parts, type: options?.type });
        }
      }

      vi.stubGlobal('document', { body: { appendChild }, createElement });
      vi.stubGlobal('Blob', MockBlob);
      vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });

      downloadTextFile('{"ok":true}', 'patch.sm-patch.json', 'application/json');

      expect(createdBlobs).toEqual([{ parts: ['{"ok":true}'], type: 'application/json' }]);
      expect(createElement).toHaveBeenCalledWith('a');
      expect(anchor.href).toBe('blob:stagebus-test');
      expect(anchor.download).toBe('patch.sm-patch.json');
      expect(anchor.style.display).toBe('none');
      expect(appendChild).toHaveBeenCalledWith(anchor);
      expect(click).toHaveBeenCalledTimes(1);
      expect(remove).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:stagebus-test');
    });
  });

  describe('metric/imperial conversions', () => {
    it('converts feet and meters accurately and round-trips', () => {
      expect(feetToMeters(1)).toBeCloseTo(METERS_PER_FOOT, 10);
      expect(feetToMeters(10)).toBeCloseTo(3.048, 10);
      expect(metersToFeet(3.048)).toBeCloseTo(10, 10);
      expect(metersToFeet(feetToMeters(42.5))).toBeCloseTo(42.5, 10);
    });

    it('converts pounds and kilograms accurately and round-trips', () => {
      expect(poundsToKilograms(1)).toBeCloseTo(KILOGRAMS_PER_POUND, 10);
      expect(poundsToKilograms(100)).toBeCloseTo(45.359237, 10);
      expect(kilogramsToPounds(45.359237)).toBeCloseTo(100, 10);
      expect(kilogramsToPounds(poundsToKilograms(75.25))).toBeCloseTo(75.25, 10);
    });
  });
});
