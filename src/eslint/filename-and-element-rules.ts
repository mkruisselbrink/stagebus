// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Custom ESLint rules (`sbus/no-grab-bag-filenames` and `sbus/no-custom-element-define`)
 * and shared DOM-global restriction constants for zero-DOM and worker contexts.
 */

import path from 'node:path';
import type { Rule } from 'eslint';
import type * as ESTree from 'estree';

/** Browser/DOM global identifiers forbidden in zero-DOM modules via `noDomGlobals`. */
export const DOM_RESTRICTED_GLOBALS: readonly string[] = [
  'window',
  'document',
  'localStorage',
  'sessionStorage',
  'navigator',
  'location',
  'history',
  'HTMLElement',
  'Element',
  'Node',
  'CustomEvent',
  'Event',
  'customElements',
  'MutationObserver',
  'ResizeObserver',
  'IntersectionObserver',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'getComputedStyle',
  'matchMedia',
  'alert',
  'confirm',
  'prompt',
  'XMLHttpRequest',
];

const WORKER_ALLOWED_GLOBALS = new Set(['navigator', 'location', 'Event', 'CustomEvent']);

/**
 * Browser/DOM global identifiers forbidden in Web Worker, Service Worker, and
 * AudioWorklet modules (preserves `navigator`, `location`, `Event`, and `CustomEvent`).
 */
export const WORKER_DOM_RESTRICTED_GLOBALS: readonly string[] = DOM_RESTRICTED_GLOBALS.filter(
  (name) => !WORKER_ALLOWED_GLOBALS.has(name),
);

/** Options for the `sbus/no-grab-bag-filenames` ESLint rule. */
export interface NoGrabBagFilenamesOptions {
  /**
   * Filename glob patterns to disallow (defaults to
   * `['*-helpers.*', '*-helper.*', '*-utils.*', '*-util.*', '*-sections.*', '*.helpers.*', '*.utils.*']`).
   */
  readonly patterns?: readonly string[];
}

const DEFAULT_GRAB_BAG_PATTERNS: readonly string[] = [
  '*-helpers.*',
  '*-helper.*',
  '*-utils.*',
  '*-util.*',
  '*-sections.*',
  '*.helpers.*',
  '*.utils.*',
];

function filenameGlobToRegExp(pattern: string): RegExp {
  const escaped = pattern
    .replace(/[.+^$|()[\]\\{}]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`);
}

/** ESLint rule banning grab-bag filenames such as `*-helpers.*`, `*-utils.*`, and `*-sections.*`. */
export const noGrabBagFilenamesRule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow grab-bag filenames such as *-helpers.*, *-utils.*, and *-sections.*.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          patterns: { type: 'array', items: { type: 'string', minLength: 1 } },
        },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const rawFilename = context.filename;
    if (!rawFilename || rawFilename === '<input>') return {};

    const opts = (context.options[0] ?? {}) as NoGrabBagFilenamesOptions;
    const patterns = opts.patterns ?? DEFAULT_GRAB_BAG_PATTERNS;
    if (patterns.length === 0) return {};

    const baseName = path.posix.basename(rawFilename.replace(/\\/g, '/'));
    const matched = patterns.find((p) => filenameGlobToRegExp(p).test(baseName));
    if (!matched) return {};

    return {
      Program(node) {
        context.report({
          node,
          loc: { line: 1, column: 0 },
          message: `Grab-bag filename '${baseName}' matches disallowed pattern '${matched}'. Name modules by domain role instead.`,
        });
      },
    };
  },
};

const CUSTOM_ELEMENTS_ALIAS_MESSAGE =
  'Pure custom element modules must not alias or reference customElements directly (except typeof checks and direct customElements.get(...) calls).';

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isCustomElementDecorator(node: Rule.Node): boolean {
  const expr = Reflect.get(node, 'expression');
  if (!isObjectRecord(expr)) return false;
  if (expr.type === 'Identifier' && expr.name === 'customElement') return true;
  if (expr.type === 'CallExpression' && isObjectRecord(expr.callee)) {
    const callee = expr.callee;
    if (callee.type === 'Identifier' && callee.name === 'customElement') return true;
    if (
      callee.type === 'MemberExpression' &&
      isObjectRecord(callee.property) &&
      callee.property.type === 'Identifier' &&
      callee.property.name === 'customElement'
    ) {
      return true;
    }
  }
  return false;
}

function getStaticStringKey(expr: ESTree.Expression | ESTree.PrivateIdentifier): string | null {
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

function isStaticMemberKey(member: ESTree.MemberExpression, keyName: string): boolean {
  if (!member.computed && member.property.type === 'Identifier') {
    return member.property.name === keyName;
  }
  if (member.computed) {
    return getStaticStringKey(member.property) === keyName;
  }
  return false;
}

function isReflectReceiver(expr: ESTree.Expression | ESTree.Super): boolean {
  if (expr.type === 'Identifier' && expr.name === 'Reflect') return true;
  if (expr.type === 'MemberExpression' && isStaticMemberKey(expr, 'Reflect')) return true;
  return false;
}

function isReflectGetCustomElementsCall(node: ESTree.CallExpression): boolean {
  const callee = node.callee;
  if (callee.type !== 'MemberExpression') return false;
  if (!isStaticMemberKey(callee, 'get') || !isReflectReceiver(callee.object)) return false;
  if (node.arguments.length < 2) return false;
  const keyArg = node.arguments[1];
  if (!keyArg || keyArg.type === 'SpreadElement') return false;
  return getStaticStringKey(keyArg) === 'customElements';
}

function isCustomElementsReceiver(expr: ESTree.Expression | ESTree.Super): boolean {
  if (expr.type === 'Identifier' && expr.name === 'customElements') return true;
  if (expr.type === 'MemberExpression' && isStaticMemberKey(expr, 'customElements')) return true;
  return false;
}

function isCustomElementsDefineCall(node: ESTree.CallExpression): boolean {
  const callee = node.callee;
  if (callee.type !== 'MemberExpression') return false;
  if (!isStaticMemberKey(callee, 'define')) return false;
  return isCustomElementsReceiver(callee.object);
}

interface AstNodeLike {
  readonly type: string;
}

function isAstNodeLike(value: unknown): value is AstNodeLike {
  return isObjectRecord(value) && typeof value.type === 'string';
}

function getParentNode(node: object): AstNodeLike | null {
  const parent = Reflect.get(node, 'parent');
  return isAstNodeLike(parent) ? parent : null;
}

function isInTypePosition(node: Rule.Node): boolean {
  let curr: object = node;
  let parent = getParentNode(node);
  while (parent) {
    const parentType = parent.type;
    if (
      parentType === 'TSAsExpression' ||
      parentType === 'TSSatisfiesExpression' ||
      parentType === 'TSTypeAssertion'
    ) {
      if (Reflect.get(parent, 'typeAnnotation') === curr) return true;
      curr = parent;
      parent = getParentNode(parent);
      continue;
    }
    if (parentType === 'TSNonNullExpression') {
      curr = parent;
      parent = getParentNode(parent);
      continue;
    }
    if (parentType.startsWith('TS')) {
      return true;
    }
    return false;
  }
  return false;
}

function isTypeofOperand(node: Rule.Node): boolean {
  const parent = node.parent;
  return Boolean(
    parent &&
    parent.type === 'UnaryExpression' &&
    parent.operator === 'typeof' &&
    parent.argument === node,
  );
}

function isDirectGetCallReceiver(node: Rule.Node): boolean {
  const parent = node.parent;
  if (!parent || parent.type !== 'MemberExpression' || parent.object !== node) {
    return false;
  }
  if (!isStaticMemberKey(parent, 'get')) return false;
  const grand = parent.parent;
  return Boolean(grand && grand.type === 'CallExpression' && grand.callee === parent);
}

function isPartOfReportedDefineCall(node: Rule.Node): boolean {
  const parent = node.parent;
  if (!parent || parent.type !== 'MemberExpression' || parent.object !== node) {
    return false;
  }
  if (!isStaticMemberKey(parent, 'define')) return false;
  const grand = parent.parent;
  return Boolean(grand && grand.type === 'CallExpression' && grand.callee === parent);
}

function isNonValueIdentifierPosition(node: ESTree.Identifier & Rule.NodeParentExtension): boolean {
  const parent = node.parent;
  if (!parent) return false;
  if (parent.type === 'MemberExpression' && !parent.computed && parent.property === node) {
    return true;
  }
  if (parent.type === 'Property') {
    const grand = parent.parent;
    if (grand && grand.type === 'ObjectPattern') {
      return false;
    }
    return !parent.computed && !parent.shorthand && parent.key === node;
  }
  if (
    (parent.type === 'MethodDefinition' || parent.type === 'PropertyDefinition') &&
    !parent.computed &&
    parent.key === node
  ) {
    return true;
  }
  if (
    parent.type === 'ImportSpecifier' ||
    parent.type === 'ImportDefaultSpecifier' ||
    parent.type === 'ImportNamespaceSpecifier' ||
    parent.type === 'ExportSpecifier' ||
    parent.type === 'LabeledStatement' ||
    parent.type === 'BreakStatement' ||
    parent.type === 'ContinueStatement'
  ) {
    return true;
  }
  if (parent.type === 'VariableDeclarator' && parent.id === node) {
    return true;
  }
  if (parent.type === 'FunctionDeclaration' || parent.type === 'FunctionExpression') {
    return parent.id === node || parent.params.includes(node);
  }
  if (parent.type === 'ArrowFunctionExpression') {
    return parent.params.includes(node);
  }
  return false;
}

/**
 * ESLint rule banning `@customElement(...)`, `customElements.define(...)`, and
 * `customElements` aliasing in pure element class modules.
 */
export const noCustomElementDefineRule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow @customElement(...) decorators, customElements.define(...) calls, and customElements aliasing in pure element class modules.',
    },
    schema: [],
  },
  create(context) {
    return {
      Decorator(node: Rule.Node) {
        if (isCustomElementDecorator(node)) {
          context.report({
            node,
            message:
              'Pure custom element modules must not use @customElement(...); register tags in define/*.ts instead.',
          });
        }
      },
      CallExpression(node) {
        if (isCustomElementsDefineCall(node)) {
          context.report({
            node,
            message:
              'Pure custom element modules must not call customElements.define(...); register tags in define/*.ts instead.',
          });
          return;
        }
        if (isReflectGetCustomElementsCall(node)) {
          context.report({ node, message: CUSTOM_ELEMENTS_ALIAS_MESSAGE });
        }
      },
      ObjectPattern(node) {
        for (const prop of node.properties) {
          if (
            prop.type === 'Property' &&
            prop.computed &&
            getStaticStringKey(prop.key) === 'customElements'
          ) {
            context.report({ node: prop, message: CUSTOM_ELEMENTS_ALIAS_MESSAGE });
          }
        }
      },
      MemberExpression(node) {
        if (!isStaticMemberKey(node, 'customElements')) return;
        if (isInTypePosition(node)) return;
        if (isTypeofOperand(node) || isDirectGetCallReceiver(node)) return;
        if (isPartOfReportedDefineCall(node)) return;
        context.report({ node, message: CUSTOM_ELEMENTS_ALIAS_MESSAGE });
      },
      Identifier(node) {
        if (node.name !== 'customElements') return;
        if (isNonValueIdentifierPosition(node) || isInTypePosition(node)) return;
        if (isTypeofOperand(node) || isDirectGetCallReceiver(node)) return;
        if (isPartOfReportedDefineCall(node)) return;
        context.report({ node, message: CUSTOM_ELEMENTS_ALIAS_MESSAGE });
      },
    };
  },
};
