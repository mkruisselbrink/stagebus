// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { configDefaults, type TestProjectInlineConfiguration } from 'vitest/config';
import {
  SBUS_DEFAULT_DOM_TEST_INCLUDES,
  createSbusVitestConfig,
  createSbusVitestProjects,
} from './index.js';

describe('stagebus/vitest', () => {
  describe('createSbusVitestProjects', () => {
    it('returns default node and happy-dom inline projects', () => {
      const projects = createSbusVitestProjects();
      expect(projects).toHaveLength(2);

      const [nodeProject, domProject] = projects;
      expect(nodeProject).toEqual({
        test: {
          name: 'node',
          environment: 'node',
          include: ['src/**/*.test.ts'],
          exclude: [...configDefaults.exclude, ...SBUS_DEFAULT_DOM_TEST_INCLUDES],
        },
      });
      expect(domProject).toEqual({
        test: {
          name: 'happy-dom',
          environment: 'happy-dom',
          include: [...SBUS_DEFAULT_DOM_TEST_INCLUDES],
          exclude: [...configDefaults.exclude],
        },
      });
    });

    it('supports root, namePrefix, extends, exclude, and passWithNoTests for multi-workspace repos', () => {
      const projects = createSbusVitestProjects({
        root: './app',
        namePrefix: 'app',
        extends: './app/vite.config.ts',
        domIncludes: ['src/ui/**/*.test.ts'],
        nodeIncludes: ['src/**/*.test.ts'],
        exclude: ['e2e/**'],
        passWithNoTests: true,
      });

      const [nodeProject, domProject] = projects;
      expect(nodeProject).toEqual({
        root: './app',
        extends: './app/vite.config.ts',
        test: {
          name: 'app:node',
          environment: 'node',
          include: ['src/**/*.test.ts'],
          exclude: [...configDefaults.exclude, 'e2e/**', 'src/ui/**/*.test.ts'],
          passWithNoTests: true,
        },
      });
      expect(domProject).toEqual({
        root: './app',
        extends: './app/vite.config.ts',
        test: {
          name: 'app:happy-dom',
          environment: 'happy-dom',
          include: ['src/ui/**/*.test.ts'],
          exclude: [...configDefaults.exclude, 'e2e/**'],
          passWithNoTests: true,
        },
      });
    });
  });

  describe('createSbusVitestConfig', () => {
    it('preserves default two-project config when called with no arguments', () => {
      const config = createSbusVitestConfig();
      const projects = config.test?.projects as TestProjectInlineConfiguration[];
      expect(projects).toHaveLength(2);
      expect(projects[0]?.test?.name).toBe('node');
      expect(projects[1]?.test?.name).toBe('happy-dom');
    });

    it('composes extraProjects after the node and happy-dom projects', () => {
      const customProject: TestProjectInlineConfiguration = {
        root: './docs',
        test: { name: 'docs', environment: 'node' },
      };
      const config = createSbusVitestConfig({
        root: './app',
        namePrefix: 'app',
        domIncludes: ['src/ui/**/*.test.ts'],
        passWithNoTests: true,
        extraProjects: ['packages/*', customProject],
      });

      expect(config.test?.passWithNoTests).toBe(true);
      expect(config.test?.projects).toEqual([
        ...createSbusVitestProjects({
          root: './app',
          namePrefix: 'app',
          domIncludes: ['src/ui/**/*.test.ts'],
          passWithNoTests: true,
        }),
        'packages/*',
        customProject,
      ]);
    });
  });
});
