// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * ESLint rule `sbus/valid-custom-element-bindings` validating Lit `html`
 * template bindings on hyphenated custom elements (`<sbus-*>`, `<sm-*>`,
 * `<wmd-*>`, `<wsm-*>`, `<wss-*>`, etc.) against extracted component schemas.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Rule } from 'eslint';
import {
  buildCustomElementsManifest,
  type CustomElementSchema,
  type CustomElementsManifest,
} from './custom-element-extractor.js';
import { parseLitHtmlTemplate } from './template-tag-parser.js';

/** Configuration options for `sbus/valid-custom-element-bindings`. */
export interface ValidCustomElementBindingsOptions {
  /** Override directories scanned for local custom element definitions (relative to `cwd`). */
  readonly sourceDirs?: readonly string[];
  /** Hyphenated custom element tag names to ignore (e.g. third-party web components). */
  readonly ignoredTags?: readonly string[];
  /** Explicit manifest override (primarily used by unit tests). */
  readonly manifest?: CustomElementsManifest;
}

const GLOBAL_HTML_ATTRIBUTES = new Set([
  'accesskey',
  'autocapitalize',
  'autocorrect',
  'autofocus',
  'class',
  'contenteditable',
  'dir',
  'draggable',
  'enterkeyhint',
  'exportparts',
  'focusgroup',
  'focusgroupstart',
  'hidden',
  'id',
  'inert',
  'inputmode',
  'is',
  'lang',
  'nonce',
  'part',
  'popover',
  'popovertarget',
  'popovertargetaction',
  'role',
  'slot',
  'spellcheck',
  'style',
  'tabindex',
  'title',
  'translate',
]);

const STANDARD_ELEMENT_PROPERTIES = new Set([
  'className',
  'hidden',
  'id',
  'inert',
  'innerHTML',
  'innerText',
  'slot',
  'style',
  'tabIndex',
  'textContent',
  'title',
  'value',
]);

const STANDARD_DOM_EVENTS = new Set([
  'animationcancel',
  'animationend',
  'animationiteration',
  'animationstart',
  'auxclick',
  'beforeinput',
  'beforetoggle',
  'blur',
  'cancel',
  'change',
  'click',
  'close',
  'compositionend',
  'compositionstart',
  'compositionupdate',
  'contextmenu',
  'copy',
  'cut',
  'dblclick',
  'drag',
  'dragend',
  'dragenter',
  'dragleave',
  'dragover',
  'dragstart',
  'drop',
  'error',
  'focus',
  'focusin',
  'focusout',
  'formdata',
  'gotpointercapture',
  'input',
  'invalid',
  'keydown',
  'keypress',
  'keyup',
  'load',
  'lostpointercapture',
  'mousedown',
  'mouseenter',
  'mouseleave',
  'mousemove',
  'mouseout',
  'mouseover',
  'mouseup',
  'paste',
  'pointercancel',
  'pointerdown',
  'pointerenter',
  'pointerleave',
  'pointermove',
  'pointerout',
  'pointerover',
  'pointerup',
  'reset',
  'resize',
  'scroll',
  'scrollend',
  'select',
  'selectionchange',
  'slotchange',
  'submit',
  'toggle',
  'touchcancel',
  'touchend',
  'touchmove',
  'touchstart',
  'transitioncancel',
  'transitionend',
  'transitionrun',
  'transitionstart',
  'wheel',
]);

let cachedSeedManifest: CustomElementsManifest | null | undefined;
const manifestCache = new Map<string, CustomElementsManifest>();

/** Clears the in-memory custom element manifest cache (used by tests). */
export function clearCustomElementManifestCache(): void {
  manifestCache.clear();
  cachedSeedManifest = undefined;
}

function loadBundledStagebusManifest(): CustomElementsManifest | undefined {
  if (cachedSeedManifest !== undefined) return cachedSeedManifest ?? undefined;
  try {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const manifestPath = path.join(here, 'sbus-elements.json');
    if (fs.existsSync(manifestPath)) {
      cachedSeedManifest = JSON.parse(
        fs.readFileSync(manifestPath, 'utf8'),
      ) as CustomElementsManifest;
      return cachedSeedManifest;
    }
  } catch {
    // Fall back to scanning local sources when running directly from unbuilt src/
  }
  cachedSeedManifest = null;
  return undefined;
}

function discoverDefaultSourceDirs(cwd: string): string[] {
  const dirs: string[] = [];
  const pushIfExists = (rel: string) => {
    const abs = path.join(cwd, rel);
    if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) dirs.push(abs);
  };
  pushIfExists('src');
  pushIfExists('app/src');
  for (const parent of ['packages', 'apps']) {
    const parentAbs = path.join(cwd, parent);
    if (!fs.existsSync(parentAbs) || !fs.statSync(parentAbs).isDirectory()) continue;
    for (const entry of fs.readdirSync(parentAbs, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const srcAbs = path.join(parentAbs, entry.name, 'src');
      if (fs.existsSync(srcAbs) && fs.statSync(srcAbs).isDirectory()) {
        dirs.push(srcAbs);
      }
    }
  }
  return dirs;
}

function getManifestForContext(
  cwd: string,
  opts: ValidCustomElementBindingsOptions,
): CustomElementsManifest {
  if (opts.manifest) return opts.manifest;
  const dirs = opts.sourceDirs
    ? opts.sourceDirs.map((d) => path.resolve(cwd, d))
    : discoverDefaultSourceDirs(cwd);
  const key = `${cwd}::${dirs.join('|')}`;
  const existing = manifestCache.get(key);
  if (existing) return existing;
  const built = buildCustomElementsManifest(dirs, loadBundledStagebusManifest());
  manifestCache.set(key, built);
  return built;
}

function isGlobalHtmlAttribute(lowerName: string): boolean {
  return (
    GLOBAL_HTML_ATTRIBUTES.has(lowerName) ||
    lowerName.startsWith('aria-') ||
    lowerName.startsWith('data-')
  );
}

interface TemplateQuasiNode {
  readonly value: { readonly raw: string };
  readonly range?: readonly [number, number];
}

interface TaggedTemplateNode {
  readonly tag: {
    readonly type: string;
    readonly name?: string;
    readonly property?: { readonly type: string; readonly name?: string };
  };
  readonly quasi: {
    readonly quasis: readonly TemplateQuasiNode[];
  };
}

function isHtmlTaggedTemplate(node: TaggedTemplateNode): boolean {
  if (node.tag.type === 'Identifier' && node.tag.name === 'html') return true;
  if (
    node.tag.type === 'MemberExpression' &&
    node.tag.property?.type === 'Identifier' &&
    node.tag.property.name === 'html'
  ) {
    return true;
  }
  return false;
}

function resolveQuasiLoc(
  context: Rule.RuleContext,
  quasi: TemplateQuasiNode | undefined,
  offsetInQuasi: number,
  length: number,
) {
  if (!quasi?.range) return undefined;
  // Opening quote (` or }) is 1 character before quasi content starts
  const startIdx = quasi.range[0] + 1 + offsetInQuasi;
  const endIdx = Math.min(quasi.range[1], startIdx + Math.max(1, length));
  return {
    start: context.sourceCode.getLocFromIndex(startIdx),
    end: context.sourceCode.getLocFromIndex(endIdx),
  };
}

function buildElementLookup(schema: CustomElementSchema) {
  const validAttrs = new Set<string>();
  const validProps = new Set<string>();
  const propOnlyByLower = new Map<string, string>();
  for (const prop of schema.properties) {
    validProps.add(prop.name);
    if (prop.attribute === false) {
      propOnlyByLower.set(prop.name.toLowerCase(), prop.name);
    } else {
      validAttrs.add(prop.attribute);
    }
  }
  return {
    validAttrs,
    validProps,
    propOnlyByLower,
    validEvents: new Set(schema.events),
    validSlots: new Set(schema.slots),
  };
}

/** ESLint rule validating Lit custom element tags, attributes, `.prop`s, `@event`s, and `slot`s. */
export const validCustomElementBindingsRule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Validate Lit html`` template bindings against declared custom element properties, attributes, events, and slots.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          sourceDirs: { type: 'array', items: { type: 'string' } },
          ignoredTags: { type: 'array', items: { type: 'string' } },
          manifest: { type: 'object' },
        },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const opts = (context.options[0] ?? {}) as ValidCustomElementBindingsOptions;
    const ignoredTags = new Set((opts.ignoredTags ?? []).map((t) => t.toLowerCase()));
    const manifest = getManifestForContext(context.cwd, opts);
    const lookupCache = new Map<string, ReturnType<typeof buildElementLookup>>();

    const getLookup = (tagName: string) => {
      const cached = lookupCache.get(tagName);
      if (cached) return cached;
      const schema = manifest.elements[tagName];
      if (!schema) return null;
      const built = buildElementLookup(schema);
      lookupCache.set(tagName, built);
      return built;
    };

    return {
      TaggedTemplateExpression(rawNode: Rule.Node) {
        const node = rawNode as unknown as TaggedTemplateNode;
        if (!isHtmlTaggedTemplate(node)) return;

        const quasis = node.quasi.quasis;
        const parsedTags = parseLitHtmlTemplate(quasis.map((q) => q.value.raw));

        for (const tag of parsedTags) {
          // 1. Validate slot="name" on direct children of a known custom element
          if (tag.parentCustomElement && !ignoredTags.has(tag.parentCustomElement)) {
            const parentLookup = getLookup(tag.parentCustomElement);
            if (parentLookup) {
              for (const b of tag.bindings) {
                if (
                  b.kind === 'attr' &&
                  b.name.toLowerCase() === 'slot' &&
                  b.staticValue &&
                  !parentLookup.validSlots.has(b.staticValue)
                ) {
                  const validList = [...parentLookup.validSlots].join(', ') || 'none';
                  context.report({
                    node: rawNode,
                    loc: resolveQuasiLoc(context, quasis[b.quasiIndex], b.offsetInQuasi, b.length),
                    message: `Unknown slot '${b.staticValue}' on <${tag.parentCustomElement}> (valid named slots: ${validList}).`,
                  });
                }
              }
            }
          }

          if (!tag.isCustomElement || ignoredTags.has(tag.tagName)) continue;

          // 2. Validate custom element tag name
          const lookup = getLookup(tag.tagName);
          if (!lookup) {
            context.report({
              node: rawNode,
              loc: resolveQuasiLoc(
                context,
                quasis[tag.quasiIndex],
                tag.offsetInQuasi,
                tag.tagName.length,
              ),
              message: `Unknown custom element <${tag.tagName}>.`,
            });
            continue;
          }

          // 3. Validate bindings on known custom element
          for (const b of tag.bindings) {
            const loc = resolveQuasiLoc(context, quasis[b.quasiIndex], b.offsetInQuasi, b.length);
            if (b.kind === 'attr' || b.kind === 'bool') {
              const lower = b.name.toLowerCase();
              if (isGlobalHtmlAttribute(lower) || lookup.validAttrs.has(lower)) continue;
              const jsOnlyProp = lookup.propOnlyByLower.get(lower);
              if (jsOnlyProp) {
                context.report({
                  node: rawNode,
                  loc,
                  message: `Property '${jsOnlyProp}' on <${tag.tagName}> has attribute: false; bind it with '.${jsOnlyProp}=\${...}' instead.`,
                });
              } else {
                context.report({
                  node: rawNode,
                  loc,
                  message: `Unknown attribute '${b.name}' on <${tag.tagName}>.`,
                });
              }
            } else if (b.kind === 'prop') {
              if (STANDARD_ELEMENT_PROPERTIES.has(b.name) || lookup.validProps.has(b.name)) {
                continue;
              }
              context.report({
                node: rawNode,
                loc,
                message: `Unknown property '.${b.name}' on <${tag.tagName}>.`,
              });
            } else if (b.kind === 'event') {
              if (STANDARD_DOM_EVENTS.has(b.name) || lookup.validEvents.has(b.name)) continue;
              context.report({
                node: rawNode,
                loc,
                message: `Unknown event '@${b.name}' on <${tag.tagName}> (not dispatched by this element or declared with @fires).`,
              });
            }
          }
        }
      },
    };
  },
};
