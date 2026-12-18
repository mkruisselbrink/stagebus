// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as handoffBarrel from './handoff/index.js';
import * as contractsRoot from './index.js';
import * as patchManifestBarrel from './patch-manifest/index.js';
import * as wssBarrel from './wss/index.js';
import {
  buildImportDeepLink,
  decodeFragmentPayload,
  encodeFragmentPayload,
  isOriginAllowed,
  parseImportDeepLink,
} from './handoff/deep-link.js';
import type { PatchManifestV1 } from './patch-manifest/types.js';
import { isPatchManifestV1, validatePatchManifestV1 } from './patch-manifest/validate.js';
import { WSS_BUILTIN_SPEAKERS, getWssBuiltinSpeakerById } from './wss/builtins.js';
import { createGoldenWssProjectTemplate, extractWssSpeakerPositions } from './wss/positions.js';
import { buildAcousticProfileSummary, parseWssSpeakerJson } from './wss/speaker-parser.js';
import type { WssProjectBundle, WssSpeakerJson } from './wss/types.js';
import { isWssProjectV1, validateWssProjectV1 } from './wss/validate-project.js';
import { isWssSpeakerV1, validateWssSpeakerV1 } from './wss/validate-speaker.js';

const FIXTURES_DIR = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');

function loadFixtureText(filename: string): string {
  return readFileSync(join(FIXTURES_DIR, filename), 'utf8');
}

describe('stagebus/contracts', () => {
  describe('golden fixtures & round-trip validation', () => {
    it('validates and round-trips wss-speaker-v1.golden.json', () => {
      const rawText = loadFixtureText('wss-speaker-v1.golden.json');
      const parsed = JSON.parse(rawText) as unknown;
      const result = validateWssSpeakerV1(parsed);
      expect(result.valid).toBe(true);
      expect(isWssSpeakerV1(parsed)).toBe(true);

      const roundTripped = JSON.parse(JSON.stringify(parsed)) as WssSpeakerJson;
      expect(validateWssSpeakerV1(roundTripped).valid).toBe(true);
      expect(parseWssSpeakerJson(rawText).id).toBe('golden-top-12-90x60');
    });

    it('validates and round-trips wss-project-v1.golden.json (including customSpeakers)', () => {
      const rawText = loadFixtureText('wss-project-v1.golden.json');
      const project = JSON.parse(rawText) as WssProjectBundle;
      const speaker = JSON.parse(loadFixtureText('wss-speaker-v1.golden.json')) as WssSpeakerJson;

      expect(validateWssProjectV1(project).valid).toBe(true);
      expect(isWssProjectV1(project)).toBe(true);

      const withCustom: WssProjectBundle = {
        ...project,
        customSpeakers: [speaker],
      };
      const roundTripped = JSON.parse(JSON.stringify(withCustom)) as unknown;
      expect(validateWssProjectV1(roundTripped).valid).toBe(true);
    });

    it('validates and round-trips patch-manifest-v1.golden.json', () => {
      const rawText = loadFixtureText('patch-manifest-v1.golden.json');
      const manifest = JSON.parse(rawText) as PatchManifestV1;

      const result = validatePatchManifestV1(manifest);
      expect(result.valid).toBe(true);
      expect(isPatchManifestV1(manifest)).toBe(true);

      const roundTripped = JSON.parse(JSON.stringify(manifest)) as PatchManifestV1;
      expect(validatePatchManifestV1(roundTripped).valid).toBe(true);
      expect(roundTripped.devices).toHaveLength(3);
      expect(roundTripped.acts).toHaveLength(2);
      expect(roundTripped.acts[0]!.inputs[1]!.stereoGroupKey).toBe('oh-lr');
      expect(roundTripped.acts[0]!.inputs[1]!.stageboxHop?.channel).toBe(5);
    });
  });

  describe('WSS_BUILTIN_SPEAKERS catalog', () => {
    it('contains all 7 built-in WebSpeakerSim speakers with lightweight acoustic metadata', () => {
      expect(WSS_BUILTIN_SPEAKERS).toHaveLength(7);
      const top12 = getWssBuiltinSpeakerById('builtin-top-12-90x60');
      expect(top12).toBeDefined();
      expect(top12?.category).toBe('point-source');
      expect(top12?.nominalDispersionDeg).toEqual({ horizontal: 90, vertical: 60 });
      expect(top12?.maxContinuousSpl1mDb).toBe(132);

      const sub218 = getWssBuiltinSpeakerById('builtin-sub-218-reflex');
      expect(sub218).toBeDefined();
      expect(sub218?.category).toBe('subwoofer');
      expect(sub218?.passbandHz).toEqual({ low3dB: 30, high3dB: 105 });

      expect(getWssBuiltinSpeakerById('does-not-exist')).toBeUndefined();
    });
  });

  describe('parseWssSpeakerJson & buildAcousticProfileSummary', () => {
    it('builds AcousticProfileSummary for quadrant symmetry golden speaker', () => {
      const speaker = parseWssSpeakerJson(loadFixtureText('wss-speaker-v1.golden.json'));
      const summary = buildAcousticProfileSummary(speaker);

      expect(summary.summaryVersion).toBe(1);
      expect(summary.speakerId).toBe('golden-top-12-90x60');
      expect(summary.symmetry).toBe('quadrant');
      expect(summary.onAxis.frequenciesHz).toEqual([250, 500, 1000, 2000, 4000, 8000]);
      expect(summary.horizontalPolar).toHaveLength(6);
      expect(summary.verticalPolar).toHaveLength(6);
      // 4 polar angles [0, 30, 60, 90] -> [-90, -60, -30, 0, 30, 60, 90] (7 points)
      expect(summary.horizontalPolar[2]!.anglesDeg).toEqual([-90, -60, -30, 0, 30, 60, 90]);
      expect(summary.horizontalPolar[2]!.attenuationDb).toEqual([-10, -5.5, -2, 0, -2, -5.5, -10]);
      expect(summary.verticalPolar[2]!.attenuationDb).toEqual([
        -13, -7.8, -3.2, 0, -3.2, -7.8, -13,
      ]);
    });

    it('handles axial and none (asymmetric full-360) balloon symmetries', () => {
      const base = parseWssSpeakerJson(loadFixtureText('wss-speaker-v1.golden.json'));

      const axialSpeaker: WssSpeakerJson = {
        ...base,
        balloon: {
          frequenciesHz: [1000],
          symmetry: 'axial',
          polarAnglesDeg: [0, 60],
          meridianAnglesDeg: [0],
          onAxisMagDb: [99],
          onAxisPhaseRad: [0],
          attenuationDb: [0, -6],
        },
      };
      const axialSummary = buildAcousticProfileSummary(axialSpeaker);
      expect(axialSummary.horizontalPolar[0]!.attenuationDb).toEqual([-6, 0, -6]);
      expect(axialSummary.verticalPolar[0]!.attenuationDb).toEqual([-6, 0, -6]);

      // Full-360 ('none') with distinct 0, 90, 180, 270 meridians
      const noneSpeaker: WssSpeakerJson = {
        ...base,
        balloon: {
          frequenciesHz: [1000],
          symmetry: 'none',
          polarAnglesDeg: [0, 60],
          meridianAnglesDeg: [0, 90, 180, 270],
          onAxisMagDb: [99],
          onAxisPhaseRad: [0],
          attenuationDb: [
            0,
            -4, // 0 deg (+H)
            0,
            -5, // 90 deg (+V)
            0,
            -7, // 180 deg (-H)
            0,
            -9, // 270 deg (-V)
          ],
        },
      };
      const noneSummary = buildAcousticProfileSummary(noneSpeaker);
      expect(noneSummary.horizontalPolar[0]!.attenuationDb).toEqual([-7, 0, -4]);
      expect(noneSummary.verticalPolar[0]!.attenuationDb).toEqual([-9, 0, -5]);
    });

    it('rejects malformed speaker JSON payloads', () => {
      expect(() => parseWssSpeakerJson('{}')).toThrow(/missing required name or balloon/);
      expect(() =>
        parseWssSpeakerJson(JSON.stringify({ format: 'wss-speaker-v2', name: 'Bad', balloon: {} })),
      ).toThrow(/Unsupported speaker format/);

      const broken = JSON.parse(loadFixtureText('wss-speaker-v1.golden.json')) as Record<
        string,
        unknown
      >;
      (broken.balloon as Record<string, unknown>).attenuationDb = [0, -1];
      expect(() => parseWssSpeakerJson(JSON.stringify(broken))).toThrow(/attenuationDb length/);
    });
  });

  describe('extractWssSpeakerPositions & createGoldenWssProjectTemplate', () => {
    it('extracts mirrored point sources and expanded sub-array cabinet positions in feet', () => {
      const bundle = JSON.parse(loadFixtureText('wss-project-v1.golden.json')) as WssProjectBundle;
      const positions = extractWssSpeakerPositions(bundle, 40, 24);

      // 1 mirrored top -> 2 entries (R & L), 2-box sub array -> 2 entries = 4 total
      expect(positions).toHaveLength(4);

      const mainR = positions.find((p) => p.wssId === 'ps-main-top');
      const mainL = positions.find((p) => p.wssId === 'ps-main-top-mirror');
      expect(mainR).toEqual({
        wssId: 'ps-main-top',
        name: 'Main Top (R)',
        speakerId: 'builtin-top-12-90x60',
        xFt: 30,
        yFt: 24,
        elevationFt: 8,
        rotationDeg: -10,
        isSub: false,
      });
      expect(mainL).toEqual({
        wssId: 'ps-main-top-mirror',
        name: 'Main Top (L)',
        speakerId: 'builtin-top-12-90x60',
        xFt: 10,
        yFt: 24,
        elevationFt: 8,
        rotationDeg: 10,
        isSub: false,
      });

      const sub1 = positions.find((p) => p.wssId === 'sub-center-arc-box-1');
      const sub2 = positions.find((p) => p.wssId === 'sub-center-arc-box-2');
      expect(sub1?.xFt).toBe(18);
      expect(sub1?.yFt).toBe(26);
      expect(sub1?.isSub).toBe(true);
      expect(sub2?.xFt).toBe(22);
      expect(sub2?.yFt).toBe(26);
    });

    it('creates a valid starter project template', () => {
      const template = createGoldenWssProjectTemplate(
        'proj-starter',
        'Starter Venue',
        '2026-07-15T18:00:00.000Z',
      );
      expect(validateWssProjectV1(template).valid).toBe(true);
      expect(extractWssSpeakerPositions(template, 40, 24)).toEqual([]);
    });
  });

  describe('negative validator diagnostics', () => {
    it('reports detailed path issues for invalid wss-speaker-v1 payloads', () => {
      const speaker = JSON.parse(loadFixtureText('wss-speaker-v1.golden.json')) as Record<
        string,
        unknown
      >;
      speaker.category = 'line-array';
      speaker.dimensionsMeters = { width: -1, height: 0.5, depth: 0.5 };
      (speaker.balloon as Record<string, unknown>).attenuationDb = [0];

      const res = validateWssSpeakerV1(speaker);
      expect(res.valid).toBe(false);
      if (!res.valid) {
        const paths = res.issues.map((i) => i.path);
        expect(paths).toContain('category');
        expect(paths).toContain('dimensionsMeters.width');
        expect(paths).toContain('balloon.attenuationDb');
      }
    });

    it('reports detailed path issues for invalid wss-project-v1 payloads', () => {
      const project = JSON.parse(loadFixtureText('wss-project-v1.golden.json')) as Record<
        string,
        unknown
      >;
      project.format = 'wrong-format';
      project.exportedAtIso = 'not-a-timestamp';
      (project.colormap as Record<string, unknown>).isolineStepDb = 5;

      const res = validateWssProjectV1(project);
      expect(res.valid).toBe(false);
      if (!res.valid) {
        const paths = res.issues.map((i) => i.path);
        expect(paths).toContain('format');
        expect(paths).toContain('exportedAtIso');
        expect(paths).toContain('colormap.isolineStepDb');
      }
    });

    it('reports detailed path issues for invalid patch-manifest-v1 payloads', () => {
      const manifest = JSON.parse(loadFixtureText('patch-manifest-v1.golden.json')) as Record<
        string,
        unknown
      >;
      const acts = manifest.acts as Array<Record<string, unknown>>;
      const inputs = acts[0]!.inputs as Array<Record<string, unknown>>;
      inputs[0]!.channelNumber = 0;
      inputs[0]!.phantom48v = 'yes';
      inputs[0]!.stageboxHop = {
        deviceId: '',
        deviceLabel: 'SB',
        role: 'invalid-role',
        channel: -2,
      };

      const res = validatePatchManifestV1(manifest);
      expect(res.valid).toBe(false);
      if (!res.valid) {
        const paths = res.issues.map((i) => i.path);
        expect(paths).toContain('acts[0].inputs[0].channelNumber');
        expect(paths).toContain('acts[0].inputs[0].phantom48v');
        expect(paths).toContain('acts[0].inputs[0].stageboxHop.deviceId');
        expect(paths).toContain('acts[0].inputs[0].stageboxHop.role');
        expect(paths).toContain('acts[0].inputs[0].stageboxHop.channel');
      }
    });
  });

  describe('cross-origin URL/API handoff helpers', () => {
    const ALLOWED_TARGETS = ['https://wss.soundtools.example', 'https://wmd.soundtools.example'];
    const ALLOWED_APIS = ['https://sm.soundtools.example'];

    it('validates origins strictly and rejects non-HTTP(S) schemes', () => {
      expect(isOriginAllowed('https://wss.soundtools.example/app?a=1', ALLOWED_TARGETS)).toBe(true);
      expect(isOriginAllowed('https://evil.example/app', ALLOWED_TARGETS)).toBe(false);
      expect(isOriginAllowed('javascript:alert(1)', ALLOWED_TARGETS)).toBe(false);
      expect(isOriginAllowed('data:text/html,hi', ALLOWED_TARGETS)).toBe(false);
      expect(isOriginAllowed('https://wss.soundtools.example', [])).toBe(false);
    });

    it('encodes and decodes Unicode JSON fragment payloads losslessly', () => {
      const payload = {
        format: 'patch-manifest-v1',
        label: 'Main Top (90°×60°) — Café Stage 🎛️',
        channels: [1, 2, 3],
      };
      const encoded = encodeFragmentPayload(payload);
      expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(decodeFragmentPayload<typeof payload>(encoded)).toEqual(payload);
    });

    it('enforces fragment payload length limits and rejects malformed payloads', () => {
      expect(() => encodeFragmentPayload({ data: 'x'.repeat(200) }, 50)).toThrow(/exceeds limit/);
      expect(() => decodeFragmentPayload('')).toThrow(/empty/);
      expect(() => decodeFragmentPayload('!!!invalid!!!')).toThrow(/length/);
      expect(() => decodeFragmentPayload('!!!!invalid!')).toThrow(/Invalid character/);
    });

    it('builds and parses origin-validated deep links with API URLs and fragment payloads', () => {
      const manifest = JSON.parse(
        loadFixtureText('patch-manifest-v1.golden.json'),
      ) as PatchManifestV1;

      const deepLink = buildImportDeepLink({
        targetAppUrl: 'https://wmd.soundtools.example/',
        allowedTargetOrigins: ALLOWED_TARGETS,
        importUrl: 'https://sm.soundtools.example/api/events/evt-1/export/patch?sig=abc',
        returnUrl: 'https://sm.soundtools.example/api/events/evt-1/import/patch?sig=def',
        allowedApiOrigins: ALLOWED_APIS,
        format: 'patch-manifest-v1',
        fragmentPayload: manifest,
      });

      const parsed = parseImportDeepLink(deepLink, { allowedApiOrigins: ALLOWED_APIS });
      expect(parsed.importUrl).toBe(
        'https://sm.soundtools.example/api/events/evt-1/export/patch?sig=abc',
      );
      expect(parsed.returnUrl).toBe(
        'https://sm.soundtools.example/api/events/evt-1/import/patch?sig=def',
      );
      expect(parsed.format).toBe('patch-manifest-v1');
      expect(parsed.hasPayload).toBe(true);
      expect(validatePatchManifestV1(parsed.fragmentPayload).valid).toBe(true);
    });

    it('rejects disallowed target or API origins during build and parse', () => {
      expect(() =>
        buildImportDeepLink({
          targetAppUrl: 'https://untrusted.example/',
          allowedTargetOrigins: ALLOWED_TARGETS,
        }),
      ).toThrow(/Target app origin is not in allowedTargetOrigins/);

      expect(() =>
        buildImportDeepLink({
          targetAppUrl: 'https://wss.soundtools.example/',
          allowedTargetOrigins: ALLOWED_TARGETS,
          importUrl: 'https://evil.example/export',
          allowedApiOrigins: ALLOWED_APIS,
        }),
      ).toThrow(/importUrl origin is not in allowedApiOrigins/);

      const maliciousUrl =
        'https://wss.soundtools.example/?importUrl=https%3A%2F%2Fevil.example%2Fsteal';
      expect(() => parseImportDeepLink(maliciousUrl, { allowedApiOrigins: ALLOWED_APIS })).toThrow(
        /Disallowed importUrl origin/,
      );

      const maliciousReturnUrl =
        'https://wss.soundtools.example/?returnUrl=https%3A%2F%2Fevil.example%2Fexfil';
      expect(() =>
        parseImportDeepLink(maliciousReturnUrl, { allowedApiOrigins: ALLOWED_APIS }),
      ).toThrow(/Disallowed returnUrl origin/);
    });
  });

  describe('subpath and root barrel re-exports', () => {
    it('re-exports runtime contract APIs from root and subpath index barrels', () => {
      expect(wssBarrel.WSS_BUILTIN_SPEAKERS).toBe(WSS_BUILTIN_SPEAKERS);
      expect(wssBarrel.getWssBuiltinSpeakerById).toBe(getWssBuiltinSpeakerById);
      expect(wssBarrel.parseWssSpeakerJson).toBe(parseWssSpeakerJson);
      expect(wssBarrel.buildAcousticProfileSummary).toBe(buildAcousticProfileSummary);
      expect(wssBarrel.extractWssSpeakerPositions).toBe(extractWssSpeakerPositions);
      expect(wssBarrel.createGoldenWssProjectTemplate).toBe(createGoldenWssProjectTemplate);
      expect(wssBarrel.validateWssSpeakerV1).toBe(validateWssSpeakerV1);
      expect(wssBarrel.isWssSpeakerV1).toBe(isWssSpeakerV1);
      expect(wssBarrel.validateWssProjectV1).toBe(validateWssProjectV1);
      expect(wssBarrel.isWssProjectV1).toBe(isWssProjectV1);

      expect(patchManifestBarrel.validatePatchManifestV1).toBe(validatePatchManifestV1);
      expect(patchManifestBarrel.isPatchManifestV1).toBe(isPatchManifestV1);

      expect(handoffBarrel.buildImportDeepLink).toBe(buildImportDeepLink);
      expect(handoffBarrel.parseImportDeepLink).toBe(parseImportDeepLink);
      expect(handoffBarrel.encodeFragmentPayload).toBe(encodeFragmentPayload);
      expect(handoffBarrel.decodeFragmentPayload).toBe(decodeFragmentPayload);
      expect(handoffBarrel.isOriginAllowed).toBe(isOriginAllowed);

      expect(contractsRoot.WSS_BUILTIN_SPEAKERS).toBe(WSS_BUILTIN_SPEAKERS);
      expect(contractsRoot.validateWssSpeakerV1).toBe(validateWssSpeakerV1);
      expect(contractsRoot.validateWssProjectV1).toBe(validateWssProjectV1);
      expect(contractsRoot.validatePatchManifestV1).toBe(validatePatchManifestV1);
      expect(contractsRoot.buildImportDeepLink).toBe(buildImportDeepLink);
    });
  });
});
