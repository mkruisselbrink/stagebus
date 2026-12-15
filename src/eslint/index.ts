// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared ESLint plugin (`stagebus/eslint`) enforcing StageBus and suite-wide invariants:
 * - `sbus/spdx-header`: compact SPDX license header (configurable `license`, default `'MIT'`)
 * - `sbus/no-host-context`: disallow `:host-context()` in Shadow DOM CSS templates
 * - `sbus/require-doc-comments`: brief JSDoc on every source file, class, and exported declaration
 */

import type { ESLint, Rule } from 'eslint';

/** Options for the `sbus/spdx-header` ESLint rule. */
export interface SpdxHeaderRuleOptions {
  /** Expected `SPDX-License-Identifier` value. Defaults to `'MIT'`. */
  readonly license?: string;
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
        },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const opts = (context.options[0] ?? {}) as SpdxHeaderRuleOptions;
    const expectedLicense = opts.license ?? 'MIT';
    return {
      Program(node) {
        const text = context.sourceCode.getText();
        if (
          !text.startsWith('// Copyright (C) ') ||
          !text.includes(`SPDX-License-Identifier: ${expectedLicense}`)
        ) {
          context.report({
            node,
            loc: { line: 1, column: 0 },
            message: `Source files must start with a compact copyright header and 'SPDX-License-Identifier: ${expectedLicense}'.`,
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
    schema: [],
  },
  create(context) {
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
};

/** ESLint plugin exporting `sbus/spdx-header`, `sbus/no-host-context`, and `sbus/require-doc-comments`. */
export const sbusEslintPlugin: ESLint.Plugin = {
  rules: {
    'spdx-header': spdxHeaderRule,
    'no-host-context': noHostContextRule,
    'require-doc-comments': requireDocCommentsRule,
  },
};

/** Default export of `sbusEslintPlugin` for ESLint flat config `plugins: { sbus: sbusEslintPlugin }`. */
export default sbusEslintPlugin;
