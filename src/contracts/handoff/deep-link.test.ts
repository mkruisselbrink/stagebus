// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
  buildImportDeepLink,
  decodeFragmentPayload,
  encodeFragmentPayload,
  isOriginAllowed,
  parseImportDeepLink,
} from './deep-link.js';

describe('contracts/handoff/deep-link', () => {
  const ALLOWED_TARGETS = [
    'https://wss.soundtools.example',
    'https://wmd.soundtools.example:8443',
    'http://localhost:5173',
  ];
  const ALLOWED_APIS = ['https://sm.soundtools.example', 'http://localhost:4100'];

  describe('isOriginAllowed', () => {
    it('matches normalized HTTP(S) origins regardless of path, query, or casing', () => {
      expect(isOriginAllowed('HTTPS://WSS.SOUNDTOOLS.EXAMPLE/app?x=1#hash', ALLOWED_TARGETS)).toBe(
        true,
      );
      expect(isOriginAllowed('https://wss.soundtools.example:443/open', ALLOWED_TARGETS)).toBe(
        true,
      );
      expect(isOriginAllowed('https://wmd.soundtools.example:8443/desk', ALLOWED_TARGETS)).toBe(
        true,
      );
      expect(isOriginAllowed('http://localhost:5173/index.html', ALLOWED_TARGETS)).toBe(true);
    });

    it('rejects mismatched hosts, ports, schemes, invalid URLs, and empty allowlists', () => {
      expect(isOriginAllowed('https://wmd.soundtools.example/desk', ALLOWED_TARGETS)).toBe(false);
      expect(isOriginAllowed('http://wss.soundtools.example/app', ALLOWED_TARGETS)).toBe(false);
      expect(isOriginAllowed('https://evil.example/app', ALLOWED_TARGETS)).toBe(false);
      expect(isOriginAllowed('javascript:alert(1)', ALLOWED_TARGETS)).toBe(false);
      expect(isOriginAllowed('data:text/plain,hello', ALLOWED_TARGETS)).toBe(false);
      expect(isOriginAllowed('file:///etc/passwd', ALLOWED_TARGETS)).toBe(false);
      expect(isOriginAllowed('not a url', ALLOWED_TARGETS)).toBe(false);
      expect(isOriginAllowed('https://wss.soundtools.example', [])).toBe(false);
      expect(isOriginAllowed('https://wss.soundtools.example', ['not-a-valid-origin'])).toBe(false);
    });
  });

  describe('encodeFragmentPayload & decodeFragmentPayload', () => {
    it('round-trips arbitrary JSON values including Unicode, arrays, and primitives', () => {
      const cases: unknown[] = [
        { name: 'Café Stage 🎛️', bands: [31.5, 1000, 16000], nested: { active: true } },
        [1, 'two', false, null],
        'plain-string',
        42,
        false,
        null,
      ];

      for (const sample of cases) {
        const encoded = encodeFragmentPayload(sample);
        expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
        expect(encoded).not.toMatch(/[+/=]/);
        expect(decodeFragmentPayload(encoded)).toEqual(sample);
      }
    });

    it('enforces maxLength on both encode and decode', () => {
      const payload = { msg: 'hello world' };
      const encoded = encodeFragmentPayload(payload);
      expect(encodeFragmentPayload(payload, encoded.length)).toBe(encoded);
      expect(decodeFragmentPayload(encoded, encoded.length)).toEqual(payload);

      expect(() => encodeFragmentPayload(payload, encoded.length - 1)).toThrow(/exceeds limit/);
      expect(() => decodeFragmentPayload(encoded, encoded.length - 1)).toThrow(/exceeds limit/);
    });

    it('rejects non-JSON-serializable payloads on encode', () => {
      expect(() => encodeFragmentPayload(undefined)).toThrow(/not JSON-serializable/);
      expect(() => encodeFragmentPayload(() => 1)).toThrow(/not JSON-serializable/);
      const cyclic: Record<string, unknown> = {};
      cyclic.self = cyclic;
      expect(() => encodeFragmentPayload(cyclic)).toThrow();
    });

    it('rejects empty, malformed base64url, invalid UTF-8, and invalid JSON on decode', () => {
      expect(() => decodeFragmentPayload('   ')).toThrow(/empty/);
      expect(() => decodeFragmentPayload('A')).toThrow(/Invalid base64url payload length/);
      expect(() => decodeFragmentPayload('ab+d')).toThrow(/Invalid character in base64url/);
      expect(() => decodeFragmentPayload('ab==')).toThrow(/Invalid character in base64url/);

      // Valid base64url encoding of invalid UTF-8 bytes [0xff, 0xfe] -> __4
      expect(() => decodeFragmentPayload('__4')).toThrow();

      // Valid base64url encoding of non-JSON UTF-8 "{bad" -> e2JhZA
      expect(() => decodeFragmentPayload('e2JhZA')).toThrow();
    });
  });

  describe('buildImportDeepLink & parseImportDeepLink', () => {
    it('builds and parses a deep link preserving base query params and all transport fields', () => {
      const link = buildImportDeepLink({
        targetAppUrl: 'https://wss.soundtools.example/workspace?tab=scene',
        allowedTargetOrigins: ALLOWED_TARGETS,
        importUrl: 'https://sm.soundtools.example/api/export?token=123',
        returnUrl: 'http://localhost:4100/api/return',
        allowedApiOrigins: ALLOWED_APIS,
        format: 'wss-project-v1',
        fragmentPayload: { sceneId: 'scn-1', label: 'Main Stage — 90°' },
      });

      const parsedUrl = new URL(link);
      expect(parsedUrl.searchParams.get('tab')).toBe('scene');
      expect(parsedUrl.hash.startsWith('#payload=')).toBe(true);

      const decoded = parseImportDeepLink(link, { allowedApiOrigins: ALLOWED_APIS });
      expect(decoded).toEqual({
        importUrl: 'https://sm.soundtools.example/api/export?token=123',
        returnUrl: 'http://localhost:4100/api/return',
        format: 'wss-project-v1',
        fragmentPayload: { sceneId: 'scn-1', label: 'Main Stage — 90°' },
        hasPayload: true,
      });
    });

    it('handles deep links without API URLs, format, or fragment payload', () => {
      const link = buildImportDeepLink({
        targetAppUrl: 'http://localhost:5173/',
        allowedTargetOrigins: ALLOWED_TARGETS,
      });

      expect(parseImportDeepLink(link, { allowedApiOrigins: [] })).toEqual({
        importUrl: null,
        returnUrl: null,
        format: null,
        fragmentPayload: null,
        hasPayload: false,
      });
    });

    it('ignores blank importUrl/returnUrl query params and extracts payload among other hash params', () => {
      const encoded = encodeFragmentPayload({ ok: true });
      const url = `https://wss.soundtools.example/?importUrl=%20%20&returnUrl=&format=wss-speaker-v1#view=3d&payload=${encoded}`;

      expect(parseImportDeepLink(url, { allowedApiOrigins: [] })).toEqual({
        importUrl: null,
        returnUrl: null,
        format: 'wss-speaker-v1',
        fragmentPayload: { ok: true },
        hasPayload: true,
      });
    });

    it('rejects disallowed target, import, or return origins and enforces maxFragmentLength', () => {
      expect(() =>
        buildImportDeepLink({
          targetAppUrl: 'https://evil.example/app',
          allowedTargetOrigins: ALLOWED_TARGETS,
        }),
      ).toThrow(/Target app origin is not in allowedTargetOrigins/);

      expect(() =>
        buildImportDeepLink({
          targetAppUrl: 'https://wss.soundtools.example/',
          allowedTargetOrigins: ALLOWED_TARGETS,
          importUrl: 'https://sm.soundtools.example/export',
        }),
      ).toThrow(/importUrl origin is not in allowedApiOrigins/);

      expect(() =>
        buildImportDeepLink({
          targetAppUrl: 'https://wss.soundtools.example/',
          allowedTargetOrigins: ALLOWED_TARGETS,
          returnUrl: 'https://evil.example/return',
          allowedApiOrigins: ALLOWED_APIS,
        }),
      ).toThrow(/returnUrl origin is not in allowedApiOrigins/);

      expect(() =>
        buildImportDeepLink({
          targetAppUrl: 'https://wss.soundtools.example/',
          allowedTargetOrigins: ALLOWED_TARGETS,
          fragmentPayload: { long: 'a'.repeat(100) },
          maxFragmentLength: 32,
        }),
      ).toThrow(/exceeds limit/);

      const linkWithPayload = buildImportDeepLink({
        targetAppUrl: 'https://wss.soundtools.example/',
        allowedTargetOrigins: ALLOWED_TARGETS,
        fragmentPayload: { long: 'a'.repeat(100) },
      });
      expect(() =>
        parseImportDeepLink(linkWithPayload, {
          allowedApiOrigins: ALLOWED_APIS,
          maxFragmentLength: 32,
        }),
      ).toThrow(/exceeds limit/);

      expect(() =>
        parseImportDeepLink('https://wss.soundtools.example/?importUrl=javascript%3Aalert(1)', {
          allowedApiOrigins: ALLOWED_APIS,
        }),
      ).toThrow(/Disallowed importUrl origin/);

      expect(() =>
        parseImportDeepLink(
          'https://wss.soundtools.example/?returnUrl=https%3A%2F%2Fevil.example%2Fx',
          { allowedApiOrigins: ALLOWED_APIS },
        ),
      ).toThrow(/Disallowed returnUrl origin/);
    });
  });
});
