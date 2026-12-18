// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Low-level TypeScript AST utilities used by `custom-element-extractor.ts` to extract
 * reactive properties, dispatched events, JSDoc `@fires` tags, Shadow DOM `<slot>`s,
 * import aliases, and class inheritance names without invoking the type checker.
 */

import ts from 'typescript';
import type { CustomElementPropertySchema } from './custom-element-extractor.js';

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

function getPropertyOption(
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

function parseAttributeOption(
  propName: string,
  optionsNode: ts.Expression | undefined,
): { readonly skip: boolean; readonly attribute: string | false } {
  if (!optionsNode || !ts.isObjectLiteralExpression(optionsNode)) {
    return { skip: false, attribute: propName.toLowerCase() };
  }
  const stateOpt = getPropertyOption(optionsNode, 'state');
  if (stateOpt && stateOpt.kind === ts.SyntaxKind.TrueKeyword) {
    return { skip: true, attribute: false };
  }
  const attrOpt = getPropertyOption(optionsNode, 'attribute');
  if (!attrOpt) return { skip: false, attribute: propName.toLowerCase() };
  if (attrOpt.kind === ts.SyntaxKind.FalseKeyword) {
    return { skip: false, attribute: false };
  }
  if (attrOpt.kind === ts.SyntaxKind.TrueKeyword) {
    return { skip: false, attribute: propName.toLowerCase() };
  }
  const str = getStringLiteralValue(attrOpt);
  if (str !== null) {
    return { skip: false, attribute: str.toLowerCase() };
  }
  return { skip: false, attribute: propName.toLowerCase() };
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

function hasPrivateOrProtectedModifier(node: ts.HasModifiers): boolean {
  const mods = ts.getModifiers(node);
  if (!mods) return false;
  return mods.some(
    (m) => m.kind === ts.SyntaxKind.PrivateKeyword || m.kind === ts.SyntaxKind.ProtectedKeyword,
  );
}

/** Extracts `@fires <event-name>` declarations from the JSDoc comment preceding a class. */
export function extractFiresFromJsDoc(node: ts.ClassDeclaration, sourceText: string): string[] {
  const events: string[] = [];
  const headerEnd = node.name ? node.name.pos : node.getStart();
  const headerText = sourceText.slice(node.pos, headerEnd);
  const firesRe = /@fires\s+(?:\{[^}]*\}\s+)?([a-zA-Z0-9_:-]+)/g;
  let match: RegExpExecArray | null;
  while ((match = firesRe.exec(headerText)) !== null) {
    if (match[1]) events.push(match[1]);
  }
  return events;
}

function extractSlotsFromHtmlText(
  text: string,
  slots: Set<string>,
): { readonly hasDefaultSlot: boolean } {
  let hasDefaultSlot = false;
  const slotTagRe = /<slot\b([^>]*)>/gi;
  let match: RegExpExecArray | null;
  while ((match = slotTagRe.exec(text)) !== null) {
    const attrs = match[1] ?? '';
    const nameMatch = /\bname\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'=<>`]+))/i.exec(attrs);
    const slotName = nameMatch?.[1] ?? nameMatch?.[2] ?? nameMatch?.[3];
    if (slotName) {
      slots.add(slotName);
    } else {
      hasDefaultSlot = true;
    }
  }
  return { hasDefaultSlot };
}

/**
 * Walks an AST subtree collecting dispatched `CustomEvent`/`Event` names, `this.emit*()`
 * event names, and `<slot>` declarations inside `html\`...\`` templates.
 */
export function collectEventsAndSlots(
  root: ts.Node,
  events: Set<string>,
  slots: Set<string>,
): { readonly hasDefaultSlot: boolean } {
  let hasDefaultSlot = false;
  const visit = (node: ts.Node): void => {
    if (ts.isNewExpression(node)) {
      const expr = node.expression;
      const isEventCtor =
        (ts.isIdentifier(expr) && (expr.text === 'CustomEvent' || expr.text === 'Event')) ||
        (ts.isPropertyAccessExpression(expr) &&
          (expr.name.text === 'CustomEvent' || expr.name.text === 'Event'));
      if (isEventCtor && node.arguments && node.arguments.length > 0) {
        collectStringLiterals(node.arguments[0], events);
      }
    }
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.expression.kind === ts.SyntaxKind.ThisKeyword &&
      /^emit($|[A-Z])/.test(node.expression.name.text) &&
      node.arguments.length > 0
    ) {
      collectStringLiterals(node.arguments[0], events);
    }
    if (ts.isTaggedTemplateExpression(node)) {
      const isHtmlTag =
        (ts.isIdentifier(node.tag) && node.tag.text === 'html') ||
        (ts.isPropertyAccessExpression(node.tag) && node.tag.name.text === 'html');
      if (isHtmlTag) {
        const tmpl = node.template;
        if (ts.isNoSubstitutionTemplateLiteral(tmpl)) {
          if (extractSlotsFromHtmlText(tmpl.text, slots).hasDefaultSlot) hasDefaultSlot = true;
        } else if (ts.isTemplateExpression(tmpl)) {
          let combined = tmpl.head.rawText ?? tmpl.head.text;
          for (const span of tmpl.templateSpans) {
            combined += '__EXPR__' + (span.literal.rawText ?? span.literal.text);
          }
          if (extractSlotsFromHtmlText(combined, slots).hasDefaultSlot) hasDefaultSlot = true;
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(root);
  return { hasDefaultSlot };
}

/** Extracts Lit `static properties`, `@property()` decorators, and public accessors from a class. */
export function extractClassProperties(cls: ts.ClassDeclaration): CustomElementPropertySchema[] {
  const propMap = new Map<string, CustomElementPropertySchema>();
  const recordProp = (name: string, attribute: string | false) => {
    const existing = propMap.get(name);
    if (!existing || (existing.attribute === false && attribute !== false)) {
      propMap.set(name, { name, attribute });
    }
  };

  for (const member of cls.members) {
    if (
      ts.isPropertyDeclaration(member) &&
      ts.getModifiers(member)?.some((m) => m.kind === ts.SyntaxKind.StaticKeyword) &&
      ts.isIdentifier(member.name) &&
      member.name.text === 'properties' &&
      member.initializer &&
      ts.isObjectLiteralExpression(member.initializer)
    ) {
      for (const prop of member.initializer.properties) {
        if (!ts.isPropertyAssignment(prop)) continue;
        const propName = ts.isIdentifier(prop.name)
          ? prop.name.text
          : ts.isStringLiteral(prop.name)
            ? prop.name.text
            : null;
        if (!propName) continue;
        const parsed = parseAttributeOption(propName, prop.initializer);
        if (!parsed.skip) recordProp(propName, parsed.attribute);
      }
      continue;
    }

    if (
      ts.isPropertyDeclaration(member) ||
      ts.isGetAccessorDeclaration(member) ||
      ts.isSetAccessorDeclaration(member)
    ) {
      const propName = ts.isIdentifier(member.name)
        ? member.name.text
        : ts.isStringLiteral(member.name)
          ? member.name.text
          : null;
      if (!propName) continue;
      const decorators = extractDecoratorCalls(member);
      let handledByDecorator = false;
      for (const call of decorators) {
        const decName = getDecoratorName(call);
        if (decName === 'state') {
          handledByDecorator = true;
          break;
        }
        if (decName === 'property') {
          const parsed = parseAttributeOption(propName, call.arguments[0]);
          if (!parsed.skip) recordProp(propName, parsed.attribute);
          handledByDecorator = true;
          break;
        }
      }
      if (
        !handledByDecorator &&
        (ts.isSetAccessorDeclaration(member) || ts.isGetAccessorDeclaration(member)) &&
        !hasPrivateOrProtectedModifier(member) &&
        !ts.getModifiers(member)?.some((m) => m.kind === ts.SyntaxKind.StaticKeyword)
      ) {
        recordProp(propName, false);
      }
    }
  }
  return [...propMap.values()];
}

/** Returns the immediate superclass identifier from `extends SuperClass`, if present. */
export function getExtendsClassName(cls: ts.ClassDeclaration): string | undefined {
  if (!cls.heritageClauses) return undefined;
  for (const clause of cls.heritageClauses) {
    if (clause.token !== ts.SyntaxKind.ExtendsKeyword) continue;
    const typeExpr = clause.types[0]?.expression;
    if (typeExpr && ts.isIdentifier(typeExpr)) return typeExpr.text;
  }
  return undefined;
}
