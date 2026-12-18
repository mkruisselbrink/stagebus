// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared ESLint plugin (`stagebus/eslint`) enforcing StageBus and suite-wide invariants:
 * - `sbus/spdx-header`: compact SPDX license header (configurable `license`, default `'MIT'`)
 * - `sbus/no-host-context`: disallow `:host-context()` in Shadow DOM CSS templates
 * - `sbus/require-doc-comments`: brief JSDoc on every source file, class, and exported declaration
 * - `sbus/valid-custom-element-bindings`: validate Lit `html` custom element tags, attributes, `.prop`s, `@event`s, and `slot`s
 */

import type { ESLint, Linter, Rule } from 'eslint';
import {
  validCustomElementBindingsRule,
  type ValidCustomElementBindingsOptions,
} from './valid-custom-element-bindings.js';

export {
  buildCustomElementsManifest,
  collectDefinedTagsFromSource,
  extractElementsFromSource,
  type CustomElementPropertySchema,
  type CustomElementSchema,
  type CustomElementsManifest,
} from './custom-element-extractor.js';
export {
  clearCustomElementManifestCache,
  validCustomElementBindingsRule,
  type ValidCustomElementBindingsOptions,
} from './valid-custom-element-bindings.js';

/** Options for the `sbus/spdx-header` ESLint rule. */
export interface SpdxHeaderRuleOptions {
  /** Expected `SPDX-License-Identifier` value. Defaults to `'MIT'`. */
  readonly license?: string;
  /** Expected copyright holder name on line 1 (e.g. `'StageBus Contributors'`). */
  readonly holder?: string;
}

/** Options configuring the `max-lines` rule in {@link createSbusEslintConfig}. */
export interface MaxLinesConfigOptions {
  /** Rule severity level (`'error'`, `'warn'`, `'off'`, or numeric equivalent). Defaults to `'error'`. */
  readonly level?: Linter.RuleSeverity;
  /** Maximum lines allowed per file. Defaults to `500`. */
  readonly max?: number;
  /** Ignore blank lines when counting. Defaults to `true`. */
  readonly skipBlankLines?: boolean;
  /** Ignore comment lines when counting. Defaults to `true`. */
  readonly skipComments?: boolean;
  /** Glob patterns enforced by `max-lines`. */
  readonly files?: readonly string[];
  /** Glob patterns excluded from `max-lines`. */
  readonly ignores?: readonly string[];
}

/** Scope of declarations checked by the `sbus/require-doc-comments` ESLint rule. */
export type DocCommentScope = 'all-exports' | 'exported-classes';

/** Options for the `sbus/require-doc-comments` ESLint rule. */
export interface RequireDocCommentsRuleOptions {
  /** Which declarations require JSDoc comments in addition to the file-level comment. Defaults to `'all-exports'`. */
  readonly docCommentScope?: DocCommentScope;
}

/** Options configuring {@link createSbusEslintConfig}. */
export interface SbusEslintConfigOptions {
  /** The `@eslint/js` module providing `configs.recommended`. */
  readonly js: { readonly configs: { readonly recommended: Linter.Config } };
  /** The `typescript-eslint` module providing `configs.recommended`. */
  readonly tseslint: { readonly configs: { readonly recommended: readonly unknown[] } };
  /** The `globals` module providing `browser`, `node`, and `es2022` global maps. */
  readonly globals: {
    readonly browser: Linter.Globals;
    readonly node: Linter.Globals;
    readonly es2022: Linter.Globals;
  };
  /** The `eslint-config-prettier` flat config object appended at the end. */
  readonly prettierConfig: Linter.Config;
  /** Glob patterns enforced by `sbus/spdx-header`. Omit or pass `[]` to disable. */
  readonly spdxFiles?: readonly string[];
  /** Expected `SPDX-License-Identifier` value for `sbus/spdx-header`. Defaults to `'MIT'`. */
  readonly spdxLicense?: string;
  /** Expected copyright holder name for `sbus/spdx-header` (e.g. `'StageBus Contributors'`). */
  readonly spdxHolder?: string;
  /**
   * Configures ESLint's `max-lines` rule across source files (defaults to `'error'` with
   * `max: 500`, `skipBlankLines: true`, `skipComments: true`). Pass `'warn'`/`'off'`, or a
   * {@link MaxLinesConfigOptions} object to customize limits, globs, or blank/comment counting.
   */
  readonly maxLines?: Linter.RuleSeverity | MaxLinesConfigOptions;
  /**
   * Severity for `@typescript-eslint/consistent-type-imports`. Defaults to `'error'`.
   * Pass `'warn'` or `'off'` temporarily during migration if needed.
   */
  readonly consistentTypeImports?: Linter.RuleSeverity;
  /** Glob patterns enforced by `sbus/require-doc-comments`. Omit or pass `[]` to disable. */
  readonly docCommentFiles?: readonly string[];
  /** Glob patterns excluded from `sbus/require-doc-comments`. Defaults to test, spec, and `.d.ts` files. */
  readonly docCommentIgnores?: readonly string[];
  /** Scope for `sbus/require-doc-comments`. Defaults to `'all-exports'`. */
  readonly docCommentScope?: DocCommentScope;
  /** Additional ignore globs appended to the standard build/coverage/report ignores. */
  readonly extraIgnores?: readonly string[];
  /** Additional repository-specific ESLint flat config entries inserted before `prettierConfig`. */
  readonly extraConfigs?: readonly Linter.Config[];
  /**
   * Options for `sbus/valid-custom-element-bindings` (enabled as `'error'` by default).
   * Pass `{ enabled: false }` to disable.
   */
  readonly customElementLint?: ValidCustomElementBindingsOptions & { readonly enabled?: boolean };
}

const spdxHeaderRule: Rule.RuleModule = {
  meta: {
    type: 'layout',
    docs: { description: 'Require a compact copyright and SPDX license header.' },
    schema: [
      {
        type: 'object',
        properties: {
          license: { type: 'string', minLength: 1 },
          holder: { type: 'string', minLength: 1 },
        },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const opts = (context.options[0] ?? {}) as SpdxHeaderRuleOptions;
    const expectedLicense = opts.license ?? 'MIT';
    const expectedHolder = opts.holder;
    return {
      Program(node) {
        const text = context.sourceCode.getText();
        const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
        const hasValidCopyright =
          expectedHolder !== undefined
            ? (() => {
                const match = /^\/\/ Copyright \(C\) \d{4}(?:-\d{4})? (.+)$/.exec(firstLine);
                return Boolean(match && match[1] === expectedHolder);
              })()
            : text.startsWith('// Copyright (C) ');

        if (!hasValidCopyright || !text.includes(`SPDX-License-Identifier: ${expectedLicense}`)) {
          context.report({
            node,
            loc: { line: 1, column: 0 },
            message:
              expectedHolder !== undefined
                ? `Source files must start with '// Copyright (C) <year> ${expectedHolder}' and 'SPDX-License-Identifier: ${expectedLicense}'.`
                : `Source files must start with a compact copyright header and 'SPDX-License-Identifier: ${expectedLicense}'.`,
          });
        }
      },
    };
  },
};

const noHostContextRule: Rule.RuleModule = {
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
};

interface DecoratedNode {
  readonly decorators?: readonly Rule.Node[];
  readonly declaration?: { readonly decorators?: readonly Rule.Node[] };
}

const requireDocCommentsRule: Rule.RuleModule = {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Require a brief JSDoc comment on every source file, class, and exported declaration.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          docCommentScope: {
            type: 'string',
            enum: ['all-exports', 'exported-classes'],
          },
        },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const opts = (context.options[0] ?? {}) as RequireDocCommentsRuleOptions;
    const scope: DocCommentScope = opts.docCommentScope ?? 'all-exports';
    const sourceCode = context.sourceCode;
    const isJsDoc = (c: { readonly type: string; readonly value: string }): boolean =>
      c.type === 'Block' && c.value.startsWith('*');
    const hasLeadingJsDoc = (node: Rule.Node): boolean => {
      if (sourceCode.getCommentsBefore(node).some(isJsDoc)) return true;
      const decorated = node as unknown as DecoratedNode;
      const firstDecorator = decorated.declaration?.decorators?.[0] ?? decorated.decorators?.[0];
      return Boolean(firstDecorator && sourceCode.getCommentsBefore(firstDecorator).some(isJsDoc));
    };

    return {
      Program(node) {
        const firstStmt = node.body[0];
        if (!firstStmt) return;
        if (!hasLeadingJsDoc(firstStmt as unknown as Rule.Node)) {
          context.report({
            node: firstStmt,
            message: 'Source files must include a brief file-level JSDoc comment.',
          });
        }
      },
      ClassDeclaration(node) {
        if (scope === 'exported-classes') return;
        const parent = node.parent;
        if (
          parent &&
          (parent.type === 'ExportNamedDeclaration' || parent.type === 'ExportDefaultDeclaration')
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
        if (scope === 'exported-classes' && node.declaration.type !== 'ClassDeclaration') return;
        if (!hasLeadingJsDoc(node)) {
          context.report({
            node,
            message:
              scope === 'exported-classes'
                ? 'Exported classes must have a brief JSDoc comment.'
                : 'Exported declarations must have a brief JSDoc comment.',
          });
        }
      },
      ExportDefaultDeclaration(node) {
        if (scope === 'exported-classes' && node.declaration.type !== 'ClassDeclaration') return;
        if (!hasLeadingJsDoc(node)) {
          context.report({
            node,
            message:
              scope === 'exported-classes'
                ? 'Exported classes must have a brief JSDoc comment.'
                : 'Default-exported declarations must have a brief JSDoc comment.',
          });
        }
      },
    };
  },
};

/** ESLint plugin exporting `sbus/spdx-header`, `sbus/no-host-context`, `sbus/require-doc-comments`, and `sbus/valid-custom-element-bindings`. */
export const sbusEslintPlugin: ESLint.Plugin = {
  rules: {
    'spdx-header': spdxHeaderRule,
    'no-host-context': noHostContextRule,
    'require-doc-comments': requireDocCommentsRule,
    'valid-custom-element-bindings': validCustomElementBindingsRule,
  },
};

const DEFAULT_IGNORES: readonly string[] = [
  '**/node_modules/**',
  '**/dist/**',
  '**/coverage/**',
  '**/playwright-report/**',
  '**/test-results/**',
];

const DEFAULT_DOC_COMMENT_IGNORES: readonly string[] = [
  '**/*.test.ts',
  '**/*.spec.ts',
  '**/*.d.ts',
];

const DEFAULT_MAX_LINES_FILES: readonly string[] = [
  'src/**/*.{ts,js}',
  'main.ts',
  'app/src/**/*.{ts,js}',
  'apps/*/src/**/*.{ts,js}',
  'apps/*/main.ts',
  'packages/*/src/**/*.{ts,js}',
];

const DEFAULT_MAX_LINES_IGNORES: readonly string[] = ['**/*.test.ts', '**/*.spec.ts', '**/*.d.ts'];

/**
 * Builds a complete ESLint 9/10 flat configuration array incorporating `@eslint/js`,
 * `typescript-eslint`, `sbus` plugin rules, optional SPDX/JSDoc enforcement, repo-specific
 * `extraConfigs`, and trailing `eslint-config-prettier`.
 */
export function createSbusEslintConfig(options: SbusEslintConfigOptions): Linter.Config[] {
  const configs: Linter.Config[] = [
    {
      ignores: [...DEFAULT_IGNORES, ...(options.extraIgnores ?? [])],
    },
    options.js.configs.recommended,
    ...(options.tseslint.configs.recommended as Linter.Config[]),
    {
      plugins: {
        sbus: sbusEslintPlugin,
      },
      languageOptions: {
        ecmaVersion: 2022,
        sourceType: 'module',
        globals: {
          ...options.globals.browser,
          ...options.globals.node,
          ...options.globals.es2022,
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
        '@typescript-eslint/consistent-type-imports': options.consistentTypeImports ?? 'error',
        'sbus/no-host-context': 'error',
        ...(options.customElementLint?.enabled === false
          ? {}
          : {
              'sbus/valid-custom-element-bindings':
                options.customElementLint &&
                (options.customElementLint.sourceDirs ||
                  options.customElementLint.ignoredTags ||
                  options.customElementLint.manifest)
                  ? [
                      'error',
                      {
                        ...(options.customElementLint.sourceDirs
                          ? { sourceDirs: options.customElementLint.sourceDirs }
                          : {}),
                        ...(options.customElementLint.ignoredTags
                          ? { ignoredTags: options.customElementLint.ignoredTags }
                          : {}),
                        ...(options.customElementLint.manifest
                          ? { manifest: options.customElementLint.manifest }
                          : {}),
                      },
                    ]
                  : 'error',
            }),
      },
    },
  ];

  if (options.spdxFiles && options.spdxFiles.length > 0) {
    const spdxRuleOpts: SpdxHeaderRuleOptions = {
      ...(options.spdxLicense !== undefined ? { license: options.spdxLicense } : {}),
      ...(options.spdxHolder !== undefined ? { holder: options.spdxHolder } : {}),
    };
    configs.push({
      files: [...options.spdxFiles],
      rules: {
        'sbus/spdx-header':
          Object.keys(spdxRuleOpts).length > 0 ? ['error', spdxRuleOpts] : 'error',
      },
    });
  }

  if (options.docCommentFiles && options.docCommentFiles.length > 0) {
    configs.push({
      files: [...options.docCommentFiles],
      ignores: [...(options.docCommentIgnores ?? DEFAULT_DOC_COMMENT_IGNORES)],
      rules: {
        'sbus/require-doc-comments': options.docCommentScope
          ? ['error', { docCommentScope: options.docCommentScope }]
          : 'error',
      },
    });
  }

  const maxLinesOpt = options.maxLines;
  let maxLinesLevel: Linter.RuleSeverity = 'error';
  let maxLinesMax = 500;
  let maxLinesSkipBlank = true;
  let maxLinesSkipComments = true;
  let maxLinesFiles = DEFAULT_MAX_LINES_FILES;
  let maxLinesIgnores = DEFAULT_MAX_LINES_IGNORES;

  if (typeof maxLinesOpt === 'string' || typeof maxLinesOpt === 'number') {
    maxLinesLevel = maxLinesOpt;
  } else if (maxLinesOpt && typeof maxLinesOpt === 'object') {
    maxLinesLevel = maxLinesOpt.level ?? 'error';
    maxLinesMax = maxLinesOpt.max ?? 500;
    maxLinesSkipBlank = maxLinesOpt.skipBlankLines ?? true;
    maxLinesSkipComments = maxLinesOpt.skipComments ?? true;
    maxLinesFiles = maxLinesOpt.files ?? DEFAULT_MAX_LINES_FILES;
    maxLinesIgnores = maxLinesOpt.ignores ?? DEFAULT_MAX_LINES_IGNORES;
  }

  if (maxLinesLevel !== 'off' && maxLinesLevel !== 0 && maxLinesFiles.length > 0) {
    configs.push({
      files: [...maxLinesFiles],
      ignores: [...maxLinesIgnores],
      rules: {
        'max-lines': [
          maxLinesLevel,
          {
            max: maxLinesMax,
            skipBlankLines: maxLinesSkipBlank,
            skipComments: maxLinesSkipComments,
          },
        ],
      },
    });
  }

  if (options.extraConfigs && options.extraConfigs.length > 0) {
    configs.push(...options.extraConfigs);
  }

  configs.push(options.prettierConfig);
  return configs;
}

/** Default export of `sbusEslintPlugin` for ESLint flat config `plugins: { sbus: sbusEslintPlugin }`. */
export default sbusEslintPlugin;
