// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Core StageBus ESLint rules (`sbus/spdx-header`, `sbus/no-host-context`,
 * `sbus/require-doc-comments`, `sbus/no-meta-url-imports`) and the aggregated
 * {@link sbusEslintPlugin} object.
 */

import type { ESLint, Rule, SourceCode } from 'eslint';
import type * as ESTree from 'estree';
import { noCustomElementDefineRule, noGrabBagFilenamesRule } from './filename-and-element-rules.js';
import { importBoundariesRule } from './import-boundaries.js';
import { validCustomElementBindingsRule } from './valid-custom-element-bindings.js';

/** Options for the `sbus/spdx-header` ESLint rule. */
export interface SpdxHeaderRuleOptions {
  /** Expected `SPDX-License-Identifier` value. Defaults to `'MIT'`. */
  readonly license?: string;
  /** Expected copyright holder name on line 1 (e.g. `'StageBus Contributors'`). */
  readonly holder?: string;
}

/** Scope of declarations checked by the `sbus/require-doc-comments` ESLint rule. */
export type DocCommentScope = 'all-exports' | 'exported-classes';

/** Options for the `sbus/require-doc-comments` ESLint rule. */
export interface RequireDocCommentsRuleOptions {
  /** Which declarations require JSDoc comments in addition to the file-level comment. Defaults to `'all-exports'`. */
  readonly docCommentScope?: DocCommentScope;
}

/** Options for the `sbus/no-meta-url-imports` ESLint rule. */
export interface NoMetaUrlImportsRuleOptions {
  /** Custom error message reported on disallowed `new URL(..., import.meta.url)` expressions. */
  readonly message?: string;
}

/** ESLint rule enforcing a compact copyright and SPDX license header on line 1. */
export const spdxHeaderRule: Rule.RuleModule = {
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

/** ESLint rule banning `:host-context()` inside Shadow DOM template literals. */
export const noHostContextRule: Rule.RuleModule = {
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

type CommentTarget = Parameters<SourceCode['getCommentsBefore']>[0];

function isCommentTarget(value: unknown): value is CommentTarget {
  return typeof value === 'object' && value !== null && 'type' in value;
}

function getFirstDecoratorNode(node: object): CommentTarget | null {
  const direct = Reflect.get(node, 'decorators');
  if (Array.isArray(direct) && isCommentTarget(direct[0])) {
    return direct[0];
  }
  const decl = Reflect.get(node, 'declaration');
  if (typeof decl === 'object' && decl !== null) {
    const declDecorators = Reflect.get(decl, 'decorators');
    if (Array.isArray(declDecorators) && isCommentTarget(declDecorators[0])) {
      return declDecorators[0];
    }
  }
  return null;
}

/** ESLint rule requiring brief JSDoc comments on source files, classes, and exports. */
export const requireDocCommentsRule: Rule.RuleModule = {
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
    const hasLeadingJsDoc = (node: CommentTarget): boolean => {
      if (sourceCode.getCommentsBefore(node).some(isJsDoc)) return true;
      const firstDecorator = getFirstDecoratorNode(node);
      return Boolean(firstDecorator && sourceCode.getCommentsBefore(firstDecorator).some(isJsDoc));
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

function getStaticStringValue(expr: ESTree.Expression | ESTree.PrivateIdentifier): string | null {
  if (expr.type === 'Literal' && typeof expr.value === 'string') {
    return expr.value;
  }
  if (
    expr.type === 'TemplateLiteral' &&
    expr.expressions.length === 0 &&
    expr.quasis.length === 1
  ) {
    const q = expr.quasis[0];
    return q ? (q.value.cooked ?? q.value.raw) : null;
  }
  return null;
}

function isUrlCallee(callee: ESTree.Expression | ESTree.Super): boolean {
  if (callee.type === 'Identifier' && callee.name === 'URL') return true;
  if (callee.type !== 'MemberExpression') return false;
  if (!callee.computed) {
    return callee.property.type === 'Identifier' && callee.property.name === 'URL';
  }
  return getStaticStringValue(callee.property) === 'URL';
}

function isImportMetaUrlArg(arg: ESTree.Expression | ESTree.SpreadElement): boolean {
  if (arg.type !== 'MemberExpression') return false;
  if (
    arg.object.type !== 'MetaProperty' ||
    arg.object.meta.name !== 'import' ||
    arg.object.property.name !== 'meta'
  ) {
    return false;
  }
  if (!arg.computed && arg.property.type === 'Identifier') {
    return arg.property.name === 'url';
  }
  if (arg.computed) {
    return getStaticStringValue(arg.property) === 'url';
  }
  return false;
}

/** ESLint rule banning `new URL(..., import.meta.url)` outside approved worker/asset entry points. */
export const noMetaUrlImportsRule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow new URL(..., import.meta.url) outside approved entry points.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          message: { type: 'string', minLength: 1 },
        },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const opts = (context.options[0] ?? {}) as NoMetaUrlImportsRuleOptions;
    const message =
      opts.message ??
      'new URL(..., import.meta.url) is restricted to approved worker/asset entry points.';
    return {
      NewExpression(node) {
        if (!isUrlCallee(node.callee) || node.arguments.length < 2) return;
        const secondArg = node.arguments[1];
        if (!secondArg || !isImportMetaUrlArg(secondArg)) return;
        context.report({ node, message });
      },
    };
  },
};

/** ESLint plugin exporting all `sbus/*` rules. */
export const sbusEslintPlugin: ESLint.Plugin = {
  rules: {
    'spdx-header': spdxHeaderRule,
    'no-host-context': noHostContextRule,
    'require-doc-comments': requireDocCommentsRule,
    'valid-custom-element-bindings': validCustomElementBindingsRule,
    'import-boundaries': importBoundariesRule,
    'no-grab-bag-filenames': noGrabBagFilenamesRule,
    'no-custom-element-define': noCustomElementDefineRule,
    'no-meta-url-imports': noMetaUrlImportsRule,
  },
};
