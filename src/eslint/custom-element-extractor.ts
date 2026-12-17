// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Syntax-only TypeScript AST extractor for Lit custom element definitions.
 * Collects tag names, declared attributes/properties, dispatched `CustomEvent`
 * names, JSDoc `@fires` annotations, named `<slot>` declarations, and class
 * inheritance chains without invoking the full TypeScript type checker.
 */

import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

/** Declared reactive property or setter on a custom element class. */
export interface CustomElementPropertySchema {
  /** JavaScript property name (valid target for `.prop=${...}`). */
  readonly name: string;
  /**
   * Lowercased HTML attribute name (valid target for `attr="..."` / `?attr=${...}`),
   * or `false` when the property is JS-only (`attribute: false` or a plain setter).
   */
  readonly attribute: string | false;
}

/** Extracted schema for a single custom element or Lit base class. */
export interface CustomElementSchema {
  /** Registered custom element tag name (e.g. `'sbus-status-banner'`), if defined. */
  readonly tagName?: string;
  /** TypeScript class identifier. */
  readonly className: string;
  /** Immediate superclass identifier from `extends SuperClass`, if any. */
  readonly extendsClass?: string;
  /** Declared reactive properties and public setters. */
  readonly properties: readonly CustomElementPropertySchema[];
  /** Custom event names dispatched via `new CustomEvent(...)` or declared via `@fires`. */
  readonly events: readonly string[];
  /** Named `<slot name="...">` targets rendered by the element. */
  readonly slots: readonly string[];
  /** Whether the element renders an unnamed default `<slot>`. */
  readonly hasDefaultSlot: boolean;
}

/** Flattened manifest of custom elements and reusable base classes. */
export interface CustomElementsManifest {
  /** Custom elements keyed by lowercase tag name. */
  readonly elements: Readonly<Record<string, CustomElementSchema>>;
  /** Reusable Lit base classes keyed by class name (for cross-package inheritance). */
  readonly baseClasses: Readonly<Record<string, CustomElementSchema>>;
}

function collectStringLiterals(node: ts.Expression | undefined, out: Set<string>): void {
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

function getStringLiteralValue(node: ts.Expression | undefined): string | null {
  if (!node) return null;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text;
  }
  return null;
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

function extractDecoratorCalls(node: ts.HasDecorators): readonly ts.CallExpression[] {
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

function getDecoratorName(call: ts.CallExpression): string | null {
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

function extractFiresFromJsDoc(node: ts.ClassDeclaration, sourceText: string): string[] {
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

function collectEventsAndSlots(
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

function extractClassProperties(cls: ts.ClassDeclaration): CustomElementPropertySchema[] {
  const propMap = new Map<string, CustomElementPropertySchema>();
  const recordProp = (name: string, attribute: string | false) => {
    const existing = propMap.get(name);
    if (!existing || (existing.attribute === false && attribute !== false)) {
      propMap.set(name, { name, attribute });
    }
  };

  for (const member of cls.members) {
    // 1. static [override] properties = { ... }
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

    // 2. @property(...) decorator on property or accessor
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

function getExtendsClassName(cls: ts.ClassDeclaration): string | undefined {
  if (!cls.heritageClauses) return undefined;
  for (const clause of cls.heritageClauses) {
    if (clause.token !== ts.SyntaxKind.ExtendsKeyword) continue;
    const typeExpr = clause.types[0]?.expression;
    if (typeExpr && ts.isIdentifier(typeExpr)) return typeExpr.text;
  }
  return undefined;
}

/**
 * Extracts raw custom element and reusable Lit base-class schemas from a single
 * TypeScript source file.
 */
export function extractElementsFromSource(
  sourceText: string,
  fileName: string,
): {
  readonly elements: readonly CustomElementSchema[];
  readonly baseClasses: readonly CustomElementSchema[];
} {
  const sf = ts.createSourceFile(fileName, sourceText, ts.ScriptTarget.Latest, true);
  const definedTagsByClass = new Map<string, string>();
  const fileLevelEvents = new Set<string>();
  const fileLevelSlots = new Set<string>();
  let fileHasDefaultSlot = false;

  // First pass: find customElements.define('tag', ClassName) and file-level helper events/slots
  const scanTop = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === 'define' &&
      ts.isIdentifier(node.expression.expression) &&
      node.expression.expression.text === 'customElements' &&
      node.arguments.length >= 2
    ) {
      const tag = getStringLiteralValue(node.arguments[0]);
      const clsArg = node.arguments[1];
      if (tag && clsArg && ts.isIdentifier(clsArg)) {
        definedTagsByClass.set(clsArg.text, tag.toLowerCase());
      }
    }
    ts.forEachChild(node, scanTop);
  };
  scanTop(sf);

  // Collect events/slots from non-class helper functions in the same file
  const classCount = sf.statements.filter((s) => ts.isClassDeclaration(s)).length;
  if (classCount === 1) {
    for (const stmt of sf.statements) {
      if (ts.isClassDeclaration(stmt)) continue;
      if (collectEventsAndSlots(stmt, fileLevelEvents, fileLevelSlots).hasDefaultSlot) {
        fileHasDefaultSlot = true;
      }
    }
  }

  const elements: CustomElementSchema[] = [];
  const baseClasses: CustomElementSchema[] = [];

  for (const stmt of sf.statements) {
    if (!ts.isClassDeclaration(stmt) || !stmt.name) continue;
    const className = stmt.name.text;
    const extendsClass = getExtendsClassName(stmt);

    let tagName = definedTagsByClass.get(className);
    for (const call of extractDecoratorCalls(stmt)) {
      if (getDecoratorName(call) === 'customElement') {
        const argTag = getStringLiteralValue(call.arguments[0]);
        if (argTag) tagName = argTag.toLowerCase();
      }
    }

    const properties = extractClassProperties(stmt);
    const events = new Set<string>([
      ...extractFiresFromJsDoc(stmt, sourceText),
      ...(classCount === 1 ? fileLevelEvents : []),
    ]);
    const slots = new Set<string>(classCount === 1 ? fileLevelSlots : []);
    const classScan = collectEventsAndSlots(stmt, events, slots);
    const hasDefaultSlot = classScan.hasDefaultSlot || (classCount === 1 && fileHasDefaultSlot);

    const schema: CustomElementSchema = {
      ...(tagName ? { tagName } : {}),
      className,
      ...(extendsClass ? { extendsClass } : {}),
      properties,
      events: [...events].sort(),
      slots: [...slots].sort(),
      hasDefaultSlot,
    };

    if (tagName) {
      elements.push(schema);
    } else if (extendsClass || properties.length > 0 || events.size > 0) {
      baseClasses.push(schema);
    }
  }

  return { elements, baseClasses };
}

const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  'coverage',
  '.git',
  'playwright-report',
  'test-results',
]);

function walkTsFiles(dir: string, out: string[]): void {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) {
        walkTsFiles(path.join(dir, entry.name), out);
      }
    } else if (
      entry.isFile() &&
      entry.name.endsWith('.ts') &&
      !entry.name.endsWith('.d.ts') &&
      !entry.name.endsWith('.test.ts') &&
      !entry.name.endsWith('.spec.ts')
    ) {
      out.push(path.join(dir, entry.name));
    }
  }
}

function resolveSchemaInheritance(
  schema: CustomElementSchema,
  byClassName: ReadonlyMap<string, CustomElementSchema>,
  visited = new Set<string>(),
): CustomElementSchema {
  if (!schema.extendsClass || visited.has(schema.className)) return schema;
  const parent = byClassName.get(schema.extendsClass);
  if (!parent) return schema;
  visited.add(schema.className);
  const resolvedParent = resolveSchemaInheritance(parent, byClassName, visited);

  const propMap = new Map<string, CustomElementPropertySchema>();
  for (const p of resolvedParent.properties) propMap.set(p.name, p);
  for (const p of schema.properties) propMap.set(p.name, p);

  return {
    ...schema,
    properties: [...propMap.values()],
    events: [...new Set([...resolvedParent.events, ...schema.events])].sort(),
    slots: [...new Set([...resolvedParent.slots, ...schema.slots])].sort(),
    hasDefaultSlot: schema.hasDefaultSlot || resolvedParent.hasDefaultSlot,
  };
}

/**
 * Recursively extracts all custom elements and Lit base classes from `dirs`,
 * merges with an optional `seedManifest` (such as `sbus-elements.json`), and
 * flattens `extends` inheritance chains.
 */
export function buildCustomElementsManifest(
  dirs: readonly string[],
  seedManifest?: CustomElementsManifest,
): CustomElementsManifest {
  const byClassName = new Map<string, CustomElementSchema>();
  const rawElements = new Map<string, CustomElementSchema>();
  const rawBaseClasses = new Map<string, CustomElementSchema>();

  if (seedManifest) {
    for (const el of Object.values(seedManifest.elements)) {
      if (el.tagName) rawElements.set(el.tagName, el);
      byClassName.set(el.className, el);
    }
    for (const base of Object.values(seedManifest.baseClasses)) {
      rawBaseClasses.set(base.className, base);
      byClassName.set(base.className, base);
    }
  }

  const files: string[] = [];
  for (const dir of dirs) walkTsFiles(dir, files);

  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    // Fast pre-filter: skip files that declare no classes at all
    if (!text.includes('class ')) continue;
    const { elements, baseClasses } = extractElementsFromSource(text, file);
    for (const el of elements) {
      if (el.tagName) rawElements.set(el.tagName, el);
      byClassName.set(el.className, el);
    }
    for (const base of baseClasses) {
      rawBaseClasses.set(base.className, base);
      if (!byClassName.has(base.className)) {
        byClassName.set(base.className, base);
      }
    }
  }

  const resolvedElements: Record<string, CustomElementSchema> = {};
  for (const [tag, el] of [...rawElements.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    resolvedElements[tag] = resolveSchemaInheritance(el, byClassName);
  }

  const resolvedBases: Record<string, CustomElementSchema> = {};
  for (const [name, base] of [...rawBaseClasses.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    resolvedBases[name] = resolveSchemaInheritance(base, byClassName);
  }

  return { elements: resolvedElements, baseClasses: resolvedBases };
}
