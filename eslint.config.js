// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import js from '@eslint/js';
import prettierConfig from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { createSbusEslintConfig } from './dist/eslint/index.js';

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

const NON_SOURCE_IGNORES = ['**/*.test.ts', '**/*.spec.ts', '**/*.d.ts'];

const INTERNAL_BARREL_BAN_PATTERN = {
  group: ['./index.js', '../**/index.js', '**/index.js'],
  message:
    'Internal stagebus modules must import concrete leaf modules rather than */index.js barrels.',
};

function dagWithInternalBarrelBan(files, patterns) {
  return [
    {
      files,
      rules: {
        'no-restricted-imports': ['error', { patterns }],
      },
    },
    {
      files,
      ignores: NON_SOURCE_IGNORES,
      rules: {
        'no-restricted-imports': [
          'error',
          { patterns: [...patterns, INTERNAL_BARREL_BAN_PATTERN] },
        ],
      },
    },
  ];
}

export default createSbusEslintConfig({
  js,
  tseslint,
  globals,
  prettierConfig,
  spdxFiles: ['src/**/*.{ts,js,mjs}', '*.config.{ts,js}'],
  docCommentFiles: ['src/**/*.ts'],
  // Temporarily 'warn' during M1-M4 splits; flipped to 'error' in M5.
  maxLines: 'warn',
  // Enabled as 'error' in M5 after M2A finishes updating src/ui/overlays/*.test.ts.
  consistentTypeImports: 'off',
  extraConfigs: [
    // Ban internal */index.js barrel imports across all non-test src/**/*.ts modules
    {
      files: ['src/**/*.ts'],
      ignores: NON_SOURCE_IGNORES,
      rules: {
        'no-restricted-imports': ['error', { patterns: [INTERNAL_BARREL_BAN_PATTERN] }],
      },
    },

    // Internal DAG: Generic Web Foundation subpaths must NEVER import from Audio/Live-Sound subpaths
    ...dagWithInternalBarrelBan(
      ['src/utils/**/*.ts', 'src/state/**/*.ts', 'src/pwa/**/*.ts', 'src/eslint/**/*.ts'],
      [
        { group: ['lit', 'lit/*'], message: 'Zero-DOM generic subpaths must not import lit.' },
        {
          group: AUDIO_SUBPATH_PATTERNS,
          message: 'Generic Web Foundation subpaths must never import Audio/Live-Sound subpaths.',
        },
      ],
    ),
    ...dagWithInternalBarrelBan(
      ['src/ui/**/*.ts', 'src/doc-tools/**/*.ts'],
      [
        {
          group: AUDIO_SUBPATH_PATTERNS,
          message: 'Generic Web Foundation subpaths must never import Audio/Live-Sound subpaths.',
        },
      ],
    ),

    // Internal DAG: Zero-DOM Audio/Contracts subpaths must not import lit or UI
    ...dagWithInternalBarrelBan(
      ['src/contracts/**/*.ts', 'src/dsp/**/*.ts', 'src/acoustics/**/*.ts'],
      [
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
    ),
  ],
});
