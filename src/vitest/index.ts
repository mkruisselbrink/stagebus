// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared Vitest configuration preset (`stagebus/vitest`) separating Node-only
 * tests from `happy-dom` UI/canvas/chart component tests via `test.projects`.
 */

import { configDefaults, defineConfig, type ViteUserConfig } from 'vitest/config';

/** Default glob patterns for DOM-dependent component tests executed in `happy-dom`. */
export const SBUS_DEFAULT_DOM_TEST_INCLUDES = [
  'src/{ui,audio-ui,charts}/**/*.test.ts',
  'apps/**/src/ui/**/*.test.ts',
  'packages/ui/src/**/*.test.ts',
] as const;

/** Options configuring {@link createSbusVitestConfig}. */
export interface SbusVitestConfigOptions {
  /** Glob patterns routed to the `happy-dom` test project. Defaults to {@link SBUS_DEFAULT_DOM_TEST_INCLUDES}. */
  readonly domIncludes?: readonly string[];
  /** Glob patterns routed to the `node` test project (excluding `domIncludes`). Defaults to all `.test.ts` files under `src`. */
  readonly nodeIncludes?: readonly string[];
  /** Allow projects with zero matching test files to pass without failing. */
  readonly passWithNoTests?: boolean;
}

/**
 * Builds a Vitest configuration with separate `node` and `happy-dom` projects so
 * Node/Worker modules run without DOM globals while UI tests receive `happy-dom`.
 */
export function createSbusVitestConfig(options: SbusVitestConfigOptions = {}): ViteUserConfig {
  const domIncludes = [...(options.domIncludes ?? SBUS_DEFAULT_DOM_TEST_INCLUDES)];
  const nodeIncludes = [...(options.nodeIncludes ?? ['src/**/*.test.ts'])];
  const passWithNoTestsOption =
    options.passWithNoTests !== undefined ? { passWithNoTests: options.passWithNoTests } : {};

  return defineConfig({
    test: {
      ...passWithNoTestsOption,
      projects: [
        {
          test: {
            name: 'node',
            environment: 'node',
            include: nodeIncludes,
            exclude: [...configDefaults.exclude, ...domIncludes],
            ...passWithNoTestsOption,
          },
        },
        {
          test: {
            name: 'happy-dom',
            environment: 'happy-dom',
            include: domIncludes,
            exclude: [...configDefaults.exclude],
            ...passWithNoTestsOption,
          },
        },
      ],
    },
  });
}
