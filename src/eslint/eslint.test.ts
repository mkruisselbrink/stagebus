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
});
