// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import js from '@eslint/js';
import prettierConfig from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import sbusEslintPlugin from './dist/eslint/index.js';

const AUDIO_SUBPATH_PATTERNS = [
  '../contracts',
  '../contracts/*',
  '../../contracts/*',
  '../dsp',
  '../dsp/*',
  '../../dsp/*',
  '../acoustics',
  '../acoustics/*',
  '../../acoustics/*',
  '../canvas',
  '../canvas/*',
  '../../canvas/*',
  '../charts',
  '../charts/*',
  '../../charts/*',
  '../audio-ui',
  '../audio-ui/*',
  '../../audio-ui/*',
];

export default tseslint.config(
  {
    ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**'],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    plugins: {
      sbus: sbusEslintPlugin,
    },
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.es2022,
      },
    },
    rules: {
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-var': 'error',
      'prefer-const': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-non-null-assertion': 'off',
      'sbus/no-host-context': 'error',
      'sbus/valid-custom-element-bindings': 'error',
    },
  },

  // SPDX header enforcement on source, test, and config files
  {
    files: ['src/**/*.{ts,js,mjs}', '*.config.{ts,js}'],
    rules: {
      'sbus/spdx-header': 'error',
    },
  },

  // JSDoc enforcement on non-test source files
  {
    files: ['src/**/*.ts'],
    ignores: ['**/*.test.ts', '**/*.spec.ts', '**/*.d.ts'],
    rules: {
      'sbus/require-doc-comments': 'error',
    },
  },

  // Internal DAG: Generic Web Foundation subpaths must NEVER import from Audio/Live-Sound subpaths
  {
    files: ['src/utils/**/*.ts', 'src/state/**/*.ts', 'src/pwa/**/*.ts', 'src/eslint/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['lit', 'lit/*'], message: 'Zero-DOM generic subpaths must not import lit.' },
            {
              group: AUDIO_SUBPATH_PATTERNS,
              message:
                'Generic Web Foundation subpaths must never import Audio/Live-Sound subpaths.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/ui/**/*.ts', 'src/doc-tools/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: AUDIO_SUBPATH_PATTERNS,
              message:
                'Generic Web Foundation subpaths must never import Audio/Live-Sound subpaths.',
            },
          ],
        },
      ],
    },
  },

  // Internal DAG: Zero-DOM Audio/Contracts subpaths must not import lit or UI
  {
    files: ['src/contracts/**/*.ts', 'src/dsp/**/*.ts', 'src/acoustics/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['lit', 'lit/*'],
              message: 'Zero-DOM audio/contract subpaths must not import lit.',
            },
            {
              group: [
                '../ui',
                '../ui/*',
                '../canvas',
                '../canvas/*',
                '../charts',
                '../charts/*',
                '../audio-ui',
                '../audio-ui/*',
              ],
              message: 'Zero-DOM audio/contract subpaths must not import UI or canvas subpaths.',
            },
          ],
        },
      ],
    },
  },

  prettierConfig,
);
