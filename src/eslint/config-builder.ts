// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Flat ESLint configuration builder (`createSbusEslintConfig`) composing `@eslint/js`,
 * `typescript-eslint`, `sbus/*` plugin rules, architectural boundaries, zero-DOM/worker
 * global bans, function/file size limits, and `eslint-config-prettier`.
 */

import type { Linter } from 'eslint';
import {
  DOM_RESTRICTED_GLOBALS,
  WORKER_DOM_RESTRICTED_GLOBALS,
  type NoGrabBagFilenamesOptions,
} from './filename-and-element-rules.js';
import type { SbusBoundaryLayerRule } from './import-boundaries.js';
import {
  sbusEslintPlugin,
  type DocCommentScope,
  type SpdxHeaderRuleOptions,
} from './sbus-rules.js';
import type { ValidCustomElementBindingsOptions } from './valid-custom-element-bindings.js';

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

/** Options configuring the `max-lines-per-function` rule in {@link createSbusEslintConfig}. */
export interface MaxLinesPerFunctionConfigOptions {
  /** Rule severity level (`'error'`, `'warn'`, `'off'`, or numeric equivalent). Defaults to `'error'`. */
  readonly level?: Linter.RuleSeverity;
  /** Maximum lines allowed per function. Defaults to `150`. */
  readonly max?: number;
  /** Ignore blank lines when counting. Defaults to `true`. */
  readonly skipBlankLines?: boolean;
  /** Ignore comment lines when counting. Defaults to `true`. */
  readonly skipComments?: boolean;
  /** Ignore immediately-invoked function expressions (IIFEs). Defaults to `false`. */
  readonly IIFEs?: boolean;
  /** Glob patterns enforced by `max-lines-per-function`. */
  readonly files?: readonly string[];
  /** Glob patterns excluded from `max-lines-per-function`. */
  readonly ignores?: readonly string[];
}

/** Options restricting dynamic `import()`, `import.meta.glob*`, and `new URL(..., import.meta.url)` in {@link createSbusEslintConfig}. */
export interface SbusDisallowDynamicImportsOptions {
  /** Glob patterns checked for dynamic imports. Defaults to standard source globs. */
  readonly files?: readonly string[];
  /** Repo-relative file paths or globs exempted from `import()` and `import.meta.glob*` bans. */
  readonly allowFiles?: readonly string[];
  /**
   * Repo-relative file paths or globs exempted from `new URL(..., import.meta.url)` bans
   * (defaults to `allowFiles` when omitted).
   */
  readonly allowMetaUrlFiles?: readonly string[];
  /** Glob patterns excluded from dynamic-import checks. Defaults to test, spec, and `.d.ts` files. */
  readonly ignores?: readonly string[];
  /** Custom error message reported on disallowed `ImportExpression` / `import.meta.glob*` nodes. */
  readonly message?: string;
  /** Custom error message reported on disallowed `new URL(..., import.meta.url)` nodes. */
  readonly metaUrlMessage?: string;
}

/** Options banning DOM/browser globals in zero-DOM and worker modules in {@link createSbusEslintConfig}. */
export interface SbusNoDomGlobalsOptions {
  /** Glob patterns for zero-DOM modules where all browser/DOM globals are forbidden. */
  readonly files: readonly string[];
  /** Glob patterns for Web Worker, Service Worker, or AudioWorklet modules. */
  readonly workerFiles?: readonly string[];
  /** Glob patterns excluded from `noDomGlobals`. */
  readonly ignores?: readonly string[];
}

/** Options configuring `sbus/no-grab-bag-filenames` in {@link createSbusEslintConfig}. */
export interface SbusBannedFilenamePatternsOptions extends NoGrabBagFilenamesOptions {
  /** Glob patterns checked for disallowed filenames. Defaults to standard source globs. */
  readonly files?: readonly string[];
  /** Glob patterns excluded from filename checks. Defaults to test, spec, and `.d.ts` files. */
  readonly ignores?: readonly string[];
}

/** Options configuring `sbus/no-custom-element-define` in {@link createSbusEslintConfig}. */
export interface SbusPureElementFilesOptions {
  /** Glob patterns for pure element modules outside `define/`. */
  readonly files: readonly string[];
  /** Glob patterns excluded from `sbus/no-custom-element-define`. Defaults to test, spec, and `.d.ts` files. */
  readonly ignores?: readonly string[];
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
  /**
   * Explicit repository root directory passed to `sbus/import-boundaries`
   * (typically `import.meta.dirname`).
   */
  readonly rootDir?: string;
  /** Glob patterns enforced by `sbus/spdx-header`. Omit or pass `[]` to disable. */
  readonly spdxFiles?: readonly string[];
  /** Expected `SPDX-License-Identifier` value for `sbus/spdx-header`. Defaults to `'MIT'`. */
  readonly spdxLicense?: string;
  /** Expected copyright holder name for `sbus/spdx-header` (e.g. `'StageBus Contributors'`). */
  readonly spdxHolder?: string;
  /**
   * Configures ESLint's `max-lines` rule across source files (defaults to `'error'` with
   * `max: 500`, `skipBlankLines: true`, `skipComments: true`).
   */
  readonly maxLines?: Linter.RuleSeverity | MaxLinesConfigOptions;
  /**
   * Configures ESLint's `max-lines-per-function` rule across source files (disabled unless set;
   * defaults to `max: 150`, `skipBlankLines: true`, `skipComments: true` when enabled).
   */
  readonly maxLinesPerFunction?: Linter.RuleSeverity | MaxLinesPerFunctionConfigOptions;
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
  /** Declarative resolved-path import boundaries enforced via `sbus/import-boundaries`. */
  readonly boundaries?: readonly SbusBoundaryLayerRule[];
  /** Restricts `ImportExpression`, `import.meta.glob*`, and `new URL(..., import.meta.url)` to approved entry points. */
  readonly disallowDynamicImports?: SbusDisallowDynamicImportsOptions;
  /** Bans DOM/browser globals (and `globalThis`/`self`/`window` properties) on zero-DOM and worker files. */
  readonly noDomGlobals?: SbusNoDomGlobalsOptions;
  /** Enforces `sbus/no-grab-bag-filenames` (bans `*-helpers.*`, `*-utils.*`, `*-sections.*`, etc.). */
  readonly bannedFilenamePatterns?: SbusBannedFilenamePatternsOptions | boolean;
  /** Bans `@customElement(...)`, `customElements.define(...)`, and `customElements` aliasing in pure element modules. */
  readonly pureElementFiles?: SbusPureElementFilesOptions;
}

const DEFAULT_SOURCE_FILES: readonly string[] = [
  'src/**/*.{ts,tsx,js,jsx,mjs}',
  'main.ts',
  'app/src/**/*.{ts,tsx,js,jsx,mjs}',
  'apps/*/src/**/*.{ts,tsx,js,jsx,mjs}',
  'apps/*/main.ts',
  'packages/*/src/**/*.{ts,tsx,js,jsx,mjs}',
];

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

const WORKER_ALLOWED_BROWSER_GLOBALS = new Set(['navigator', 'location', 'Event', 'CustomEvent']);
const GLOBAL_HOST_OBJECTS: readonly string[] = ['globalThis', 'self', 'window'];

function buildCustomElementLintRule(
  opts: SbusEslintConfigOptions['customElementLint'],
): Linter.RulesRecord {
  if (opts?.enabled === false) return {};
  if (opts && (opts.sourceDirs || opts.ignoredTags || opts.manifest)) {
    return {
      'sbus/valid-custom-element-bindings': [
        'error',
        {
          ...(opts.sourceDirs ? { sourceDirs: opts.sourceDirs } : {}),
          ...(opts.ignoredTags ? { ignoredTags: opts.ignoredTags } : {}),
          ...(opts.manifest ? { manifest: opts.manifest } : {}),
        },
      ],
    };
  }
  return { 'sbus/valid-custom-element-bindings': 'error' };
}

function buildMaxLinesConfig(
  maxLinesOpt: SbusEslintConfigOptions['maxLines'],
): Linter.Config | null {
  let level: Linter.RuleSeverity = 'error';
  let max = 500;
  let skipBlankLines = true;
  let skipComments = true;
  let files = DEFAULT_MAX_LINES_FILES;
  let ignores = DEFAULT_MAX_LINES_IGNORES;

  if (typeof maxLinesOpt === 'string' || typeof maxLinesOpt === 'number') {
    level = maxLinesOpt;
  } else if (maxLinesOpt && typeof maxLinesOpt === 'object') {
    level = maxLinesOpt.level ?? 'error';
    max = maxLinesOpt.max ?? 500;
    skipBlankLines = maxLinesOpt.skipBlankLines ?? true;
    skipComments = maxLinesOpt.skipComments ?? true;
    files = maxLinesOpt.files ?? DEFAULT_MAX_LINES_FILES;
    ignores = maxLinesOpt.ignores ?? DEFAULT_MAX_LINES_IGNORES;
  }

  if (level === 'off' || level === 0 || files.length === 0) return null;
  return {
    files: [...files],
    ignores: [...ignores],
    rules: {
      'max-lines': [level, { max, skipBlankLines, skipComments }],
    },
  };
}

function buildMaxLinesPerFunctionConfig(
  opt: SbusEslintConfigOptions['maxLinesPerFunction'],
): Linter.Config | null {
  if (opt === undefined) return null;
  let level: Linter.RuleSeverity = 'error';
  let max = 150;
  let skipBlankLines = true;
  let skipComments = true;
  let iifes: boolean | undefined;
  let files = DEFAULT_MAX_LINES_FILES;
  let ignores = DEFAULT_MAX_LINES_IGNORES;

  if (typeof opt === 'string' || typeof opt === 'number') {
    level = opt;
  } else {
    level = opt.level ?? 'error';
    max = opt.max ?? 150;
    skipBlankLines = opt.skipBlankLines ?? true;
    skipComments = opt.skipComments ?? true;
    iifes = opt.IIFEs;
    files = opt.files ?? DEFAULT_MAX_LINES_FILES;
    ignores = opt.ignores ?? DEFAULT_MAX_LINES_IGNORES;
  }

  if (level === 'off' || level === 0 || files.length === 0) return null;
  return {
    files: [...files],
    ignores: [...ignores],
    rules: {
      'max-lines-per-function': [
        level,
        {
          max,
          skipBlankLines,
          skipComments,
          ...(iifes !== undefined ? { IIFEs: iifes } : {}),
        },
      ],
    },
  };
}

function buildDynamicImportConfigs(dynOpts: SbusDisallowDynamicImportsOptions): Linter.Config[] {
  const dynFiles = dynOpts.files ?? DEFAULT_SOURCE_FILES;
  if (dynFiles.length === 0) return [];
  const baseIgnores = dynOpts.ignores ?? DEFAULT_DOC_COMMENT_IGNORES;
  const globMsg = dynOpts.message ?? 'Vite import.meta.glob* is forbidden in portable ESM modules.';
  return [
    {
      files: [...dynFiles],
      ignores: [...baseIgnores, ...(dynOpts.allowFiles ?? [])],
      rules: {
        'no-restricted-syntax': [
          'error',
          {
            selector: 'ImportExpression',
            message:
              dynOpts.message ??
              'Dynamic import() is restricted to approved lazy-loading entry points.',
          },
          {
            selector:
              'MemberExpression[object.type="MetaProperty"][object.meta.name="import"][object.property.name="meta"][property.name=/^glob/]',
            message: globMsg,
          },
          {
            selector:
              'MemberExpression[object.type="MetaProperty"][object.meta.name="import"][object.property.name="meta"][computed=true][property.value=/^glob/]',
            message: globMsg,
          },
        ],
      },
    },
    {
      files: [...dynFiles],
      ignores: [...baseIgnores, ...(dynOpts.allowMetaUrlFiles ?? dynOpts.allowFiles ?? [])],
      rules: {
        'sbus/no-meta-url-imports': dynOpts.metaUrlMessage
          ? ['error', { message: dynOpts.metaUrlMessage }]
          : 'error',
      },
    },
  ];
}

function buildNoDomConfigEntry(
  files: readonly string[],
  ignores: readonly string[] | undefined,
  browserGlobals: Linter.Globals,
  restrictedGlobals: readonly string[],
  scopeLabel: string,
  allowedInWorker: boolean,
): Linter.Config {
  const globalsOff: Linter.Globals = Object.fromEntries(
    Object.keys(browserGlobals)
      .filter((k) => !allowedInWorker || !WORKER_ALLOWED_BROWSER_GLOBALS.has(k))
      .map((k) => [k, 'off']),
  );
  const restrictedProps = GLOBAL_HOST_OBJECTS.flatMap((object) =>
    restrictedGlobals.map((property) => ({
      object,
      property,
      message: `DOM/browser global '${object}.${property}' is forbidden in ${scopeLabel}.`,
    })),
  );
  return {
    files: [...files],
    ...(ignores && ignores.length > 0 ? { ignores: [...ignores] } : {}),
    languageOptions: { globals: globalsOff },
    rules: {
      'no-restricted-globals': [
        'error',
        ...restrictedGlobals.map((name) => ({
          name,
          message: `DOM/browser global '${name}' is forbidden in ${scopeLabel}.`,
        })),
      ],
      'no-restricted-properties': ['error', ...restrictedProps],
    },
  };
}

function buildNoDomGlobalsConfigs(
  noDomOpts: SbusNoDomGlobalsOptions,
  browserGlobals: Linter.Globals,
): Linter.Config[] {
  const out: Linter.Config[] = [];
  if (noDomOpts.files.length > 0) {
    out.push(
      buildNoDomConfigEntry(
        noDomOpts.files,
        noDomOpts.ignores,
        browserGlobals,
        DOM_RESTRICTED_GLOBALS,
        'zero-DOM modules',
        false,
      ),
    );
  }
  if (noDomOpts.workerFiles && noDomOpts.workerFiles.length > 0) {
    out.push(
      buildNoDomConfigEntry(
        noDomOpts.workerFiles,
        noDomOpts.ignores,
        browserGlobals,
        WORKER_DOM_RESTRICTED_GLOBALS,
        'worker modules',
        true,
      ),
    );
  }
  return out;
}

/**
 * Builds a complete ESLint 9/10 flat configuration array incorporating `@eslint/js`,
 * `typescript-eslint`, `sbus` plugin rules, optional SPDX/JSDoc enforcement, repo-specific
 * `extraConfigs`, and trailing `eslint-config-prettier`.
 */
export function createSbusEslintConfig(options: SbusEslintConfigOptions): Linter.Config[] {
  const configs: Linter.Config[] = [
    { ignores: [...DEFAULT_IGNORES, ...(options.extraIgnores ?? [])] },
    options.js.configs.recommended,
    ...(options.tseslint.configs.recommended as Linter.Config[]),
    {
      plugins: { sbus: sbusEslintPlugin },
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
          { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
        ],
        '@typescript-eslint/no-explicit-any': 'warn',
        '@typescript-eslint/no-non-null-assertion': 'off',
        '@typescript-eslint/consistent-type-imports': options.consistentTypeImports ?? 'error',
        'sbus/no-host-context': 'error',
        ...buildCustomElementLintRule(options.customElementLint),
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

  const maxLinesCfg = buildMaxLinesConfig(options.maxLines);
  if (maxLinesCfg) configs.push(maxLinesCfg);

  const maxLinesPerFnCfg = buildMaxLinesPerFunctionConfig(options.maxLinesPerFunction);
  if (maxLinesPerFnCfg) configs.push(maxLinesPerFnCfg);

  if (options.boundaries && options.boundaries.length > 0) {
    configs.push({
      files: ['**/*.{ts,tsx,js,jsx,mjs,cjs}'],
      rules: {
        'sbus/import-boundaries': [
          'error',
          {
            rules: [...options.boundaries],
            ...(options.rootDir ? { rootDir: options.rootDir } : {}),
          },
        ],
      },
    });
  }

  if (options.disallowDynamicImports) {
    configs.push(...buildDynamicImportConfigs(options.disallowDynamicImports));
  }

  if (options.noDomGlobals) {
    configs.push(...buildNoDomGlobalsConfigs(options.noDomGlobals, options.globals.browser));
  }

  if (options.bannedFilenamePatterns) {
    const bannedOpts =
      typeof options.bannedFilenamePatterns === 'object' ? options.bannedFilenamePatterns : {};
    const bannedFiles = bannedOpts.files ?? DEFAULT_SOURCE_FILES;
    if (bannedFiles.length > 0) {
      configs.push({
        files: [...bannedFiles],
        ignores: [...(bannedOpts.ignores ?? DEFAULT_DOC_COMMENT_IGNORES)],
        rules: {
          'sbus/no-grab-bag-filenames': bannedOpts.patterns
            ? ['error', { patterns: [...bannedOpts.patterns] }]
            : 'error',
        },
      });
    }
  }

  if (options.pureElementFiles && options.pureElementFiles.files.length > 0) {
    configs.push({
      files: [...options.pureElementFiles.files],
      ignores: [...(options.pureElementFiles.ignores ?? DEFAULT_DOC_COMMENT_IGNORES)],
      rules: { 'sbus/no-custom-element-define': 'error' },
    });
  }

  if (options.extraConfigs && options.extraConfigs.length > 0) {
    configs.push(...options.extraConfigs);
  }

  configs.push(options.prettierConfig);
  return configs;
}
