// Copyright (C) 2026 WebSoundTools Contributors
// SPDX-License-Identifier: MIT

export {
  DualCanvasController,
  type DualCanvasControllerOptions,
  type DualCanvasDimensions,
} from './dual-canvas-controller.js';
export {
  compileGlShader,
  createClampedTexture2D,
  createGlProgram,
} from './gl-shader-utils.js';
export {
  buildRgbaLutBytes,
  evaluateColorStopsRgb,
  parseCssColorToRgba,
  type ColorStopRgb,
  type RgbaFloatTuple,
} from './color-rgba.js';
