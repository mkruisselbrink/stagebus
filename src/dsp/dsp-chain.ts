// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Complete per-group / virtual EQ DSP chain model (`SourceDspConfig`):
 * Gain, Electronic Delay, Polarity Inversion, Mute, HPF/LPF Crossovers, and Parametric EQ bands.
 */

import {
  type BiquadCoefficients,
  type BiquadFilterType,
  type BiquadSpec,
  type ComplexSample,
  DSP_REFERENCE_SAMPLE_RATE_HZ,
  designBiquad,
  evaluateBiquadCascade,
} from './biquad.js';
import { type CrossoverFilterConfig, designCrossoverSections } from './crossovers.js';

/** Single parametric EQ filter band in a source DSP chain. */
export interface ParametricEqBand {
  readonly id: string;
  readonly enabled: boolean;
  readonly type: BiquadFilterType;
  readonly frequencyHz: number;
  readonly gainDb: number;
  readonly q: number;
}

/** Complete per-group or virtual source DSP processing configuration. */
export interface SourceDspConfig {
  readonly gainDb: number;
  readonly delayMs: number;
  readonly invertPolarity: boolean;
  readonly muted: boolean;
  readonly highPass: CrossoverFilterConfig;
  readonly lowPass: CrossoverFilterConfig;
  readonly eqBands: readonly ParametricEqBand[];
}

/** Partial update patch for {@link SourceDspConfig}, allowing partial crossover edits. */
export type SourceDspConfigPatch = Partial<Omit<SourceDspConfig, 'highPass' | 'lowPass'>> & {
  readonly highPass?: Partial<CrossoverFilterConfig>;
  readonly lowPass?: Partial<CrossoverFilterConfig>;
};

/** Neutral default {@link SourceDspConfig} with flat gain, zero delay, and bypassed filters. */
export const DEFAULT_SOURCE_DSP_CONFIG: SourceDspConfig = {
  gainDb: 0,
  delayMs: 0,
  invertPolarity: false,
  muted: false,
  highPass: { topology: 'off', frequencyHz: 80 },
  lowPass: { topology: 'off', frequencyHz: 120 },
  eqBands: [],
};

/** Precompiled DSP chain holding signed gain, delay in seconds, and biquad sections. */
export interface CompiledDspChain {
  readonly muted: boolean;
  readonly linearGainSigned: number;
  readonly delaySeconds: number;
  readonly sections: readonly BiquadCoefficients[];
}

/** Converts a {@link BiquadSpec} into a {@link ParametricEqBand} with a 1-based band ID. */
export function biquadSpecToEqBand(spec: BiquadSpec, index: number): ParametricEqBand {
  return {
    id: `band-${index + 1}`,
    enabled: spec.enabled !== false,
    type: spec.type,
    frequencyHz: spec.frequency,
    gainDb: spec.gainDb ?? 0,
    q: spec.q ?? Math.SQRT1_2,
  };
}

/** Converts a {@link ParametricEqBand} into a {@link BiquadSpec}. */
export function eqBandToBiquadSpec(band: ParametricEqBand): BiquadSpec {
  return {
    type: band.type,
    frequency: band.frequencyHz,
    q: band.q,
    gainDb: band.gainDb,
    enabled: band.enabled,
  };
}

/**
 * Compiles a `SourceDspConfig` into its biquad cascade once for fast multi-bin evaluation.
 */
export function compileDspChain(
  groupDsp: SourceDspConfig,
  trim?: { gainDb?: number; delayMs?: number; invertPolarity?: boolean; muted?: boolean },
  sampleRateHz: number = DSP_REFERENCE_SAMPLE_RATE_HZ,
): CompiledDspChain {
  const muted = groupDsp.muted || Boolean(trim?.muted);
  const totalGainDb = groupDsp.gainDb + (trim?.gainDb ?? 0);
  const invert = groupDsp.invertPolarity !== Boolean(trim?.invertPolarity);
  const linearGainSigned = (invert ? -1 : 1) * Math.pow(10, totalGainDb / 20);
  const delaySeconds = (groupDsp.delayMs + (trim?.delayMs ?? 0)) * 1e-3;

  const sections: BiquadCoefficients[] = [
    ...designCrossoverSections('highpass', groupDsp.highPass, sampleRateHz),
    ...designCrossoverSections('lowpass', groupDsp.lowPass, sampleRateHz),
  ];

  for (const band of groupDsp.eqBands) {
    if (!band.enabled) continue;
    sections.push(designBiquad(band.type, band.frequencyHz, band.q, band.gainDb, sampleRateHz));
  }

  return {
    muted,
    linearGainSigned,
    delaySeconds,
    sections,
  };
}

/**
 * Evaluates a compiled DSP chain at `frequencyHz`, including gain, polarity, electronic delay,
 * crossovers, and parametric EQ.
 */
export function evaluateCompiledDspAtFrequency(
  chain: CompiledDspChain,
  frequencyHz: number,
  sampleRateHz: number = DSP_REFERENCE_SAMPLE_RATE_HZ,
): ComplexSample {
  if (chain.muted) {
    return { re: 0, im: 0 };
  }

  const filterH = evaluateBiquadCascade(chain.sections, frequencyHz, sampleRateHz);
  const delayPhase = -2 * Math.PI * frequencyHz * chain.delaySeconds;
  const rotRe = Math.cos(delayPhase) * chain.linearGainSigned;
  const rotIm = Math.sin(delayPhase) * chain.linearGainSigned;

  return {
    re: filterH.re * rotRe - filterH.im * rotIm,
    im: filterH.re * rotIm + filterH.im * rotRe,
  };
}
