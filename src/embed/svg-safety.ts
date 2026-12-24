// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-DOM SVG snapshot safety validator blocking XSS vectors, obfuscated entity/CSS
 * script URIs, dangerous embedded elements, inline event handlers, and external fetches.
 */

import { isNonEmptyString, type ValidationIssue } from '../contracts/validation-types.js';

/** Maximum UTF-8 byte size allowed for a single exported SVG snapshot (2 MiB). */
export const MAX_PLOT_SVG_BYTES = 2 * 1024 * 1024;

const textEncoder = new TextEncoder();

const NAMED_HTML_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  apos: "'",
  colon: ':',
  gt: '>',
  lpar: '(',
  lt: '<',
  nbsp: ' ',
  newline: '\n',
  quot: '"',
  rpar: ')',
  sol: '/',
  tab: '\t',
};

const FORBIDDEN_TAG_RE = /<(?:script|foreignobject|iframe|embed|object)(?=[\s/>])/i;
const INLINE_HANDLER_IN_TAG_RE = /<[^>]*(?:[\s"'/])on[a-z]+\s*=/i;
const ANIM_TAG_ATTR_NAME_RE =
  /<(?:animate|animatemotion|animatetransform|set)\b[^>]*\battributename\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi;
const URI_ATTR_RE = /\b(?:xlink:)?(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi;
const STYLE_TAG_RE = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
const INLINE_STYLE_ATTR_RE = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
const TAG_RE = /<[^>]+>/g;
const CSS_URL_RE = /url\s*\(\s*([^)]*)\)/gi;
const SAFE_RASTER_DATA_URI_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i;

/** Computes the UTF-8 byte length of a string without Node or DOM dependencies. */
export function utf8ByteLength(value: string): number {
  return textEncoder.encode(value).byteLength;
}

function decodeHtmlEntitiesOnce(raw: string): string {
  return raw
    .replace(/&#x([0-9a-f]+);?/gi, (_m, hex: string) => {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#([0-9]+);?/g, (_m, dec: string) => {
      const cp = Number.parseInt(dec, 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&([a-z]+);/gi, (match, name: string) => {
      const replacement = NAMED_HTML_ENTITIES[name.toLowerCase()];
      return replacement ?? match;
    });
}

function decodeHtmlEntities(raw: string): string {
  const first = decodeHtmlEntitiesOnce(raw);
  return first === raw ? first : decodeHtmlEntitiesOnce(first);
}

function decodeCssEscapes(raw: string): string {
  return raw
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\\([0-9a-fA-F]{1,6})\s?/g, (_m, hex: string) => {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/\\([^\r\n\f0-9a-fA-F])/g, '$1');
}

function isSafeSvgResourceUri(rawUri: string): boolean {
  const decoded = decodeHtmlEntities(rawUri);
  // eslint-disable-next-line no-control-regex
  const compact = decoded.replace(/[\u0000-\u0020\u007f]+/g, '');
  if (compact === '' || compact.startsWith('#')) {
    return true;
  }
  return SAFE_RASTER_DATA_URI_RE.test(compact);
}

function checkCssFragmentSafety(rawCss: string, path: string, issues: ValidationIssue[]): void {
  const normalized = decodeCssEscapes(decodeHtmlEntities(rawCss));
  if (/@import\b/i.test(normalized) || /expression\s*\(|-moz-binding\s*:/i.test(normalized)) {
    issues.push({
      path,
      message: 'SVG CSS must not contain @import, expression(), or -moz-binding.',
    });
    return;
  }
  CSS_URL_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = CSS_URL_RE.exec(normalized)) !== null) {
    const inner = match[1].trim().replace(/^['"]|['"]$/g, '');
    if (!isSafeSvgResourceUri(inner)) {
      issues.push({
        path,
        message:
          'SVG CSS url(...) may only reference internal #fragments or safe raster data URIs.',
      });
      return;
    }
  }
}

function checkTagAttributesSafety(trimmed: string, path: string, issues: ValidationIssue[]): void {
  if (INLINE_HANDLER_IN_TAG_RE.test(trimmed)) {
    issues.push({ path, message: 'SVG must not contain inline event handler attributes.' });
  }

  ANIM_TAG_ATTR_NAME_RE.lastIndex = 0;
  let animMatch: RegExpExecArray | null;
  while ((animMatch = ANIM_TAG_ATTR_NAME_RE.exec(trimmed)) !== null) {
    const attrName = decodeHtmlEntities(animMatch[1] ?? animMatch[2] ?? animMatch[3] ?? '').trim();
    if (/^(?:(?:xlink:)?href|on[a-z]+)$/i.test(attrName)) {
      issues.push({
        path,
        message: 'SVG animation elements must not target href or event handler attributes.',
      });
      break;
    }
  }

  TAG_RE.lastIndex = 0;
  let tagMatch: RegExpExecArray | null;
  while ((tagMatch = TAG_RE.exec(trimmed)) !== null) {
    const tag = tagMatch[0];
    URI_ATTR_RE.lastIndex = 0;
    let uriMatch: RegExpExecArray | null;
    while ((uriMatch = URI_ATTR_RE.exec(tag)) !== null) {
      const rawVal = uriMatch[1] ?? uriMatch[2] ?? uriMatch[3] ?? '';
      if (!isSafeSvgResourceUri(rawVal)) {
        issues.push({
          path,
          message:
            'SVG href/src attributes may only reference internal #fragments or safe raster data URIs.',
        });
        return;
      }
    }

    INLINE_STYLE_ATTR_RE.lastIndex = 0;
    let styleMatch: RegExpExecArray | null;
    while ((styleMatch = INLINE_STYLE_ATTR_RE.exec(tag)) !== null) {
      checkCssFragmentSafety(styleMatch[1] ?? styleMatch[2] ?? '', path, issues);
    }

    CSS_URL_RE.lastIndex = 0;
    let urlMatch: RegExpExecArray | null;
    while ((urlMatch = CSS_URL_RE.exec(tag)) !== null) {
      const inner = decodeHtmlEntities(urlMatch[1])
        .trim()
        .replace(/^['"]|['"]$/g, '');
      if (!isSafeSvgResourceUri(inner)) {
        issues.push({
          path,
          message:
            'SVG attribute url(...) may only reference internal #fragments or safe raster data URIs.',
        });
        return;
      }
    }
  }
}

/** Validates an exported SVG string for size bounds, XML root, and XSS / external-fetch safety. */
export function checkPlotSvgSafety(svg: unknown, path: string, issues: ValidationIssue[]): void {
  if (!isNonEmptyString(svg)) {
    issues.push({ path, message: 'Expected non-empty SVG string.' });
    return;
  }
  if (utf8ByteLength(svg) > MAX_PLOT_SVG_BYTES) {
    issues.push({ path, message: `SVG exceeds maximum size of ${MAX_PLOT_SVG_BYTES} bytes.` });
    return;
  }
  const trimmed = svg.trimStart();
  const rootMatch = /^<svg(?:\s[^>]*)?>/i.exec(trimmed);
  if (!rootMatch) {
    issues.push({ path, message: 'SVG must start with <svg>.' });
  } else if (!/\bxmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/i.test(rootMatch[0])) {
    issues.push({ path, message: 'SVG must declare xmlns="http://www.w3.org/2000/svg".' });
  }
  if (FORBIDDEN_TAG_RE.test(trimmed)) {
    issues.push({
      path,
      message: 'SVG must not contain <script>, <foreignObject>, <iframe>, <embed>, or <object>.',
    });
  }

  checkTagAttributesSafety(trimmed, path, issues);

  STYLE_TAG_RE.lastIndex = 0;
  let styleBlock: RegExpExecArray | null;
  while ((styleBlock = STYLE_TAG_RE.exec(trimmed)) !== null) {
    checkCssFragmentSafety(styleBlock[1] ?? '', path, issues);
  }
}
