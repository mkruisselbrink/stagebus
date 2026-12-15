// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Stage coordinate extraction (`extractWssSpeakerPositions`) and starter scene template
 * (`createGoldenWssProjectTemplate`) for `wss-project-v1` bundles.
 */

import { metersToFeet } from '../utils/units.js';
import type { WssProjectBundle, WssStageSpeakerPosition } from './wss-types.js';

/**
 * Extracts active (non-muted) speaker & sub-array cabinet positions from a `.wss-project.json`
 * bundle and maps them into canonical 2D stage coordinates (feet):
 * - WSS `x` (meters, left/right of center) -> `xFt = stageWidthFt / 2 + metersToFeet(x)`
 * - WSS `y` (meters, depth forward from stage front) -> `yFt = stageDepthFt + metersToFeet(y)`
 */
export function extractWssSpeakerPositions(
  bundle: WssProjectBundle,
  stageWidthFt: number,
  stageDepthFt: number,
): readonly WssStageSpeakerPosition[] {
  const out: WssStageSpeakerPosition[] = [];
  const halfW = stageWidthFt / 2;

  for (const ps of bundle.scene.pointSources) {
    if (ps.muted) continue;
    const baseX = halfW + metersToFeet(ps.position.x);
    const baseY = stageDepthFt + metersToFeet(ps.position.y);
    const elev = Math.max(0, Math.round(metersToFeet(ps.position.z) * 10) / 10);
    out.push({
      wssId: ps.id,
      name: ps.mirrorLeftRight ? `${ps.name} (R)` : ps.name,
      speakerId: ps.speakerId,
      xFt: Math.round(baseX * 10) / 10,
      yFt: Math.round(baseY * 10) / 10,
      elevationFt: elev,
      rotationDeg: ps.orientation.azimuthDeg,
      isSub: false,
    });
    if (ps.mirrorLeftRight && Math.abs(ps.position.x) > 0.01) {
      out.push({
        wssId: `${ps.id}-mirror`,
        name: `${ps.name} (L)`,
        speakerId: ps.speakerId,
        xFt: Math.round((halfW - metersToFeet(ps.position.x)) * 10) / 10,
        yFt: Math.round(baseY * 10) / 10,
        elevationFt: elev,
        rotationDeg: -ps.orientation.azimuthDeg,
        isSub: false,
      });
    }
  }

  for (const sub of bundle.scene.subArrays) {
    if (sub.muted || sub.boxCount <= 0) continue;
    const totalSpanM = (sub.boxCount - 1) * sub.spacingM;
    const rad = (sub.azimuthDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    for (let i = 0; i < sub.boxCount; i += 1) {
      const offsetM = i * sub.spacingM - totalSpanM / 2;
      const xM = sub.origin.x + offsetM * cos;
      const yM = sub.origin.y + offsetM * sin;
      out.push({
        wssId: `${sub.id}-box-${i + 1}`,
        name: sub.boxCount > 1 ? `${sub.name} #${i + 1}` : sub.name,
        speakerId: sub.speakerId,
        xFt: Math.round((halfW + metersToFeet(xM)) * 10) / 10,
        yFt: Math.round((stageDepthFt + metersToFeet(yM)) * 10) / 10,
        elevationFt: Math.max(0, Math.round(metersToFeet(sub.origin.z) * 10) / 10),
        rotationDeg: sub.azimuthDeg,
        isSub: true,
      });
    }
  }

  return out;
}

/** Creates a complete, valid starter `WssProjectBundle` with empty speaker placements. */
export function createGoldenWssProjectTemplate(
  projectId: string,
  projectName: string,
  exportedAtIso: string,
): WssProjectBundle {
  return {
    format: 'wss-project-v1',
    exportedAtIso,
    scene: {
      id: projectId,
      name: projectName,
      driveOffsetDb: -6,
      atmosphere: {
        temperatureCelsius: 20,
        relativeHumidityPercent: 50,
        pressureKpa: 101.325,
      },
      reflectors: [
        {
          id: 'ground-plane',
          normal: { x: 0, y: 0, z: 1 },
          offset: 0,
          reflectionFactor: 0.9,
          enabled: true,
        },
      ],
      bandSelection: {
        kind: 'band-average',
        label: 'Broadband Pink (A-Weighted)',
        minHz: 31.5,
        maxHz: 16000,
        weighting: 'A',
        spectrumShape: 'pink',
      },
      planBounds: { xMin: -5, xMax: 20, yMin: -7, yMax: 7 },
      sectionBounds: { xMin: -5, xMax: 20, zMin: 0, zMax: 6, sliceYM: 0 },
      defaultListenerHeightM: 1.65,
      surfaces: [
        {
          id: 'surf-floor',
          name: 'Main Audience Floor',
          role: 'audience',
          enabled: true,
          xStart: 1.5,
          xEnd: 18.5,
          yCenter: 0,
          widthStart: 12,
          widthEnd: 12,
          zStart: 0,
          zEnd: 0,
          earHeightM: 1.65,
        },
        {
          id: 'surf-stage',
          name: 'Stage Deck',
          role: 'stage',
          enabled: true,
          xStart: -4.2,
          xEnd: -0.8,
          yCenter: 0,
          widthStart: 9,
          widthEnd: 9,
          zStart: 0.9,
          zEnd: 0.9,
          earHeightM: 1.55,
        },
      ],
      dspGroups: [
        {
          id: 'grp-mains',
          name: 'Main PA Tops',
          color: '#38bdf8',
          dsp: {
            gainDb: 0,
            delayMs: 0,
            invertPolarity: false,
            muted: false,
            highPass: { topology: 'linkwitz-riley-24', frequencyHz: 90 },
            lowPass: { topology: 'off', frequencyHz: 120 },
            eqBands: [],
          },
        },
        {
          id: 'grp-fills',
          name: 'Fills',
          color: '#10b981',
          dsp: {
            gainDb: -3,
            delayMs: 0,
            invertPolarity: false,
            muted: false,
            highPass: { topology: 'linkwitz-riley-24', frequencyHz: 100 },
            lowPass: { topology: 'off', frequencyHz: 120 },
            eqBands: [],
          },
        },
        {
          id: 'grp-subs',
          name: 'Subwoofers',
          color: '#f59e0b',
          dsp: {
            gainDb: 0,
            delayMs: 0,
            invertPolarity: false,
            muted: false,
            highPass: { topology: 'butterworth-24', frequencyHz: 32 },
            lowPass: { topology: 'linkwitz-riley-24', frequencyHz: 90 },
            eqBands: [],
          },
        },
      ],
      pointSources: [],
      subArrays: [],
      virtualMics: [
        {
          id: 'mic-foh',
          name: 'FOH Reference',
          color: '#38bdf8',
          position: { x: 12, y: 0, z: 1.65 },
          enabled: true,
        },
      ],
    },
    colormap: {
      palette: 'turbo',
      rangeMode: 'auto-21',
      stepped: false,
      minSplDb: 84,
      maxSplDb: 114,
      isolineStepDb: 3,
      showOutsideSurfaces: true,
    },
    customSpeakers: [],
  };
}
