// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Vitest configuration for StageBus unit tests. */

import { createSbusVitestConfig } from './src/vitest/index.js';

export default createSbusVitestConfig({
  domIncludes: ['src/{ui,audio-ui,charts}/**/*.test.ts', 'src/session/browser/**/*.test.ts'],
  nodeIncludes: ['src/**/*.test.ts'],
});
