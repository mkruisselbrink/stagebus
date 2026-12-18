// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import js from '@eslint/js';
import { Linter } from 'eslint';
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
});
