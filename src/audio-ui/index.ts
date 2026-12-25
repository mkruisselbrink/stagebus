// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Audio-specific Lit UI components (`stagebus/audio-ui`) that depend on
 * `stagebus/dsp`, `stagebus/contracts`, or `stagebus/interconnect`, keeping `stagebus/ui` domain-agnostic.
 */

export {
  renderConnectorIconMarkup,
  renderConnectorIconSvg,
  renderInterconnectDiagram,
  renderInterconnectIconStrip,
  renderInterconnectThumbnailMarkup,
  renderInterconnectThumbnailSvg,
  resolveConnectorIconArchetype,
  sbusInterconnectDiagramCss,
  type ConnectorIconArchetype,
  type ConnectorIconOptions,
  type InterconnectDiagramOptions,
  type InterconnectThumbnailOptions,
  type ResolvedConnectorIcon,
} from './connector-icons.js';
export { SbusConnectorMultiPicker } from './sbus-connector-multi-picker.js';
export { SbusConnectorPicker } from './sbus-connector-picker.js';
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
export { SbusInterconnectEditor } from './sbus-interconnect-editor.js';
export { renderMidTapsEditor, type MidTapsEditorProps } from './sbus-interconnect-midtaps.js';
export { SbusKnob, knobNormToValue, valueToKnobNorm } from './sbus-knob.js';
export { SbusPortListEditor } from './sbus-port-list-editor.js';
export { SbusSignalMultiPicker } from './sbus-signal-multi-picker.js';
export {
  SbusSpeakerAcousticsCard,
  buildFrPolyline,
  buildPolarPolygon,
} from './sbus-speaker-acoustics-card.js';
