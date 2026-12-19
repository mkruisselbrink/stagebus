// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Syntax-only TypeScript AST extractor for Lit custom element definitions.
 * Collects tag names (both `@customElement(...)` decorators and same-file or
 * cross-file guarded `customElements.define(...)` calls), declared
 * attributes/properties, dispatched `CustomEvent` names, JSDoc `@fires`
 * annotations, named `<slot>` declarations, and class inheritance chains
 * without invoking the full TypeScript type checker.
 */

import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import {
  collectEventsAndSlots,
  extractClassProperties,
  extractFiresFromJsDoc,
  getExtendsClassName,
} from './lit-element-ast.js';
import {
  collectNamedImportAliases,
  extractDecoratorCalls,
  getDecoratorName,
  getStringLiteralValue,
  unwrapTypeWrapper,
} from './ts-ast-literals.js';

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

function isCustomElementsReceiver(expr: ts.Expression): boolean {
  if (ts.isIdentifier(expr) && expr.text === 'customElements') return true;
  if (ts.isPropertyAccessExpression(expr) && expr.name.text === 'customElements') return true;
  return false;
}

function collectDefinedTagsFromSourceFile(sf: ts.SourceFile): Map<string, string> {
  const aliases = collectNamedImportAliases(sf);
  const definedTagsByClass = new Map<string, string>();

  const scan = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === 'define' &&
      isCustomElementsReceiver(node.expression.expression) &&
      node.arguments.length >= 2
    ) {
      const tag = getStringLiteralValue(node.arguments[0]);
      const clsArg = node.arguments[1] ? unwrapTypeWrapper(node.arguments[1]) : undefined;
      if (tag && clsArg && ts.isIdentifier(clsArg)) {
        const resolvedClassName = aliases.get(clsArg.text) ?? clsArg.text;
        definedTagsByClass.set(resolvedClassName, tag.toLowerCase());
      }
    }
    ts.forEachChild(node, scan);
  };

  scan(sf);
  return definedTagsByClass;
}

/**
 * Extracts `className -> tagName` (lowercased) mappings from all
 * `customElements.define('tag', ClassIdent)` calls anywhere in a TypeScript
 * source file (top-level, guarded `if (!customElements.get(...))`, or
 * `define*()` wrappers), resolving single-hop named import aliases.
 */
export function collectDefinedTagsFromSource(
  sourceText: string,
  fileName: string,
): ReadonlyMap<string, string> {
  const sf = ts.createSourceFile(fileName, sourceText, ts.ScriptTarget.Latest, true);
  return collectDefinedTagsFromSourceFile(sf);
}

interface FileExtractionResult {
  readonly elements: readonly CustomElementSchema[];
  readonly baseClasses: readonly CustomElementSchema[];
  readonly candidates: readonly CustomElementSchema[];
}

function extractFileSchemas(sourceText: string, fileName: string): FileExtractionResult {
  const sf = ts.createSourceFile(fileName, sourceText, ts.ScriptTarget.Latest, true);
  const definedTagsByClass = collectDefinedTagsFromSourceFile(sf);
  const fileLevelEvents = new Set<string>();
  const fileLevelSlots = new Set<string>();
  let fileHasDefaultSlot = false;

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
  const candidates: CustomElementSchema[] = [];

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
    } else {
      candidates.push(schema);
      if (extendsClass || properties.length > 0 || events.size > 0) {
        baseClasses.push(schema);
      }
    }
  }

  return { elements, baseClasses, candidates };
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
  const { elements, baseClasses } = extractFileSchemas(sourceText, fileName);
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
 * promotes cross-file `customElements.define(...)` registrations, merges with an
 * optional `seedManifest` (such as `sbus-elements.json`), and flattens `extends`
 * inheritance chains.
 */
export function buildCustomElementsManifest(
  dirs: readonly string[],
  seedManifest?: CustomElementsManifest,
): CustomElementsManifest {
  const byClassName = new Map<string, CustomElementSchema>();
  const allCandidatesByClass = new Map<string, CustomElementSchema>();
  const crossFileTagsByClass = new Map<string, string>();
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
    const hasClass = text.includes('class ');
    const hasCustomElements = text.includes('customElements');
    if (!hasClass && !hasCustomElements) continue;

    if (hasCustomElements) {
      for (const [className, tagName] of collectDefinedTagsFromSource(text, file)) {
        crossFileTagsByClass.set(className, tagName);
      }
    }

    if (hasClass) {
      const { elements, baseClasses, candidates } = extractFileSchemas(text, file);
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
      for (const candidate of candidates) {
        if (!allCandidatesByClass.has(candidate.className)) {
          allCandidatesByClass.set(candidate.className, candidate);
        }
      }
    }
  }

  for (const [className, tagName] of crossFileTagsByClass) {
    const existing = byClassName.get(className) ?? allCandidatesByClass.get(className);
    if (!existing) continue;
    const promoted: CustomElementSchema = { ...existing, tagName };
    rawElements.set(tagName, promoted);
    byClassName.set(className, promoted);
    rawBaseClasses.delete(className);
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
