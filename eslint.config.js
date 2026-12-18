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
  '../../contracts',
  '../../contracts/*',
  '../dsp',
  '../dsp/*',
  '../../dsp',
  '../../dsp/*',
  '../acoustics',
  '../acoustics/*',
  '../../acoustics',
  '../../acoustics/*',
  '../canvas',
  '../canvas/*',
  '../../canvas',
  '../../canvas/*',
  '../charts',
  '../charts/*',
  '../../charts',
  '../../charts/*',
  '../audio-ui',
  '../audio-ui/*',
  '../../audio-ui',
  '../../audio-ui/*',
];

const NON_SOURCE_IGNORES = ['**/*.test.ts', '**/*.spec.ts', '**/*.d.ts'];

const LIT_BAN_PATTERN = {
  group: ['lit', 'lit/*'],
  message: 'Zero-DOM subpaths must not import lit.',
};

const AUDIO_SUBPATH_BAN_PATTERN = {
  group: AUDIO_SUBPATH_PATTERNS,
  message: 'Generic Web Foundation subpaths must never import Audio/Live-Sound subpaths.',
};

const NODE_BUILTIN_BAN_PATTERN = {
  group: ['node:*'],
  message: 'Browser and universal subpaths must not import Node.js built-in modules.',
};

const INTERNAL_BARREL_BAN_PATTERN = {
  group: ['./index.js', '../**/index.js', '**/index.js'],
  message:
    'Internal stagebus modules must import concrete leaf modules rather than */index.js barrels.',
};

function dagWithInternalBarrelBan(files, sharedPatterns, sourceOnlyPatterns = []) {
  const configs = [];
  if (sharedPatterns.length > 0) {
    configs.push({
      files,
      rules: {
        'no-restricted-imports': ['error', { patterns: sharedPatterns }],
      },
    });
  }
  configs.push({
    files,
    ignores: NON_SOURCE_IGNORES,
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [...sharedPatterns, ...sourceOnlyPatterns, INTERNAL_BARREL_BAN_PATTERN] },
      ],
    },
  });
  return configs;
}

export default createSbusEslintConfig({
  js,
  tseslint,
  globals,
  prettierConfig,
  spdxFiles: ['src/**/*.{ts,js,mjs}', '*.config.{ts,js}'],
  spdxHolder: 'StageBus Contributors',
  docCommentFiles: ['src/**/*.ts'],
  maxLines: {
    level: 'error',
    max: 500,
    skipBlankLines: true,
    skipComments: true,
  },
  consistentTypeImports: 'error',
  extraConfigs: [
    // Fallback internal */index.js barrel ban across all non-test src/**/*.ts modules
    {
      files: ['src/**/*.ts'],
      ignores: NON_SOURCE_IGNORES,
      rules: {
        'no-restricted-imports': ['error', { patterns: [INTERNAL_BARREL_BAN_PATTERN] }],
      },
    },

    // Zero-DOM generic browser/universal subpaths: ban lit, audio subpaths, node:*, and */index.js
    ...dagWithInternalBarrelBan(
      ['src/utils/**/*.ts', 'src/state/**/*.ts', 'src/pwa/client/**/*.ts', 'src/pwa/sw/**/*.ts'],
      [LIT_BAN_PATTERN, AUDIO_SUBPATH_BAN_PATTERN],
      [NODE_BUILTIN_BAN_PATTERN],
    ),

    // Zero-DOM generic Node/tooling subpaths: ban lit, audio subpaths, and */index.js (allow node:*)
    ...dagWithInternalBarrelBan(
      ['src/pwa/vite/**/*.ts', 'src/eslint/**/*.ts', 'src/vitest/**/*.ts'],
      [LIT_BAN_PATTERN, AUDIO_SUBPATH_BAN_PATTERN],
    ),

    // Browser generic UI subpath: ban audio subpaths, node:*, and */index.js
    ...dagWithInternalBarrelBan(
      ['src/ui/**/*.ts'],
      [AUDIO_SUBPATH_BAN_PATTERN],
      [NODE_BUILTIN_BAN_PATTERN],
    ),

    // Node/Playwright doc-tools subpath: ban audio subpaths and */index.js (allow node:*)
    ...dagWithInternalBarrelBan(['src/doc-tools/**/*.ts'], [AUDIO_SUBPATH_BAN_PATTERN]),

    // Zero-DOM Audio/Contracts universal subpaths: ban lit, UI/canvas, node:*, and */index.js
    ...dagWithInternalBarrelBan(
      ['src/contracts/**/*.ts', 'src/dsp/**/*.ts', 'src/acoustics/**/*.ts'],
      [
        LIT_BAN_PATTERN,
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
      [NODE_BUILTIN_BAN_PATTERN],
    ),

    // Browser/universal define, canvas, charts, and audio-ui subpaths: ban node:* and */index.js
    ...dagWithInternalBarrelBan(
      ['src/define/**/*.ts', 'src/canvas/**/*.ts', 'src/charts/**/*.ts', 'src/audio-ui/**/*.ts'],
      [],
      [NODE_BUILTIN_BAN_PATTERN],
    ),
  ],
});
