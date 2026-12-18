// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared Vitest configuration preset (`stagebus/vitest`) separating Node-only
 * tests from `happy-dom` UI/canvas/chart component tests via `test.projects`.
 */

import {
  configDefaults,
  defineConfig,
  type TestProjectConfiguration,
  type TestProjectInlineConfiguration,
  type ViteUserConfig,
} from 'vitest/config';

/** Default glob patterns for DOM-dependent component tests executed in `happy-dom`. */
export const SBUS_DEFAULT_DOM_TEST_INCLUDES = [
  'src/{ui,audio-ui,charts}/**/*.test.ts',
  'apps/**/src/ui/**/*.test.ts',
  'packages/ui/src/**/*.test.ts',
] as const;

/** Options configuring {@link createSbusVitestProjects}. */
export interface SbusVitestProjectsOptions {
  /** Glob patterns routed to the `happy-dom` test project. Defaults to {@link SBUS_DEFAULT_DOM_TEST_INCLUDES}. */
  readonly domIncludes?: readonly string[];
  /** Glob patterns routed to the `node` test project (excluding `domIncludes`). Defaults to all `.test.ts` files under `src`. */
  readonly nodeIncludes?: readonly string[];
  /** Additional glob patterns excluded from both `node` and `happy-dom` projects (appended to `configDefaults.exclude`). */
  readonly exclude?: readonly string[];
  /** Optional workspace root directory passed to each generated inline project (e.g. `'./app'`). */
  readonly root?: string;
  /** Optional prefix for project names (e.g. `'app'` yields `'app:node'` and `'app:happy-dom'`). */
  readonly namePrefix?: string;
  /** Optional Vite/Vitest config inheritance for each generated inline project (`extends` in Vitest). */
  readonly extends?: string | boolean;
  /** Allow projects with zero matching test files to pass without failing. */
  readonly passWithNoTests?: boolean;
}

/** Options configuring {@link createSbusVitestConfig}. */
export interface SbusVitestConfigOptions extends SbusVitestProjectsOptions {
  /**
   * Additional Vitest projects (workspace globs such as `'packages/*'`, sub-project paths,
   * or inline project configs) appended after the `node` and `happy-dom` projects.
   */
  readonly extraProjects?: readonly TestProjectConfiguration[];
}

/**
 * Builds the `node` and `happy-dom` inline Vitest project definitions so multi-workspace
 * root configs can spread them into `test.projects` alongside other workspace projects.
 */
export function createSbusVitestProjects(
  options: SbusVitestProjectsOptions = {},
): TestProjectInlineConfiguration[] {
  const domIncludes = [...(options.domIncludes ?? SBUS_DEFAULT_DOM_TEST_INCLUDES)];
  const nodeIncludes = [...(options.nodeIncludes ?? ['src/**/*.test.ts'])];
  const baseExclude = [...configDefaults.exclude, ...(options.exclude ?? [])];
  const rootOption = options.root !== undefined ? { root: options.root } : {};
  const extendsOption = options.extends !== undefined ? { extends: options.extends } : {};
  const passWithNoTestsOption =
    options.passWithNoTests !== undefined ? { passWithNoTests: options.passWithNoTests } : {};
  const nodeName = options.namePrefix ? `${options.namePrefix}:node` : 'node';
  const domName = options.namePrefix ? `${options.namePrefix}:happy-dom` : 'happy-dom';

  return [
    {
      ...rootOption,
      ...extendsOption,
      test: {
        name: nodeName,
        environment: 'node',
        include: nodeIncludes,
        exclude: [...baseExclude, ...domIncludes],
        ...passWithNoTestsOption,
      },
    },
    {
      ...rootOption,
      ...extendsOption,
      test: {
        name: domName,
        environment: 'happy-dom',
        include: domIncludes,
        exclude: [...baseExclude],
        ...passWithNoTestsOption,
      },
    },
  ];
}

/**
 * Builds a Vitest configuration with separate `node` and `happy-dom` projects so
 * Node/Worker modules run without DOM globals while UI tests receive `happy-dom`.
 */
export function createSbusVitestConfig(options: SbusVitestConfigOptions = {}): ViteUserConfig {
  const passWithNoTestsOption =
    options.passWithNoTests !== undefined ? { passWithNoTests: options.passWithNoTests } : {};
  const projects: TestProjectConfiguration[] = [
    ...createSbusVitestProjects(options),
    ...(options.extraProjects ?? []),
  ];

  return defineConfig({
    test: {
      ...passWithNoTestsOption,
      projects,
    },
  });
}
