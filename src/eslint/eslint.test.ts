// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import path from 'node:path';
import js from '@eslint/js';
import { ESLint, Linter } from 'eslint';
import prettierConfig from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import { createSbusEslintConfig, sbusEslintPlugin } from './index.js';

function lintWithPlugin(
  code: string,
  rules: Linter.RulesRecord,
  filename = 'src/sample.ts',
): Linter.LintMessage[] {
  const linter = new Linter({ configType: 'flat' });
  return linter.verify(
    code,
    [
      ...(tseslint.configs.recommended as Linter.Config[]),
      {
        files: ['**/*.ts'],
        plugins: { sbus: sbusEslintPlugin },
        rules,
      },
    ],
    { filename },
  );
}

describe('stagebus/eslint', () => {
  it('enforces sbus/spdx-header with default MIT and custom license identifiers', () => {
    const mitCode = `// Copyright (C) 2026 StageBus Contributors\n// SPDX-License-Identifier: MIT\nexport const x = 1;\n`;
    const gplCode = `// Copyright (C) 2026 App Contributors\n// SPDX-License-Identifier: GPL-3.0-or-later\nexport const x = 1;\n`;

    expect(lintWithPlugin(mitCode, { 'sbus/spdx-header': 'error' })).toEqual([]);
    expect(lintWithPlugin(gplCode, { 'sbus/spdx-header': 'error' })).toHaveLength(1);
    expect(
      lintWithPlugin(gplCode, {
        'sbus/spdx-header': ['error', { license: 'GPL-3.0-or-later' }],
      }),
    ).toEqual([]);
    expect(
      lintWithPlugin(mitCode, {
        'sbus/spdx-header': ['error', { license: 'GPL-3.0-or-later' }],
      }),
    ).toHaveLength(1);
  });

  it('enforces sbus/spdx-header holder option with exact year/range matching', () => {
    const validSingleYear = `// Copyright (C) 2026 StageBus Contributors\n// SPDX-License-Identifier: MIT\nexport const x = 1;\n`;
    const validYearRange = `// Copyright (C) 2024-2026 StageBus Contributors\n// SPDX-License-Identifier: MIT\nexport const x = 1;\n`;
    const wrongHolder = `// Copyright (C) 2026 WebSoundTools Contributors\n// SPDX-License-Identifier: MIT\nexport const x = 1;\n`;
    const missingYear = `// Copyright (C) StageBus Contributors\n// SPDX-License-Identifier: MIT\nexport const x = 1;\n`;

    const rule = {
      'sbus/spdx-header': ['error', { holder: 'StageBus Contributors' }] as Linter.RuleEntry,
    };
    expect(lintWithPlugin(validSingleYear, rule)).toEqual([]);
    expect(lintWithPlugin(validYearRange, rule)).toEqual([]);
    expect(lintWithPlugin(wrongHolder, rule)).toHaveLength(1);
    expect(lintWithPlugin(missingYear, rule)).toHaveLength(1);
  });

  it('enforces sbus/require-doc-comments in all-exports (default) vs exported-classes modes', () => {
    const sample = [
      '/** File-level doc comment. */',
      '',
      'const seed = 1;',
      'class InternalHelper {}',
      'export const VALUE = 42 + seed;',
      'export function helper(): number {',
      '  return VALUE;',
      '}',
      'export class UndocumentedClass {}',
      '/** Documented exported class. */',
      'export class DocumentedClass {}',
      '',
    ].join('\n');

    // Default ('all-exports'): flags InternalHelper, VALUE, helper, and UndocumentedClass (4 errors)
    const allExportsErrors = lintWithPlugin(sample, {
      'sbus/require-doc-comments': 'error',
      '@typescript-eslint/no-unused-vars': 'off',
    });
    expect(allExportsErrors).toHaveLength(4);

    // 'exported-classes': flags ONLY UndocumentedClass (1 error)
    const exportedClassesErrors = lintWithPlugin(sample, {
      'sbus/require-doc-comments': ['error', { docCommentScope: 'exported-classes' }],
      '@typescript-eslint/no-unused-vars': 'off',
    });
    expect(exportedClassesErrors).toHaveLength(1);
    expect(exportedClassesErrors[0]?.message).toContain('Exported classes');

    // Missing file-level JSDoc is still flagged in exported-classes mode
    const missingFileDoc = '/** Class doc. */\nexport class OnlyClass {}\n';
    const fileDocErrors = lintWithPlugin(missingFileDoc, {
      'sbus/require-doc-comments': ['error', { docCommentScope: 'exported-classes' }],
    });
    expect(fileDocErrors).toHaveLength(0);

    const noDocAtAll = 'const x = 1;\nexport class BareClass {}\n';
    const bareErrors = lintWithPlugin(noDocAtAll, {
      'sbus/require-doc-comments': ['error', { docCommentScope: 'exported-classes' }],
      '@typescript-eslint/no-unused-vars': 'off',
    });
    expect(bareErrors).toHaveLength(2);
  });

  it('createSbusEslintConfig builds a working flat config with custom options and extraConfigs', () => {
    const config = createSbusEslintConfig({
      js,
      tseslint,
      globals,
      prettierConfig,
      spdxFiles: ['src/**/*.ts'],
      spdxLicense: 'Apache-2.0',
      docCommentFiles: ['src/**/*.ts'],
      docCommentIgnores: ['**/*.test.ts', '**/index.ts'],
      docCommentScope: 'exported-classes',
      extraIgnores: ['app/public/**'],
      extraConfigs: [
        {
          files: ['src/**/*.ts'],
          rules: {
            'no-console': 'error',
          },
        },
      ],
    });

    expect(Array.isArray(config)).toBe(true);
    expect(config[0]?.ignores).toContain('**/node_modules/**');
    expect(config[0]?.ignores).toContain('app/public/**');
    expect(config[config.length - 1]).toBe(prettierConfig);

    const linter = new Linter({ configType: 'flat' });
    const badCode = [
      '// Copyright (C) 2026 Demo Contributors',
      '// SPDX-License-Identifier: MIT',
      '/** Demo file. */',
      'console.log("hi");',
      'export const ok = 1;',
      'export class MissingDoc {}',
    ].join('\n');

    const messages = linter.verify(badCode, config, { filename: 'src/demo.ts' });
    const ruleIds = messages.map((m) => m.ruleId);
    expect(ruleIds).toContain('sbus/spdx-header');
    expect(ruleIds).toContain('sbus/require-doc-comments');
    expect(ruleIds).toContain('no-console');

    // Ignored by docCommentIgnores (index.ts) should not trigger require-doc-comments
    const indexMessages = linter.verify(
      '// Copyright (C) 2026 Demo Contributors\n// SPDX-License-Identifier: Apache-2.0\nexport class IndexClass {}\n',
      config,
      { filename: 'src/index.ts' },
    );
    expect(indexMessages).toEqual([]);
  });

  it('createSbusEslintConfig enforces spdxHolder, maxLines, and consistentTypeImports options', () => {
    const linter = new Linter({ configType: 'flat' });

    const strictConfig = createSbusEslintConfig({
      js,
      tseslint,
      globals,
      prettierConfig,
      spdxFiles: ['src/**/*.ts'],
      spdxHolder: 'StageBus Contributors',
    });

    // Wrong holder + consistent-type-imports violation
    const typeImportCode = [
      '// Copyright (C) 2026 Wrong Contributors',
      '// SPDX-License-Identifier: MIT',
      "import { Foo } from './foo.js';",
      'export const val: Foo | null = null;',
    ].join('\n');

    const strictMsgs = linter.verify(typeImportCode, strictConfig, { filename: 'src/a.ts' });
    expect(strictMsgs.map((m) => m.ruleId)).toContain('sbus/spdx-header');
    expect(strictMsgs.map((m) => m.ruleId)).toContain('@typescript-eslint/consistent-type-imports');

    // Default maxLines: 500, skipBlankLines: true, skipComments: true
    const padComments = Array.from({ length: 120 }, () => '// comment').join('\n');
    const codeLines400 = Array.from({ length: 400 }, (_, i) => `export const v${i} = ${i};`).join(
      '\n',
    );
    const under500Effective = [
      '// Copyright (C) 2026 StageBus Contributors',
      '// SPDX-License-Identifier: MIT',
      padComments,
      codeLines400,
    ].join('\n');
    expect(linter.verify(under500Effective, strictConfig, { filename: 'src/ok.ts' })).toEqual([]);

    const codeLines505 = Array.from({ length: 505 }, (_, i) => `export const v${i} = ${i};`).join(
      '\n',
    );
    const over500 = [
      '// Copyright (C) 2026 StageBus Contributors',
      '// SPDX-License-Identifier: MIT',
      codeLines505,
    ].join('\n');
    const over500Msgs = linter.verify(over500, strictConfig, { filename: 'apps/demo/src/big.ts' });
    expect(over500Msgs.some((m) => m.ruleId === 'max-lines' && m.severity === 2)).toBe(true);
    // Test files are ignored by default maxLines ignores
    expect(linter.verify(over500, strictConfig, { filename: 'src/big.test.ts' })).toEqual([]);

    // Custom maxLines object (warn + skipBlankLines: false + skipComments: false) + consistentTypeImports: 'warn'
    const customConfig = createSbusEslintConfig({
      js,
      tseslint,
      globals,
      prettierConfig,
      maxLines: {
        level: 'warn',
        max: 5,
        skipBlankLines: false,
        skipComments: false,
      },
      consistentTypeImports: 'warn',
    });

    const sixLinesWithComments = [
      '// Copyright (C) 2026 StageBus Contributors',
      '// SPDX-License-Identifier: MIT',
      '',
      "import { Bar } from './bar.js';",
      'export const bar: Bar | null = null;',
      '// trailing comment',
    ].join('\n');

    const warnMsgs = linter.verify(sixLinesWithComments, customConfig, { filename: 'main.ts' });
    const maxLinesWarn = warnMsgs.find((m) => m.ruleId === 'max-lines');
    const typeImportWarn = warnMsgs.find(
      (m) => m.ruleId === '@typescript-eslint/consistent-type-imports',
    );
    expect(maxLinesWarn?.severity).toBe(1);
    expect(typeImportWarn?.severity).toBe(1);

    // Off disables both rules
    const offConfig = createSbusEslintConfig({
      js,
      tseslint,
      globals,
      prettierConfig,
      maxLines: 'off',
      consistentTypeImports: 'off',
    });
    expect(linter.verify(sixLinesWithComments, offConfig, { filename: 'src/off.ts' })).toEqual([]);
  });

  describe('known-bad probe fixtures against stagebus/eslint.config.js', () => {
    const repoRoot = path.resolve(import.meta.dirname, '../..');
    const eslint = new ESLint({
      cwd: repoRoot,
      overrideConfigFile: path.join(repoRoot, 'eslint.config.js'),
    });

    const header = [
      '// Copyright (C) 2026 StageBus Contributors',
      '// SPDX-License-Identifier: MIT',
      '/** Probe fixture. */',
    ].join('\n');

    async function lintProbe(relPath: string, body: string) {
      const code = `${header}\n${body}\n`;
      const [result] = await eslint.lintText(code, {
        filePath: path.join(repoRoot, relPath),
      });
      return result?.messages ?? [];
    }

    it('blocks disallowed cross-layer imports across contracts, utils, state, pwa/sw, ui, and charts', async () => {
      const probes: readonly { readonly file: string; readonly code: string }[] = [
        {
          file: 'src/contracts/wss/probe.ts',
          code: "import { announce } from '../../ui/controllers/announce.js';\nexport const p = announce;",
        },
        {
          file: 'src/contracts/wss/probe-charts.ts',
          code: "import { freqToX } from '../../charts/coord-math.js';\nexport const p = freqToX;",
        },
        {
          file: 'src/utils/probe.ts',
          code: "import { announce } from '../ui/controllers/announce.js';\nexport const p = announce;",
        },
        {
          file: 'src/state/probe.ts',
          code: "import { announce } from '../ui/controllers/announce.js';\nexport const p = announce;",
        },
        {
          file: 'src/pwa/sw/probe.ts',
          code: "import { registerAppServiceWorker } from '../client/register-sw.js';\nexport const p = registerAppServiceWorker;",
        },
        {
          file: 'src/pwa/sw/probe-ui.ts',
          code: "import { announce } from '../../ui/controllers/announce.js';\nexport const p = announce;",
        },
        {
          file: 'src/ui/probe.ts',
          code: "import { verifyCujDocs } from '../doc-tools/cuj/cuj-docs.js';\nexport const p = verifyCujDocs;",
        },
        {
          file: 'src/ui/probe-vite.ts',
          code: "import { createSbusPwaPlugin } from '../pwa/vite/vite-pwa-plugin.js';\nexport const p = createSbusPwaPlugin;",
        },
        {
          file: 'src/charts/probe.ts',
          code: "import { verifyCujDocs } from '../doc-tools/cuj/cuj-docs.js';\nexport const p = verifyCujDocs;",
        },
        {
          file: 'src/charts/probe-vite.ts',
          code: "import { createSbusPwaPlugin } from '../pwa/vite/vite-pwa-plugin.js';\nexport const p = createSbusPwaPlugin;",
        },
      ];

      for (const probe of probes) {
        const msgs = await lintProbe(probe.file, probe.code);
        expect(msgs.some((m) => m.ruleId === 'sbus/import-boundaries' && m.severity === 2)).toBe(
          true,
        );
      }
    });

    it('bans DOM globals in zero-DOM modules while allowing browser helpers url-search-sync and workspace-autosave', async () => {
      const badDomProbes: readonly { readonly file: string; readonly code: string }[] = [
        {
          file: 'src/contracts/wss/probe.ts',
          code: '/** Reads width. */\nexport function readWidth(): number {\n  return window.innerWidth;\n}',
        },
        {
          file: 'src/dsp/probe.ts',
          code: '/** Reads title. */\nexport function readTitle(): string {\n  return document.title;\n}',
        },
        {
          file: 'src/state/reactive-undo-store.ts',
          code: "/** Reads storage. */\nexport function readKey(): string | null {\n  return localStorage.getItem('k');\n}",
        },
        {
          file: 'src/pwa/sw/probe.ts',
          code: '/** Reads href. */\nexport function readHref(): string {\n  return window.location.href;\n}',
        },
      ];

      for (const probe of badDomProbes) {
        const msgs = await lintProbe(probe.file, probe.code);
        const ruleIds = msgs.map((m) => m.ruleId);
        expect(ruleIds.some((id) => id === 'no-restricted-globals' || id === 'no-undef')).toBe(
          true,
        );
      }

      // Browser helpers in src/state/ must remain unrestricted
      const urlSyncMsgs = await lintProbe(
        'src/state/url-search-sync.ts',
        '/** Reads search. */\nexport function readSearch(): string {\n  return window.location.search;\n}',
      );
      expect(urlSyncMsgs.filter((m) => m.severity === 2)).toEqual([]);

      const autosaveMsgs = await lintProbe(
        'src/state/workspace-autosave.ts',
        "/** Reads storage. */\nexport function readAutosave(): string | null {\n  return localStorage.getItem('ws');\n}",
      );
      expect(autosaveMsgs.filter((m) => m.severity === 2)).toEqual([]);
    });

    it('bans @customElement and customElements.define in pure UI/audio-ui/charts files while allowing define/', async () => {
      const decoratorMsgs = await lintProbe(
        'src/ui/overlays/probe.ts',
        "/** Probe element. */\n@customElement('x-probe')\nexport class ProbeEl {}",
      );
      expect(decoratorMsgs.some((m) => m.ruleId === 'sbus/no-custom-element-define')).toBe(true);

      const defineMsgs = await lintProbe(
        'src/ui/overlays/probe-define.ts',
        "/** Probe element. */\nexport class ProbeEl extends HTMLElement {}\ncustomElements.define('x-probe', ProbeEl);",
      );
      expect(defineMsgs.some((m) => m.ruleId === 'sbus/no-custom-element-define')).toBe(true);

      const audioUiMsgs = await lintProbe(
        'src/audio-ui/probe.ts',
        "/** Probe audio element. */\nexport class ProbeAudioEl extends HTMLElement {}\ncustomElements.define('x-audio-probe', ProbeAudioEl);",
      );
      expect(audioUiMsgs.some((m) => m.ruleId === 'sbus/no-custom-element-define')).toBe(true);

      const defineAllowedMsgs = await lintProbe(
        'src/define/probe.ts',
        "/** Register probe. */\nexport class ProbeDefEl extends HTMLElement {}\ncustomElements.define('x-def-probe', ProbeDefEl);",
      );
      expect(defineAllowedMsgs.filter((m) => m.severity === 2)).toEqual([]);
    });

    it('bans grab-bag filenames, dynamic ImportExpression outside approved loaders, and SPDX holder mismatches', async () => {
      const helpersMsgs = await lintProbe(
        'src/utils/foo-helpers.ts',
        '/** Value. */\nexport const v = 1;',
      );
      expect(helpersMsgs.some((m) => m.ruleId === 'sbus/no-grab-bag-filenames')).toBe(true);

      const sectionsMsgs = await lintProbe(
        'src/ui/foo-sections.ts',
        '/** Value. */\nexport const v = 1;',
      );
      expect(sectionsMsgs.some((m) => m.ruleId === 'sbus/no-grab-bag-filenames')).toBe(true);

      const dynImportMsgs = await lintProbe(
        'src/utils/probe-dyn.ts',
        "/** Dynamic loader. */\nexport async function loadProbe(): Promise<unknown> {\n  return import('./id.js');\n}",
      );
      expect(dynImportMsgs.some((m) => m.ruleId === 'no-restricted-syntax')).toBe(true);

      const approvedDynImportMsgs = await lintProbe(
        'src/ui/controllers/lazy-load.ts',
        "/** Approved loader. */\nexport async function loadApproved(): Promise<unknown> {\n  return import('./announce.js');\n}",
      );
      expect(approvedDynImportMsgs.some((m) => m.ruleId === 'no-restricted-syntax')).toBe(false);

      // SPDX holder mismatch fails and match passes under stagebus/eslint.config.js
      const badHolderCode = [
        '// Copyright (C) 2026 WebSoundTools Contributors',
        '// SPDX-License-Identifier: MIT',
        '/** Probe. */',
        'export const x = 1;',
      ].join('\n');
      const [badHolderResult] = await eslint.lintText(badHolderCode, {
        filePath: path.join(repoRoot, 'src/utils/holder-probe.ts'),
      });
      expect(badHolderResult?.messages.some((m) => m.ruleId === 'sbus/spdx-header')).toBe(true);

      const goodHolderMsgs = await lintProbe(
        'src/utils/holder-probe.ts',
        '/** Value. */\nexport const x = 1;',
      );
      expect(goodHolderMsgs.filter((m) => m.severity === 2)).toEqual([]);
    });

    it('supports isolateSiblings, Vite ?worker query stripping, and allowTypeImports in createSbusEslintConfig', async () => {
      const featureConfig = createSbusEslintConfig({
        js,
        tseslint,
        globals,
        prettierConfig,
        boundaries: [
          {
            from: ['src/features/'],
            isolateSiblings: { root: 'src/features' },
            disallowResolved: [
              {
                prefix: 'src/threads/dsp.worker.ts',
                message: 'Workers are restricted.',
                allowTypeImports: true,
              },
            ],
          },
        ],
      });
      const featureEslint = new ESLint({
        cwd: repoRoot,
        overrideConfigFile: true,
        overrideConfig: featureConfig,
      });

      // Sibling feature import across 3 levels of ../ fails
      const [siblingRes] = await featureEslint.lintText(
        "import { y } from '../../../other/sub/mod.js';\nexport const x = y;\n",
        { filePath: path.join(repoRoot, 'src/features/alpha/deep/nested/file.ts') },
      );
      expect(siblingRes?.messages.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

      // Vite ?worker import fails
      const [workerRes] = await featureEslint.lintText(
        "import WorkerCtor from '../../threads/dsp.worker.ts?worker';\nexport const w = WorkerCtor;\n",
        { filePath: path.join(repoRoot, 'src/features/alpha/file.ts') },
      );
      expect(workerRes?.messages.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

      // Type-only import passes when allowTypeImports: true
      const [typeRes] = await featureEslint.lintText(
        "import type { WorkerMsg } from '../../threads/dsp.worker.js';\nexport type M = WorkerMsg;\n",
        { filePath: path.join(repoRoot, 'src/features/alpha/file.ts') },
      );
      expect(typeRes?.messages.filter((m) => m.severity === 2)).toEqual([]);
    });

    it('blocks depth-4 relatives, export *, export type (when disallowed), import().then(), ?worker&url, Windows separators, and noDomGlobals leakage', async () => {
      const probeConfig = createSbusEslintConfig({
        js,
        tseslint,
        globals,
        prettierConfig,
        boundaries: [
          {
            from: ['src/features/'],
            isolateSiblings: { root: 'src/features' },
            disallowResolved: [
              {
                prefix: 'src/threads/dsp.worker.ts',
                message: 'Workers are restricted.',
                allowTypeImports: true,
              },
              {
                prefix: 'src/ui/',
                message: 'UI is restricted.',
              },
            ],
          },
          {
            from: ['src\\win\\'],
            isolateSiblings: { root: 'src\\win' },
            disallowResolved: [{ prefix: 'src\\ui\\', message: 'Win UI is restricted.' }],
          },
        ],
        disallowDynamicImports: {
          files: ['src/**/*.ts'],
          allowFiles: ['src/features/allowed/loader.ts'],
        },
        noDomGlobals: {
          files: ['src/zero-dom/**'],
        },
        pureElementFiles: {
          files: ['src/ui/**/*.ts'],
        },
      });

      const probeEslint = new ESLint({
        cwd: repoRoot,
        overrideConfigFile: true,
        overrideConfig: probeConfig,
      });

      // Depth-4 relative path across sibling folders (including a new hypothetical folder)
      const [depth4Sibling] = await probeEslint.lintText(
        "import { y } from '../../../../new-hypothetical/sub/mod.js';\nexport const x = y;\n",
        { filePath: path.join(repoRoot, 'src/features/alpha/d1/d2/d3/file.ts') },
      );
      expect(depth4Sibling?.messages.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

      // export * from disallowed layer
      const [exportAll] = await probeEslint.lintText("export * from '../../ui/index.js';\n", {
        filePath: path.join(repoRoot, 'src/features/alpha/file.ts'),
      });
      expect(exportAll?.messages.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

      // export type { ... } from disallowed layer fails when allowTypeImports is not set, passes when true
      const [exportTypeDisallowed] = await probeEslint.lintText(
        "export type { SbusModal } from '../../ui/overlays/sbus-modal.js';\n",
        { filePath: path.join(repoRoot, 'src/features/alpha/file.ts') },
      );
      expect(
        exportTypeDisallowed?.messages.some((m) => m.ruleId === 'sbus/import-boundaries'),
      ).toBe(true);

      const [exportTypeAllowed] = await probeEslint.lintText(
        "export type { WorkerMsg } from '../../threads/dsp.worker.js';\n",
        { filePath: path.join(repoRoot, 'src/features/alpha/file.ts') },
      );
      expect(exportTypeAllowed?.messages.filter((m) => m.severity === 2)).toEqual([]);

      // Mixed type + value re-export still fails even when allowTypeImports is true
      const [exportMixed] = await probeEslint.lintText(
        "export { type WorkerMsg, startWorker } from '../../threads/dsp.worker.js';\n",
        { filePath: path.join(repoRoot, 'src/features/alpha/file.ts') },
      );
      expect(exportMixed?.messages.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

      // import('...').then(...) hits both sbus/import-boundaries and disallowDynamicImports
      const [dynThen] = await probeEslint.lintText(
        "export const p = import('../../ui/index.js').then((m) => m);\n",
        { filePath: path.join(repoRoot, 'src/features/alpha/file.ts') },
      );
      expect(dynThen?.messages.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);
      expect(dynThen?.messages.some((m) => m.ruleId === 'no-restricted-syntax')).toBe(true);

      // ?worker&url suffix is stripped before resolving
      const [workerUrl] = await probeEslint.lintText(
        "import WorkerUrl from '../../threads/dsp.worker.ts?worker&url';\nexport const u = WorkerUrl;\n",
        { filePath: path.join(repoRoot, 'src/features/alpha/file.ts') },
      );
      expect(workerUrl?.messages.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

      // Windows backslash patterns normalize properly
      const [winPattern] = await probeEslint.lintText(
        "import { b } from '../beta/mod.js';\nimport { u } from '../../ui/index.js';\nexport { b, u };\n",
        { filePath: path.join(repoRoot, 'src/win/alpha/file.ts') },
      );
      expect(
        winPattern?.messages.filter((m) => m.ruleId === 'sbus/import-boundaries'),
      ).toHaveLength(2);

      // noDomGlobals clears globals.browser ('off') and bans document/window/localStorage/navigator
      const zeroDomResolved = (await probeEslint.calculateConfigForFile(
        path.join(repoRoot, 'src/zero-dom/pure.ts'),
      )) as Linter.Config;
      expect(zeroDomResolved.languageOptions?.globals?.document).toBe('off');
      expect(zeroDomResolved.languageOptions?.globals?.window).toBe('off');
      expect(zeroDomResolved.languageOptions?.globals?.localStorage).toBe('off');
      expect(zeroDomResolved.languageOptions?.globals?.navigator).toBe('off');

      const [domLeak] = await probeEslint.lintText(
        "export const read = () => [document.title, window.innerWidth, localStorage.getItem('k'), navigator.userAgent];\n",
        { filePath: path.join(repoRoot, 'src/zero-dom/pure.ts') },
      );
      expect(domLeak?.messages.filter((m) => m.ruleId === 'no-restricted-globals')).toHaveLength(4);

      // sbus/no-custom-element-define catches window.customElements.define, computed ['define'], and namespaced decorator
      const [defineVariants] = await probeEslint.lintText(
        [
          'export class El extends HTMLElement {}',
          "window.customElements.define('x-win', El);",
          "customElements['define']('x-comp', El);",
        ].join('\n'),
        { filePath: path.join(repoRoot, 'src/ui/probe-variants.ts') },
      );
      expect(
        defineVariants?.messages.filter((m) => m.ruleId === 'sbus/no-custom-element-define'),
      ).toHaveLength(2);
    });
  });
});
