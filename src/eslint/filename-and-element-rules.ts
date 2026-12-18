// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Custom ESLint rules (`sbus/no-grab-bag-filenames` and `sbus/no-custom-element-define`)
 * and shared DOM-global restriction constants.
 */

import path from 'node:path';
import type { Rule } from 'eslint';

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

/** Options for the `sbus/no-grab-bag-filenames` ESLint rule. */
export interface NoGrabBagFilenamesOptions {
  /** Filename glob patterns to disallow (defaults to `['*-helpers.*', '*-sections.*']`). */
  readonly patterns?: readonly string[];
}

const DEFAULT_GRAB_BAG_PATTERNS: readonly string[] = ['*-helpers.*', '*-sections.*'];

function filenameGlobToRegExp(pattern: string): RegExp {
  const escaped = pattern
    .replace(/[.+^$|()[\]\\{}]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`);
}

/** ESLint rule banning grab-bag filenames such as `*-helpers.*` and `*-sections.*`. */
export const noGrabBagFilenamesRule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow grab-bag filenames such as *-helpers.* and *-sections.*.',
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

interface DecoratorLike {
  readonly expression?: {
    readonly type?: string;
    readonly name?: string;
    readonly callee?: {
      readonly type?: string;
      readonly name?: string;
      readonly property?: { readonly type?: string; readonly name?: string };
    };
  };
}

interface CallExpressionLike {
  readonly callee?: {
    readonly type?: string;
    readonly computed?: boolean;
    readonly object?: {
      readonly type?: string;
      readonly name?: string;
      readonly property?: { readonly type?: string; readonly name?: string };
    };
    readonly property?: {
      readonly type?: string;
      readonly name?: string;
      readonly value?: unknown;
    };
  };
}

function isCustomElementDecorator(node: DecoratorLike): boolean {
  const expr = node.expression;
  if (!expr) return false;
  if (expr.type === 'Identifier' && expr.name === 'customElement') return true;
  if (expr.type === 'CallExpression' && expr.callee) {
    if (expr.callee.type === 'Identifier' && expr.callee.name === 'customElement') return true;
    if (
      expr.callee.type === 'MemberExpression' &&
      expr.callee.property?.type === 'Identifier' &&
      expr.callee.property.name === 'customElement'
    ) {
      return true;
    }
  }
  return false;
}

function isCustomElementsDefineCall(node: CallExpressionLike): boolean {
  const callee = node.callee;
  if (!callee || callee.type !== 'MemberExpression') return false;

  const isDefineMethod =
    (!callee.computed &&
      callee.property?.type === 'Identifier' &&
      callee.property.name === 'define') ||
    (callee.computed && callee.property?.type === 'Literal' && callee.property.value === 'define');
  if (!isDefineMethod) return false;

  const obj = callee.object;
  if (!obj) return false;
  if (obj.type === 'Identifier' && obj.name === 'customElements') return true;
  if (
    obj.type === 'MemberExpression' &&
    obj.property?.type === 'Identifier' &&
    obj.property.name === 'customElements'
  ) {
    return true;
  }
  return false;
}

/** ESLint rule banning `@customElement(...)` and `customElements.define(...)` in pure element modules. */
export const noCustomElementDefineRule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow @customElement(...) decorators and customElements.define(...) calls in pure element class modules.',
    },
    schema: [],
  },
  create(context) {
    return {
      Decorator(rawNode: Rule.Node) {
        const node = rawNode as unknown as DecoratorLike;
        if (isCustomElementDecorator(node)) {
          context.report({
            node: rawNode,
            message:
              'Pure custom element modules must not use @customElement(...); register tags in define/*.ts instead.',
          });
        }
      },
      CallExpression(rawNode) {
        const node = rawNode as unknown as CallExpressionLike;
        if (isCustomElementsDefineCall(node)) {
          context.report({
            node: rawNode,
            message:
              'Pure custom element modules must not call customElements.define(...); register tags in define/*.ts instead.',
          });
        }
      },
    };
  },
};
