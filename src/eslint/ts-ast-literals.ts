// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Low-level TypeScript AST literal, wrapper, import-alias, modifier, and decorator
 * helpers used by `lit-element-ast.ts` and `custom-element-extractor.ts`.
 */

import ts from 'typescript';

/** Collects string literal or no-substitution template literal values from an expression. */
export function collectStringLiterals(node: ts.Expression | undefined, out: Set<string>): void {
  if (!node) return;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    out.add(node.text);
  } else if (ts.isParenthesizedExpression(node)) {
    collectStringLiterals(node.expression, out);
  } else if (ts.isConditionalExpression(node)) {
    collectStringLiterals(node.whenTrue, out);
    collectStringLiterals(node.whenFalse, out);
  }
}

/** Returns the text of a string or no-substitution template literal expression, or `null`. */
export function getStringLiteralValue(node: ts.Expression | undefined): string | null {
  if (!node) return null;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text;
  }
  return null;
}

/** Unwraps parenthesized, `as`, type-assertion, and `satisfies` expressions. */
export function unwrapTypeWrapper(node: ts.Expression): ts.Expression {
  let cur = node;
  while (
    ts.isParenthesizedExpression(cur) ||
    ts.isAsExpression(cur) ||
    ts.isTypeAssertionExpression(cur) ||
    ts.isSatisfiesExpression(cur)
  ) {
    cur = cur.expression;
  }
  return cur;
}

/** Maps local imported identifier names to their original exported symbol names (single-hop). */
export function collectNamedImportAliases(sf: ts.SourceFile): Map<string, string> {
  const aliases = new Map<string, string>();
  for (const stmt of sf.statements) {
    if (!ts.isImportDeclaration(stmt)) continue;
    const bindings = stmt.importClause?.namedBindings;
    if (!bindings || !ts.isNamedImports(bindings)) continue;
    for (const spec of bindings.elements) {
      const originalName = spec.propertyName ? spec.propertyName.text : spec.name.text;
      aliases.set(spec.name.text, originalName);
    }
  }
  return aliases;
}

/** Returns the initializer expression of property `key` in a TypeScript object literal. */
export function getPropertyOption(
  obj: ts.ObjectLiteralExpression,
  key: string,
): ts.Expression | undefined {
  for (const prop of obj.properties) {
    if (!ts.isPropertyAssignment(prop)) continue;
    const propName = ts.isIdentifier(prop.name)
      ? prop.name.text
      : ts.isStringLiteral(prop.name)
        ? prop.name.text
        : null;
    if (propName === key) return prop.initializer;
  }
  return undefined;
}

/** Extracts call expressions from `@decorator(...)` annotations on a TypeScript AST node. */
export function extractDecoratorCalls(node: ts.HasDecorators): readonly ts.CallExpression[] {
  const decorators = ts.getDecorators(node);
  if (!decorators) return [];
  const calls: ts.CallExpression[] = [];
  for (const dec of decorators) {
    if (ts.isCallExpression(dec.expression)) {
      calls.push(dec.expression);
    }
  }
  return calls;
}

/** Returns the simple identifier name of a decorator call expression, or `null`. */
export function getDecoratorName(call: ts.CallExpression): string | null {
  if (ts.isIdentifier(call.expression)) return call.expression.text;
  return null;
}

/** Returns `true` when `node` carries a `private` or `protected` modifier. */
export function hasPrivateOrProtectedModifier(node: ts.HasModifiers): boolean {
  const mods = ts.getModifiers(node);
  if (!mods) return false;
  return mods.some(
    (m) => m.kind === ts.SyntaxKind.PrivateKeyword || m.kind === ts.SyntaxKind.ProtectedKeyword,
  );
}
