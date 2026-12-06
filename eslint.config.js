// Copyright (C) 2026 WebSoundTools Contributors
// SPDX-License-Identifier: MIT

import js from '@eslint/js';
import prettierConfig from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Custom lightweight plugin enforcing WebSoundTools's AGENTS.md invariants:
 * - Compact MIT SPDX header on every source file
 * - Zero `:host-context()` in Shadow DOM styles
 * - Brief JSDoc comments on every source file, class, and exported declaration
 */
const fohPlugin = {
  rules: {
    'spdx-header': {
      meta: {
        type: 'layout',
        docs: { description: 'Require compact MIT SPDX header.' },
        schema: [],
      },
      create(context) {
        return {
          Program(node) {
            const text = context.sourceCode.getText();
            if (
              !text.startsWith('// Copyright (C) ') ||
              !text.includes('SPDX-License-Identifier: MIT')
            ) {
              context.report({
                node,
                loc: { line: 1, column: 0 },
                message:
                  'Source files must start with the compact MIT SPDX header (see AGENTS.md).',
              });
            }
          },
        };
      },
    },
    'no-host-context': {
      meta: {
        type: 'problem',
        docs: { description: 'Disallow :host-context() in Shadow DOM CSS templates.' },
        schema: [],
      },
      create(context) {
        return {
          TemplateElement(node) {
            if (node.value.raw.includes(':host-context(')) {
              context.report({
                node,
                message: 'Do not use :host-context() in Shadow DOM styles.',
              });
            }
          },
        };
      },
    },
    'require-doc-comments': {
      meta: {
        type: 'suggestion',
        docs: {
          description:
            'Require a brief JSDoc comment on every source file, class, and exported declaration.',
        },
        schema: [],
      },
      create(context) {
        const sourceCode = context.sourceCode;
        const isJsDoc = (c) => c.type === 'Block' && c.value.startsWith('*');
        const hasLeadingJsDoc = (node) => {
          if (sourceCode.getCommentsBefore(node).some(isJsDoc)) return true;
          const firstDecorator = node.declaration?.decorators?.[0] ?? node.decorators?.[0];
          return Boolean(
            firstDecorator && sourceCode.getCommentsBefore(firstDecorator).some(isJsDoc),
          );
        };

        return {
          Program(node) {
            const firstStmt = node.body[0];
            if (!firstStmt) return;
            if (!hasLeadingJsDoc(firstStmt)) {
              context.report({
                node: firstStmt,
                message: 'Source files must include a brief file-level JSDoc comment.',
              });
            }
          },
          ClassDeclaration(node) {
            const parent = node.parent;
            if (
              parent &&
              (parent.type === 'ExportNamedDeclaration' ||
                parent.type === 'ExportDefaultDeclaration')
            ) {
              return;
            }
            if (!hasLeadingJsDoc(node)) {
              context.report({
                node,
                message: `Class '${node.id?.name ?? '<anonymous>'}' must have a brief JSDoc comment.`,
              });
            }
          },
          ExportNamedDeclaration(node) {
            if (!node.declaration) return;
            if (!hasLeadingJsDoc(node)) {
              context.report({
                node,
                message: 'Exported declarations must have a brief JSDoc comment.',
              });
            }
          },
          ExportDefaultDeclaration(node) {
            if (!hasLeadingJsDoc(node)) {
              context.report({
                node,
                message: 'Default-exported declarations must have a brief JSDoc comment.',
              });
            }
          },
        };
      },
    },
  },
};

const UPWARD_PACKAGE_IMPORT_PATTERN = {
  group: ['**/apps/**', '**/docs/**', '**/scripts/**', '**/packages/**'],
  message:
    'Workspace packages must never import upward from apps/, docs/, scripts/, or sibling packages via relative paths.',
};

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
      'apps/*/public/**',
      'apps/*/docs/**',
      'docs/tutorials/**',
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    plugins: {
      foh: fohPlugin,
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
      'foh/no-host-context': 'error',
    },
  },

  // SPDX header enforcement on project source, test, declaration, and config files
  {
    files: [
      'packages/*/src/**/*.{ts,js,mjs}',
      'apps/*/src/**/*.{ts,js}',
      'apps/*/main.ts',
      'apps/*/tests/**/*.ts',
      'docs/**/*.ts',
      'scripts/**/*.{ts,js,mjs}',
      '**/*.config.{ts,js}',
    ],
    rules: {
      'foh/spdx-header': 'error',
    },
  },

  // JSDoc enforcement on non-test source files (every file, class, and exported declaration)
  {
    files: ['packages/*/src/**/*.ts', 'apps/*/src/**/*.ts', 'apps/*/main.ts'],
    ignores: ['**/*.test.ts', '**/*.spec.ts', '**/*.d.ts'],
    rules: {
      'foh/require-doc-comments': 'error',
    },
  },

  // Strict Package Dependency DAG (AGENTS.md)
  {
    files: ['packages/dsp/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['lit', 'lit/*'], message: '@foh/dsp must remain zero-DOM (no lit).' },
            {
              group: ['@foh/*'],
              message: '@foh/dsp must have zero @foh/* dependencies.',
            },
            UPWARD_PACKAGE_IMPORT_PATTERN,
          ],
        },
      ],
    },
  },
  {
    files: ['packages/acoustics/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['lit', 'lit/*'], message: '@foh/acoustics must remain zero-DOM (no lit).' },
            {
              group: [
                '@foh/state',
                '@foh/pwa',
                '@foh/pwa/*',
                '@foh/canvas',
                '@foh/ui',
                '@foh/charts',
                '@foh/mixer-core',
                '@foh/mixer-bridge',
              ],
              message: '@foh/acoustics may only depend on @foh/dsp.',
            },
            UPWARD_PACKAGE_IMPORT_PATTERN,
          ],
        },
      ],
    },
  },
  {
    files: ['packages/state/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['lit', 'lit/*'], message: '@foh/state must remain zero-DOM (no lit).' },
            {
              group: ['@foh/*'],
              message: '@foh/state must have zero @foh/* dependencies.',
            },
            UPWARD_PACKAGE_IMPORT_PATTERN,
          ],
        },
      ],
    },
  },
  {
    files: ['packages/pwa/src/**/*.{ts,js}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['lit', 'lit/*'], message: '@foh/pwa must have zero lit dependencies.' },
            {
              group: ['@foh/*'],
              message: '@foh/pwa must have zero @foh/* dependencies.',
            },
            UPWARD_PACKAGE_IMPORT_PATTERN,
          ],
        },
      ],
    },
  },
  {
    files: ['packages/canvas/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@foh/*'],
              message: '@foh/canvas must have zero @foh/* dependencies.',
            },
            UPWARD_PACKAGE_IMPORT_PATTERN,
          ],
        },
      ],
    },
  },
  {
    files: ['packages/ui/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@foh/acoustics',
                '@foh/state',
                '@foh/pwa',
                '@foh/pwa/*',
                '@foh/canvas',
                '@foh/charts',
              ],
              message: '@foh/ui may only depend on lit and @foh/dsp.',
            },
            UPWARD_PACKAGE_IMPORT_PATTERN,
          ],
        },
      ],
    },
  },
  {
    files: ['packages/charts/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@foh/state', '@foh/pwa', '@foh/pwa/*'],
              message:
                '@foh/charts may only depend on lit, @foh/canvas, @foh/ui, @foh/dsp, and @foh/acoustics.',
            },
            UPWARD_PACKAGE_IMPORT_PATTERN,
          ],
        },
      ],
    },
  },
  {
    files: ['packages/mixer-core/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['lit', 'lit/*'], message: '@foh/mixer-core must remain zero-DOM (no lit).' },
            {
              group: [
                '@foh/acoustics',
                '@foh/state',
                '@foh/pwa',
                '@foh/pwa/*',
                '@foh/canvas',
                '@foh/ui',
                '@foh/charts',
                '@foh/mixer-bridge',
              ],
              message: '@foh/mixer-core may only depend on @foh/dsp.',
            },
            UPWARD_PACKAGE_IMPORT_PATTERN,
          ],
        },
      ],
    },
  },
  {
    files: ['packages/mixer-bridge/src/**/*.{ts,mjs}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['lit', 'lit/*'],
              message: '@foh/mixer-bridge is Node-only (no lit).',
            },
            {
              group: [
                '@foh/dsp',
                '@foh/acoustics',
                '@foh/state',
                '@foh/pwa',
                '@foh/pwa/*',
                '@foh/canvas',
                '@foh/ui',
                '@foh/charts',
              ],
              message: '@foh/mixer-bridge may only depend on @foh/mixer-core and ws.',
            },
            UPWARD_PACKAGE_IMPORT_PATTERN,
          ],
        },
      ],
    },
  },
  {
    files: ['apps/WebSoundMeter/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/WebSpeakerSim/**', '**/WebMixDesk/**', '@foh/mixer-bridge'],
              message:
                'WebSoundMeter must never import from WebSpeakerSim, WebMixDesk, or @foh/mixer-bridge.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/WebSpeakerSim/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/WebSoundMeter/**', '**/WebMixDesk/**', '@foh/mixer-bridge'],
              message:
                'WebSpeakerSim must never import from WebSoundMeter, WebMixDesk, or @foh/mixer-bridge.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/WebMixDesk/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/WebSoundMeter/**', '**/WebSpeakerSim/**', '@foh/mixer-bridge'],
              message:
                'WebMixDesk must never import from WebSoundMeter, WebSpeakerSim, or Node-only @foh/mixer-bridge.',
            },
          ],
        },
      ],
    },
  },

  prettierConfig,
);
