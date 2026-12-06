// Copyright (C) 2026 WebSoundTools Contributors
// SPDX-License-Identifier: MIT

/**
 * Public entry point for dual-canvas Lit controller, WebGL2 shader helpers, and color utilities.
 */

export {
  DualCanvasController,
  type DualCanvasControllerOptions,
  type DualCanvasDimensions,
} from './dual-canvas-controller.js';
export { compileGlShader, createClampedTexture2D, createGlProgram } from './gl-shader-utils.js';
export {
  buildRgbaLutBytes,
  evaluateColorStopsRgb,
  parseCssColorToRgba,
  type ColorStopRgb,
  type RgbaFloatTuple,
} from './color-rgba.js';
