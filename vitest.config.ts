// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Vitest configuration for StageBus unit tests. */

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
