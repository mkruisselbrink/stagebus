// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Lightweight Lit `html` template tag and binding scanner used by
 * `sbus/valid-custom-element-bindings`. Preserves exact quasi/offset source
 * locations and tracks the enclosing custom-element parent for `slot` checks.
 */

/** Lit binding syntax kind on an HTML opening tag. */
export type TemplateBindingKind = 'attr' | 'bool' | 'prop' | 'event';

/** Single parsed attribute, property, boolean, or event binding on an opening tag. */
export interface ParsedTemplateBinding {
  readonly kind: TemplateBindingKind;
  /** Binding name without Lit prefix (`.`, `?`, `@`). */
  readonly name: string;
  /** Static string value when bound to a literal without expressions (e.g. `slot="actions"`). */
  readonly staticValue?: string;
  /** Index into the template literal's `quasis` array where this binding starts. */
  readonly quasiIndex: number;
  /** Character offset inside `quasis[quasiIndex].value.raw` where this binding starts. */
  readonly offsetInQuasi: number;
  /** Length of the binding name token (including prefix) in the raw quasi. */
  readonly length: number;
}

/** Single parsed opening tag from a Lit `html` template. */
export interface ParsedTemplateTag {
  /** Lowercased tag name (e.g. `'sbus-status-banner'`, `'button'`). */
  readonly tagName: string;
  /** Whether `tagName` is a hyphenated custom element name. */
  readonly isCustomElement: boolean;
  /** Nearest enclosing custom element tag name in the same template, if any. */
  readonly parentCustomElement?: string;
  /** Index into `quasis` where the tag name starts. */
  readonly quasiIndex: number;
  /** Character offset inside `quasis[quasiIndex].value.raw` where the tag name starts. */
  readonly offsetInQuasi: number;
  /** All bindings found on this opening tag. */
  readonly bindings: readonly ParsedTemplateBinding[];
}

const VOID_ELEMENTS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

// Private-use Unicode sentinel representing a `${...}` expression boundary
const EXPR_SENTINEL = '\uE000';

interface FlatTemplate {
  readonly text: string;
  readonly quasiIndexAt: readonly number[];
  readonly offsetInQuasiAt: readonly number[];
}

function flattenQuasis(rawQuasis: readonly string[]): FlatTemplate {
  const parts: string[] = [];
  const quasiIndexAt: number[] = [];
  const offsetInQuasiAt: number[] = [];
  for (let q = 0; q < rawQuasis.length; q++) {
    const raw = rawQuasis[q] ?? '';
    parts.push(raw);
    for (let o = 0; o < raw.length; o++) {
      quasiIndexAt.push(q);
      offsetInQuasiAt.push(o);
    }
    if (q < rawQuasis.length - 1) {
      parts.push(EXPR_SENTINEL);
      quasiIndexAt.push(q);
      offsetInQuasiAt.push(raw.length);
    }
  }
  return { text: parts.join(''), quasiIndexAt, offsetInQuasiAt };
}

function isWhitespace(ch: string): boolean {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f';
}

function isNameChar(ch: string): boolean {
  return (
    !isWhitespace(ch) &&
    ch !== '>' &&
    ch !== '/' &&
    ch !== '=' &&
    ch !== '"' &&
    ch !== "'" &&
    ch !== EXPR_SENTINEL
  );
}

/**
 * Scans raw `quasis` of a Lit `html` tagged template literal and returns all
 * opening tags with their parsed bindings and parent custom-element context.
 */
export function parseLitHtmlTemplate(rawQuasis: readonly string[]): readonly ParsedTemplateTag[] {
  const flat = flattenQuasis(rawQuasis);
  const src = flat.text;
  const len = src.length;
  const results: ParsedTemplateTag[] = [];
  const tagStack: string[] = [];

  let i = 0;
  while (i < len) {
    if (src[i] !== '<') {
      i++;
      continue;
    }

    // HTML comment: <!-- ... -->
    if (src.startsWith('<!--', i)) {
      const end = src.indexOf('-->', i + 4);
      i = end === -1 ? len : end + 3;
      continue;
    }

    // Closing tag: </tag-name>
    if (src[i + 1] === '/') {
      const closeEnd = src.indexOf('>', i + 2);
      if (closeEnd === -1) break;
      const closeName = src
        .slice(i + 2, closeEnd)
        .trim()
        .toLowerCase();
      for (let s = tagStack.length - 1; s >= 0; s--) {
        if (tagStack[s] === closeName) {
          tagStack.length = s;
          break;
        }
      }
      i = closeEnd + 1;
      continue;
    }

    // Opening tag name must start with ASCII letter
    const nameStart = i + 1;
    if (nameStart >= len || !/[a-zA-Z]/.test(src[nameStart]!)) {
      i++;
      continue;
    }
    let nameEnd = nameStart;
    while (nameEnd < len && /[a-zA-Z0-9_-]/.test(src[nameEnd]!)) nameEnd++;
    const tagName = src.slice(nameStart, nameEnd).toLowerCase();
    const isCustomElement = tagName.includes('-');
    const directParent = tagStack[tagStack.length - 1];
    const parentCustomElement =
      directParent && directParent.includes('-') ? directParent : undefined;

    i = nameEnd;
    const bindings: ParsedTemplateBinding[] = [];
    let selfClosing = false;

    while (i < len) {
      while (i < len && isWhitespace(src[i]!)) i++;
      if (i >= len) break;

      if (src[i] === '>') {
        i++;
        break;
      }
      if (src[i] === '/' && src[i + 1] === '>') {
        selfClosing = true;
        i += 2;
        break;
      }
      // Dynamic attribute spread or standalone `${...}` inside tag header (e.g. `${ref(...)}`)
      if (src[i] === EXPR_SENTINEL) {
        i++;
        continue;
      }

      const attrStart = i;
      while (i < len && isNameChar(src[i]!)) i++;
      const rawAttr = src.slice(attrStart, i);
      if (!rawAttr) {
        i++;
        continue;
      }

      let kind: TemplateBindingKind = 'attr';
      let name = rawAttr;
      if (rawAttr.startsWith('.')) {
        kind = 'prop';
        name = rawAttr.slice(1);
      } else if (rawAttr.startsWith('?')) {
        kind = 'bool';
        name = rawAttr.slice(1);
      } else if (rawAttr.startsWith('@')) {
        kind = 'event';
        name = rawAttr.slice(1);
      }

      while (i < len && isWhitespace(src[i]!)) i++;
      let staticValue: string | undefined;
      if (src[i] === '=') {
        i++;
        while (i < len && isWhitespace(src[i]!)) i++;
        const quote = src[i];
        if (quote === '"' || quote === "'") {
          i++;
          const valStart = i;
          while (i < len && src[i] !== quote) i++;
          const valText = src.slice(valStart, i);
          if (!valText.includes(EXPR_SENTINEL)) staticValue = valText;
          if (i < len && src[i] === quote) i++;
        } else {
          const valStart = i;
          while (i < len && !isWhitespace(src[i]!) && src[i] !== '>') i++;
          const valText = src.slice(valStart, i);
          if (valText && !valText.includes(EXPR_SENTINEL)) staticValue = valText;
        }
      }

      if (name) {
        bindings.push({
          kind,
          name,
          ...(staticValue !== undefined ? { staticValue } : {}),
          quasiIndex: flat.quasiIndexAt[attrStart] ?? 0,
          offsetInQuasi: flat.offsetInQuasiAt[attrStart] ?? 0,
          length: rawAttr.length,
        });
      }
    }

    results.push({
      tagName,
      isCustomElement,
      ...(parentCustomElement ? { parentCustomElement } : {}),
      quasiIndex: flat.quasiIndexAt[nameStart] ?? 0,
      offsetInQuasi: flat.offsetInQuasiAt[nameStart] ?? 0,
      bindings,
    });

    // Skip raw text content of <style> or <script> tags
    if (!selfClosing && (tagName === 'style' || tagName === 'script')) {
      const endTag = `</${tagName}`;
      const closeIdx = src.toLowerCase().indexOf(endTag, i);
      if (closeIdx !== -1) {
        const gt = src.indexOf('>', closeIdx);
        i = gt === -1 ? len : gt + 1;
      }
      continue;
    }

    if (!selfClosing && !VOID_ELEMENTS.has(tagName)) {
      tagStack.push(tagName);
    }
  }

  return results;
}
