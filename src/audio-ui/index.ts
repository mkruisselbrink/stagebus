// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Audio-specific Lit UI components (`stagebus/audio-ui`) that depend on
 * `stagebus/dsp` or `stagebus/contracts`, keeping `stagebus/ui` domain-agnostic.
 */

import '../define/sbus-dsp-chain-editor.js';
import '../define/sbus-knob.js';
import '../define/sbus-speaker-acoustics-card.js';

export {
  CROSSOVER_TOPOLOGY_OPTIONS,
  EQ_FILTER_TYPE_OPTIONS,
  SbusDspChainEditor,
  type DspChainEditorTestIds,
  type DspPatchEventDetail,
  type EqBandAddEventDetail,
  type EqBandPatchEventDetail,
  type EqBandRemoveEventDetail,
} from './sbus-dsp-chain-editor.js';
export { SbusKnob, knobNormToValue, valueToKnobNorm } from './sbus-knob.js';
export {
  SbusSpeakerAcousticsCard,
  buildFrPolyline,
  buildPolarPolygon,
} from './sbus-speaker-acoustics-card.js';
