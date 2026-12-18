// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Schema validators and Markdown masking helpers for `<!-- screenshot ... -->` specs.
 */

import {
  MAX_SCREENSHOT_STEPS,
  type AnnotationPlacement,
  type AnnotationTone,
  type ScreenshotAnnotationSpec,
  type ScreenshotPadding,
  type ScreenshotStepSpec,
  type ScreenshotTheme,
  type ScreenshotViewportSpec,
} from './types.js';

const VALID_TONES = new Set<string>(['accent', 'ok', 'warn', 'danger']);
const VALID_PLACEMENTS = new Set<string>(['top', 'bottom', 'left', 'right']);
const VALID_THEMES = new Set<string>(['light', 'dark']);

/** Allowed top-level keys in a `<!-- screenshot ... -->` YAML mapping. */
export const ALLOWED_SPEC_KEYS: ReadonlySet<string> = new Set<string>([
  'id',
  'app',
  'scene',
  'description',
  'url',
  'theme',
  'viewport',
  'region',
  'regions',
  'padding',
  'pwaCopy',
  'setup',
  'steps',
  'annotations',
  'image',
]);

const ALLOWED_ANNOTATION_KEYS = new Set<string>([
  'badge',
  'testid',
  'target',
  'nth',
  'subbox',
  'offset',
  'label',
  'placement',
  'tone',
  'highlightPadding',
]);

/** Default desktop viewport dimensions applied when `viewport` is omitted. */
export const DEFAULT_VIEWPORT: ScreenshotViewportSpec = {
  width: 1440,
  height: 900,
  touch: false,
};

/** Replaces fenced code blocks and inline code spans with spaces while preserving line numbers. */
export function maskFencedCodeBlocks(markdown: string): string {
  const withoutFenced = markdown.replace(
    /^(?:`{3,}|~{3,})[^\n]*\n[\s\S]*?^(?:`{3,}|~{3,})\s*$/gm,
    (block) => block.replace(/[^\n]/g, ' '),
  );
  return withoutFenced.replace(/`[^`\n]+`/g, (span) => ' '.repeat(span.length));
}

/** Asserts that `obj` contains only keys present in `allowed`. */
export function assertKnownKeys(
  obj: Record<string, unknown>,
  allowed: ReadonlySet<string>,
  ctx: string,
): void {
  for (const key of Object.keys(obj)) {
    if (!allowed.has(key)) {
      throw new Error(`${ctx}: unknown key "${key}"`);
    }
  }
}

/** Validates that `val` is a non-empty string and returns its trimmed value. */
export function parseNonEmptyString(val: unknown, field: string, ctx: string): string {
  if (typeof val !== 'string' || val.trim().length === 0) {
    throw new Error(`${ctx}: "${field}" must be a non-empty string`);
  }
  return val.trim();
}

function parseOptionalNth(val: unknown, ctx: string): number | undefined {
  if (val === undefined) return undefined;
  if (typeof val !== 'number' || !Number.isInteger(val) || val < 0) {
    throw new Error(`${ctx}: "nth" must be a non-negative integer`);
  }
  return val;
}

/** Validates optional `theme` field (`'light' | 'dark'`). */
export function validateTheme(raw: unknown, ctx: string): ScreenshotTheme | undefined {
  if (raw === undefined) return undefined;
  const themeRaw = String(raw);
  if (!VALID_THEMES.has(themeRaw)) {
    throw new Error(`${ctx}: "theme" must be "light" or "dark"`);
  }
  return themeRaw as ScreenshotTheme;
}

/** Validates optional `viewport` mapping, defaulting to {@link DEFAULT_VIEWPORT}. */
export function validateViewport(raw: unknown, ctx: string): ScreenshotViewportSpec {
  if (raw === undefined) return DEFAULT_VIEWPORT;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`${ctx}: "viewport" must be { width, height, touch? }`);
  }
  const vp = raw as Record<string, unknown>;
  assertKnownKeys(vp, new Set(['width', 'height', 'touch']), `${ctx} viewport`);
  if (
    typeof vp.width !== 'number' ||
    vp.width < 240 ||
    typeof vp.height !== 'number' ||
    vp.height < 240
  ) {
    throw new Error(`${ctx}: viewport width/height must be numbers >= 240`);
  }
  return { width: vp.width, height: vp.height, touch: Boolean(vp.touch) };
}

/** Validates mutually exclusive `region` / `regions` fields. */
export function validateRegions(
  rawRegion: unknown,
  rawRegions: unknown,
  ctx: string,
): readonly string[] | undefined {
  if (rawRegion !== undefined && rawRegions !== undefined) {
    throw new Error(`${ctx}: specify either "region" or "regions", not both`);
  }
  if (rawRegion !== undefined) {
    return [parseNonEmptyString(rawRegion, 'region', ctx)];
  }
  if (rawRegions !== undefined) {
    const rawList = typeof rawRegions === 'string' ? [rawRegions] : rawRegions;
    if (
      !Array.isArray(rawList) ||
      rawList.length === 0 ||
      !rawList.every((r) => typeof r === 'string' && r.trim().length > 0)
    ) {
      throw new Error(`${ctx}: "regions" must be a non-empty string or string[]`);
    }
    return rawList.map((r) => String(r).trim());
  }
  return undefined;
}

/** Validates uniform or per-side crop `padding`. */
export function validatePadding(raw: unknown, ctx: string): ScreenshotPadding | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
    return raw;
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    assertKnownKeys(obj, new Set(['top', 'right', 'bottom', 'left']), `${ctx} padding`);
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined && (typeof v !== 'number' || !Number.isFinite(v) || v < 0)) {
        throw new Error(`${ctx}: padding.${k} must be a non-negative number`);
      }
    }
    return obj as ScreenshotPadding;
  }
  throw new Error(`${ctx}: padding must be a non-negative number or {top,right,bottom,left}`);
}

/** Validates declarative `steps` array against {@link MAX_SCREENSHOT_STEPS}. */
export function validateSteps(raw: unknown, ctx: string): readonly ScreenshotStepSpec[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    throw new Error(`${ctx}: "steps" must be an array`);
  }
  if (raw.length > MAX_SCREENSHOT_STEPS) {
    throw new Error(`${ctx}: "steps" exceeds limit of ${MAX_SCREENSHOT_STEPS} (${raw.length})`);
  }

  return raw.map((entry, idx): ScreenshotStepSpec => {
    const stepCtx = `${ctx} steps[${idx}]`;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`${stepCtx}: expected a YAML mapping`);
    }
    const obj = entry as Record<string, unknown>;

    if ('click' in obj) {
      assertKnownKeys(obj, new Set(['click', 'nth']), stepCtx);
      return {
        kind: 'click',
        testid: parseNonEmptyString(obj.click, 'click', stepCtx),
        nth: parseOptionalNth(obj.nth, stepCtx),
      };
    }
    if ('fill' in obj) {
      assertKnownKeys(obj, new Set(['fill', 'value', 'nth']), stepCtx);
      if (typeof obj.value !== 'string' && typeof obj.value !== 'number') {
        throw new Error(`${stepCtx}: "fill" requires string or number "value"`);
      }
      return {
        kind: 'fill',
        testid: parseNonEmptyString(obj.fill, 'fill', stepCtx),
        value: String(obj.value),
        nth: parseOptionalNth(obj.nth, stepCtx),
      };
    }
    if ('select' in obj) {
      assertKnownKeys(obj, new Set(['select', 'value', 'nth']), stepCtx);
      return {
        kind: 'select',
        testid: parseNonEmptyString(obj.select, 'select', stepCtx),
        value: parseNonEmptyString(String(obj.value ?? ''), 'value', stepCtx),
        nth: parseOptionalNth(obj.nth, stepCtx),
      };
    }
    if ('press' in obj) {
      assertKnownKeys(obj, new Set(['press']), stepCtx);
      return {
        kind: 'press',
        key: parseNonEmptyString(obj.press, 'press', stepCtx),
      };
    }
    if ('custom' in obj) {
      assertKnownKeys(obj, new Set(['custom', 'args']), stepCtx);
      let args: Readonly<Record<string, unknown>> | undefined;
      if (obj.args !== undefined) {
        if (!obj.args || typeof obj.args !== 'object' || Array.isArray(obj.args)) {
          throw new Error(`${stepCtx}: "args" must be a YAML mapping`);
        }
        args = obj.args as Readonly<Record<string, unknown>>;
      }
      return {
        kind: 'custom',
        name: parseNonEmptyString(obj.custom, 'custom', stepCtx),
        args,
      };
    }

    throw new Error(
      `${stepCtx}: step must specify one of "click", "fill", "select", "press", or "custom"`,
    );
  });
}

/** Validates `annotations` array entries (target/testid, badge, subbox, offset, tone, placement). */
export function validateAnnotations(
  raw: unknown,
  ctx: string,
): readonly ScreenshotAnnotationSpec[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    throw new Error(`${ctx}: "annotations" must be an array`);
  }
  return raw.map((entry, idx): ScreenshotAnnotationSpec => {
    const itemCtx = `${ctx} annotations[${idx}]`;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`${itemCtx}: expected a YAML mapping`);
    }
    const obj = entry as Record<string, unknown>;
    assertKnownKeys(obj, ALLOWED_ANNOTATION_KEYS, itemCtx);

    const hasTestid = obj.testid !== undefined;
    const hasTarget = obj.target !== undefined;
    if (hasTestid === hasTarget) {
      throw new Error(`${itemCtx}: specify exactly one of "testid" or "target"`);
    }
    const testid = hasTestid ? parseNonEmptyString(obj.testid, 'testid', itemCtx) : undefined;
    const target = hasTarget ? parseNonEmptyString(obj.target, 'target', itemCtx) : undefined;

    if (obj.badge !== undefined && typeof obj.badge !== 'number' && typeof obj.badge !== 'string') {
      throw new Error(`${itemCtx}: "badge" must be a number or string`);
    }
    let subbox: readonly [number, number, number, number] | undefined;
    if (obj.subbox !== undefined) {
      if (
        !Array.isArray(obj.subbox) ||
        obj.subbox.length !== 4 ||
        !obj.subbox.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1)
      ) {
        throw new Error(`${itemCtx}: "subbox" must be [x, y, width, height] in 0..1`);
      }
      subbox = [obj.subbox[0], obj.subbox[1], obj.subbox[2], obj.subbox[3]];
    }
    let offset: readonly [number, number] | undefined;
    if (obj.offset !== undefined) {
      if (
        !Array.isArray(obj.offset) ||
        obj.offset.length !== 2 ||
        !obj.offset.every((n) => typeof n === 'number' && Number.isFinite(n))
      ) {
        throw new Error(`${itemCtx}: "offset" must be [dx, dy] finite numbers`);
      }
      offset = [obj.offset[0], obj.offset[1]];
    }
    const label =
      obj.label !== undefined ? parseNonEmptyString(obj.label, 'label', itemCtx) : undefined;
    if (obj.placement !== undefined && !VALID_PLACEMENTS.has(String(obj.placement))) {
      throw new Error(`${itemCtx}: invalid placement "${String(obj.placement)}"`);
    }
    if (obj.tone !== undefined && !VALID_TONES.has(String(obj.tone))) {
      throw new Error(`${itemCtx}: invalid tone "${String(obj.tone)}"`);
    }
    if (
      obj.highlightPadding !== undefined &&
      (typeof obj.highlightPadding !== 'number' || !Number.isFinite(obj.highlightPadding))
    ) {
      throw new Error(`${itemCtx}: "highlightPadding" must be a finite number`);
    }

    return {
      badge: obj.badge as number | string | undefined,
      testid,
      target,
      nth: parseOptionalNth(obj.nth, itemCtx),
      subbox,
      offset,
      label,
      placement: obj.placement as AnnotationPlacement | undefined,
      tone: obj.tone as AnnotationTone | undefined,
      highlightPadding: obj.highlightPadding as number | undefined,
    };
  });
}
