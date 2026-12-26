// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import js from '@eslint/js';
import prettierConfig from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { createSbusEslintConfig } from './dist/eslint/index.js';

const NON_SOURCE_IGNORES = ['**/*.test.ts', '**/*.spec.ts', '**/*.d.ts'];

const AUDIO_SUBPATH_BANS = [
  {
    prefix: 'src/contracts/',
    message: 'Generic Web Foundation subpaths must never import Audio/Live-Sound subpaths.',
  },
  {
    prefix: 'src/dsp/',
    message: 'Generic Web Foundation subpaths must never import Audio/Live-Sound subpaths.',
  },
  {
    prefix: 'src/acoustics/',
    message: 'Generic Web Foundation subpaths must never import Audio/Live-Sound subpaths.',
  },
  {
    prefix: 'src/interconnect/',
    message: 'Generic Web Foundation subpaths must never import Audio/Live-Sound subpaths.',
  },
  {
    prefix: 'src/canvas/',
    message: 'Generic Web Foundation subpaths must never import Audio/Live-Sound subpaths.',
  },
  {
    prefix: 'src/charts/',
    message: 'Generic Web Foundation subpaths must never import Audio/Live-Sound subpaths.',
  },
  {
    prefix: 'src/audio-ui/',
    message: 'Generic Web Foundation subpaths must never import Audio/Live-Sound subpaths.',
  },
];

const TOOLING_SUBPATH_BANS = [
  {
    prefix: 'src/doc-tools/',
    message: 'Browser/universal runtime subpaths must not import Node/Playwright doc-tools.',
  },
  {
    prefix: 'src/pwa/vite/',
    message: 'Browser/universal runtime subpaths must not import Vite tooling.',
  },
  {
    prefix: 'src/eslint/',
    message: 'Browser/universal runtime subpaths must not import ESLint tooling.',
  },
  {
    prefix: 'src/vitest/',
    message: 'Browser/universal runtime subpaths must not import Vitest tooling.',
  },
];

const UI_AND_RENDERING_BANS = [
  {
    prefix: 'src/ui/',
    message: 'Zero-DOM subpaths must not import UI subpaths.',
  },
  {
    prefix: 'src/define/',
    message: 'Zero-DOM subpaths must not import custom-element definition modules.',
  },
  {
    prefix: 'src/canvas/',
    message: 'Zero-DOM audio/contract subpaths must not import canvas subpaths.',
  },
  {
    prefix: 'src/charts/',
    message: 'Zero-DOM audio/contract subpaths must not import charts subpaths.',
  },
  {
    prefix: 'src/audio-ui/',
    message: 'Zero-DOM audio/contract subpaths must not import audio-ui subpaths.',
  },
];

const LIT_PACKAGE_BANS = [
  { pattern: 'lit', message: 'Zero-DOM subpaths must not import lit.' },
  { pattern: 'lit/*', message: 'Zero-DOM subpaths must not import lit.' },
];

const NODE_BUILTIN_BANS = [
  {
    pattern: 'node:*',
    message: 'Browser and universal subpaths must not import Node.js built-in modules.',
  },
];

const INTERNAL_BARREL_BAN_PATTERN = {
  group: ['./index.js', '../**/index.js', '**/index.js'],
  message:
    'Internal stagebus modules must import concrete leaf modules rather than */index.js barrels.',
};

export default createSbusEslintConfig({
  js,
  tseslint,
  globals,
  prettierConfig,
  rootDir: import.meta.dirname,
  spdxFiles: ['src/**/*.{ts,js,mjs}', '*.config.{ts,js}'],
  spdxHolder: 'StageBus Contributors',
  docCommentFiles: ['src/**/*.ts'],
  maxLines: {
    level: 'error',
    max: 500,
    skipBlankLines: true,
    skipComments: true,
  },
  maxLinesPerFunction: {
    level: 'error',
    max: 150,
    skipBlankLines: true,
    skipComments: true,
  },
  consistentTypeImports: 'error',
  boundaries: [
    // Internal stagebus modules must never self-import the stagebus package or subpaths
    {
      from: ['src/'],
      disallowPackages: [
        {
          pattern: 'stagebus',
          message: 'Internal stagebus modules must not import the stagebus package.',
        },
        {
          pattern: 'stagebus/*',
          message: 'Internal stagebus modules must not import stagebus/* subpaths.',
        },
      ],
    },
    // Pure element and UI modules must not import custom-element definition modules
    {
      from: ['src/ui/', 'src/audio-ui/', 'src/charts/'],
      exceptFrom: [
        'src/ui/all.ts',
        'src/audio-ui/all.ts',
        'src/ui/overlays/sbus-confirm-dialog.ts',
        '**/*.test.ts',
      ],
      disallowResolved: [
        {
          prefix: 'src/define/',
          message:
            'Pure element and UI modules must not import custom-element definition modules under src/define/.',
        },
      ],
    },
    // Zero-DOM generic browser/universal subpaths: ban lit, audio subpaths, UI/tooling
    {
      from: ['src/utils/', 'src/state/', 'src/pwa/client/', 'src/pwa/sw/'],
      disallowResolved: [
        ...AUDIO_SUBPATH_BANS,
        ...TOOLING_SUBPATH_BANS,
        {
          prefix: 'src/ui/',
          message: 'Generic zero-DOM subpaths must not import UI subpaths.',
        },
        {
          prefix: 'src/define/',
          message: 'Generic zero-DOM subpaths must not import custom-element definition modules.',
        },
      ],
      disallowPackages: LIT_PACKAGE_BANS,
    },
    // Zero-DOM session subpath: ban lit, audio subpaths, UI/tooling, and src/session/browser/
    {
      from: ['src/session/'],
      exceptFrom: ['src/session/browser/**'],
      disallowResolved: [
        ...AUDIO_SUBPATH_BANS,
        ...TOOLING_SUBPATH_BANS,
        {
          prefix: 'src/ui/',
          message: 'Generic zero-DOM subpaths must not import UI subpaths.',
        },
        {
          prefix: 'src/define/',
          message: 'Generic zero-DOM subpaths must not import custom-element definition modules.',
        },
        {
          prefix: 'src/session/browser/',
          message: 'Zero-DOM src/session/ modules must not import src/session/browser/.',
        },
      ],
      disallowPackages: LIT_PACKAGE_BANS,
    },
    // Browser session subpath: ban lit, audio subpaths, UI/tooling
    {
      from: ['src/session/browser/'],
      disallowResolved: [
        ...AUDIO_SUBPATH_BANS,
        ...TOOLING_SUBPATH_BANS,
        {
          prefix: 'src/ui/',
          message: 'Browser session modules must not import UI subpaths.',
        },
        {
          prefix: 'src/define/',
          message: 'Browser session modules must not import custom-element definition modules.',
        },
      ],
      disallowPackages: LIT_PACKAGE_BANS,
    },
    // Service Worker core must not import pwa/client
    {
      from: ['src/pwa/sw/'],
      disallowResolved: [
        {
          prefix: 'src/pwa/client/',
          message: 'Service Worker modules must not import browser pwa/client modules.',
        },
      ],
    },
    // pwa/client must not import pwa/sw
    {
      from: ['src/pwa/client/'],
      disallowResolved: [
        {
          prefix: 'src/pwa/sw/',
          message: 'Browser pwa/client modules must not import Service Worker pwa/sw modules.',
        },
      ],
    },
    // Zero-DOM generic Node/tooling subpaths: ban lit, audio subpaths, UI (allow node:*)
    {
      from: ['src/pwa/vite/', 'src/eslint/', 'src/vitest/'],
      disallowResolved: [
        ...AUDIO_SUBPATH_BANS,
        {
          prefix: 'src/ui/',
          message: 'Node/tooling subpaths must not import UI subpaths.',
        },
        {
          prefix: 'src/define/',
          message: 'Node/tooling subpaths must not import custom-element definition modules.',
        },
      ],
      disallowPackages: LIT_PACKAGE_BANS,
    },
    // Browser generic UI subpath: ban audio subpaths and Node/build tooling
    {
      from: ['src/ui/'],
      disallowResolved: [...AUDIO_SUBPATH_BANS, ...TOOLING_SUBPATH_BANS],
    },
    // Node/Playwright doc-tools subpath: ban audio subpaths (allow node:*)
    {
      from: ['src/doc-tools/'],
      disallowResolved: AUDIO_SUBPATH_BANS,
    },
    // Zero-DOM Audio/Contracts universal subpaths: ban lit, UI/canvas/charts/audio-ui, tooling
    {
      from: ['src/contracts/', 'src/dsp/', 'src/acoustics/', 'src/interconnect/'],
      disallowResolved: [...UI_AND_RENDERING_BANS, ...TOOLING_SUBPATH_BANS],
      disallowPackages: LIT_PACKAGE_BANS,
    },
    // Embed bridge subpath: zero-Lit, zero UI/rendering/tooling, independent of DSP/acoustics
    {
      from: ['src/embed/'],
      disallowResolved: [
        ...UI_AND_RENDERING_BANS,
        ...TOOLING_SUBPATH_BANS,
        {
          prefix: 'src/dsp/',
          message: 'Embed bridge must remain independent of DSP modules.',
        },
        {
          prefix: 'src/acoustics/',
          message: 'Embed bridge must remain independent of acoustics modules.',
        },
      ],
      disallowPackages: LIT_PACKAGE_BANS,
    },
    // Browser Audio/Canvas/Charts/Define subpaths: ban Node/build tooling
    {
      from: ['src/define/', 'src/canvas/', 'src/charts/', 'src/audio-ui/'],
      disallowResolved: TOOLING_SUBPATH_BANS,
    },
    // Browser/universal non-test source files must never import node:*
    {
      from: [
        'src/utils/',
        'src/state/',
        'src/session/',
        'src/pwa/client/',
        'src/pwa/sw/',
        'src/ui/',
        'src/define/',
        'src/contracts/',
        'src/dsp/',
        'src/acoustics/',
        'src/interconnect/',
        'src/embed/',
        'src/canvas/',
        'src/charts/',
        'src/audio-ui/',
      ],
      exceptFrom: NON_SOURCE_IGNORES,
      disallowPackages: NODE_BUILTIN_BANS,
    },
  ],
  disallowDynamicImports: {
    files: ['src/**/*.ts'],
    allowFiles: [
      'src/ui/overlays/sbus-confirm-dialog.ts',
      'src/ui/controllers/lazy-load.ts',
      'src/doc-tools/cuj/cuj-runner.ts',
    ],
  },
  noDomGlobals: {
    files: [
      'src/contracts/**',
      'src/dsp/**',
      'src/acoustics/**',
      'src/interconnect/**',
      'src/embed/types.ts',
      'src/embed/vocabulary.ts',
      'src/embed/svg-safety.ts',
      'src/embed/validate.ts',
      'src/embed/validate-documents.ts',
      'src/embed/validate-model-specs.ts',
      'src/embed/origin.ts',
      'src/embed/contracts.ts',
      'src/session/**/*.ts',
      'src/state/reactive-undo-store.ts',
      'src/state/debounced-autosave.ts',
      'src/state/idb/**',
      'src/utils/id.ts',
      'src/utils/slug.ts',
      'src/utils/time.ts',
      'src/utils/units.ts',
    ],
    ignores: ['src/session/browser/**'],
    workerFiles: ['src/pwa/sw/**'],
  },
  bannedFilenamePatterns: true,
  pureElementFiles: {
    files: ['src/ui/**/*.ts', 'src/audio-ui/**/*.ts', 'src/charts/**/*.ts'],
  },
  extraConfigs: [
    // Internal */index.js barrel ban across all non-test src/**/*.ts modules
    {
      files: ['src/**/*.ts'],
      ignores: NON_SOURCE_IGNORES,
      rules: {
        'no-restricted-imports': ['error', { patterns: [INTERNAL_BARREL_BAN_PATTERN] }],
      },
    },
  ],
});
