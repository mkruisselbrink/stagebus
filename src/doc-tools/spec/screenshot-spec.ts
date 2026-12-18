// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Parses and validates hybrid `<!-- screenshot ... -->` YAML metadata blocks
 * embedded above `![alt](relPath)` images in documentation Markdown files.
 *
 * Loads the optional `yaml` peer dependency lazily via `createRequire` only when
 * parsing a `<!-- screenshot ... -->` block so non-YAML `stagebus/doc-tools` imports
 * work without `yaml` installed.
 */

import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type {
  MarkdownScreenshotSpec,
  ParseAllScreenshotSpecsOptions,
  ParseScreenshotSpecOptions,
} from './types.js';
import {
  ALLOWED_SPEC_KEYS,
  assertKnownKeys,
  maskFencedCodeBlocks,
  parseNonEmptyString,
  validateAnnotations,
  validatePadding,
  validateRegions,
  validateSteps,
  validateTheme,
  validateViewport,
} from './validators.js';

const DEFAULT_IGNORE_DIRS = new Set<string>([
  'node_modules',
  'dist',
  '.git',
  'test-results',
  'playwright-report',
  '.vite',
  'coverage',
]);

interface YamlModule {
  readonly parse?: (source: string) => unknown;
}

function loadYamlParse(): (source: string) => unknown {
  let mod: YamlModule;
  try {
    const require = createRequire(import.meta.url);
    mod = require('yaml') as YamlModule;
  } catch (err) {
    throw new Error(
      'Optional peer dependency "yaml" is required to parse <!-- screenshot --> blocks. Install it with: npm install -D yaml',
      { cause: err },
    );
  }
  if (typeof mod?.parse !== 'function') {
    throw new Error(
      'Loaded "yaml" package does not export parse(). Install a compatible version with: npm install -D yaml',
    );
  }
  return mod.parse;
}

/**
 * Parses all `<!-- screenshot ... -->` YAML blocks from a raw Markdown string
 * and resolves their paired image paths relative to `mdPath`.
 */
export function parseMarkdownScreenshotSpecsFromString(
  rawMarkdown: string,
  mdPath: string,
  repoRoot?: string,
  options?: ParseScreenshotSpecOptions,
): MarkdownScreenshotSpec[] {
  const absMdPath = path.resolve(mdPath);
  const displayMd = repoRoot ? path.relative(repoRoot, absMdPath) : absMdPath;
  const masked = maskFencedCodeBlocks(rawMarkdown);

  const commentRe = /(<!--\s*screenshot\b)([\s\S]*?)-->/g;
  const matches: { readonly body: string; readonly start: number; readonly end: number }[] = [];
  let cm: RegExpExecArray | null;
  while ((cm = commentRe.exec(masked)) !== null) {
    matches.push({
      body: rawMarkdown.slice(cm.index + cm[1].length, cm.index + cm[0].length - 3),
      start: cm.index,
      end: cm.index + cm[0].length,
    });
  }

  if (matches.length === 0) {
    return [];
  }

  const parseYaml = loadYamlParse();
  const specs: MarkdownScreenshotSpec[] = [];
  const imageRe = /!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

  for (let i = 0; i < matches.length; i++) {
    const current = matches[i];
    const lineNo = rawMarkdown.slice(0, current.start).split('\n').length;
    const baseCtx = `${displayMd}:${lineNo}`;

    let parsed: unknown;
    try {
      parsed = parseYaml(current.body);
    } catch (err) {
      throw new Error(
        `${baseCtx}: invalid YAML in <!-- screenshot --> block: ${
          err instanceof Error ? err.message : String(err)
        }`,
        { cause: err },
      );
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error(`${baseCtx}: <!-- screenshot --> block must parse to a YAML mapping`);
    }
    const obj = parsed as Record<string, unknown>;
    const extraKeySet =
      options?.extraKeys && options.extraKeys.length > 0 ? new Set(options.extraKeys) : null;
    const allowedKeys = extraKeySet
      ? new Set([...ALLOWED_SPEC_KEYS, ...extraKeySet])
      : ALLOWED_SPEC_KEYS;
    assertKnownKeys(obj, allowedKeys, baseCtx);

    const scene =
      obj.scene !== undefined ? parseNonEmptyString(obj.scene, 'scene', baseCtx) : undefined;
    const id =
      obj.id !== undefined
        ? parseNonEmptyString(obj.id, 'id', baseCtx)
        : scene !== undefined
          ? scene
          : (() => {
              throw new Error(`${baseCtx}: specify "id" or "scene"`);
            })();

    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) {
      throw new Error(`${baseCtx}: "id" must be lowercase kebab-case (got "${id}")`);
    }
    const ctx = `${baseCtx} (${id})`;

    const app = obj.app !== undefined ? parseNonEmptyString(obj.app, 'app', ctx) : undefined;
    const description =
      obj.description !== undefined
        ? parseNonEmptyString(obj.description, 'description', ctx)
        : undefined;
    const url = obj.url !== undefined ? parseNonEmptyString(obj.url, 'url', ctx) : undefined;
    const theme = validateTheme(obj.theme, ctx);
    const viewport = validateViewport(obj.viewport, ctx);
    const regions = validateRegions(obj.region, obj.regions, ctx);

    let imageRelPath: string;
    if (obj.image !== undefined) {
      imageRelPath = parseNonEmptyString(obj.image, 'image', ctx);
      const tail = masked.slice(current.end);
      if (!tail.includes(`(${imageRelPath})`) && !tail.includes(`(${imageRelPath} `)) {
        throw new Error(`${ctx}: declared image "${imageRelPath}" not found below block`);
      }
    } else {
      const nextStart = i + 1 < matches.length ? matches[i + 1].start : masked.length;
      const between = masked.slice(current.end, nextStart);
      imageRe.lastIndex = 0;
      const imgMatch = imageRe.exec(between);
      if (!imgMatch) {
        throw new Error(
          `${ctx}: no ![alt](path) image found after <!-- screenshot --> block (specify "image:" if multiple blocks precede a table)`,
        );
      }
      imageRelPath = imgMatch[1].trim();
    }

    const cleanImageRel = imageRelPath.split('#')[0];
    const outputAbsPath = path.resolve(path.dirname(absMdPath), cleanImageRel);

    let extra: Record<string, unknown> | undefined;
    if (extraKeySet) {
      for (const extraKey of extraKeySet) {
        if (!ALLOWED_SPEC_KEYS.has(extraKey) && obj[extraKey] !== undefined) {
          extra ??= {};
          extra[extraKey] = obj[extraKey];
        }
      }
    }

    specs.push({
      id,
      app,
      scene,
      description,
      url,
      theme,
      viewport,
      regions,
      padding: validatePadding(obj.padding, ctx),
      pwaCopy:
        obj.pwaCopy !== undefined ? parseNonEmptyString(obj.pwaCopy, 'pwaCopy', ctx) : undefined,
      setup: obj.setup !== undefined ? parseNonEmptyString(obj.setup, 'setup', ctx) : undefined,
      steps: validateSteps(obj.steps, ctx),
      annotations: validateAnnotations(obj.annotations, ctx),
      imageRelPath: cleanImageRel,
      outputAbsPath,
      sourceMarkdownPath: absMdPath,
      ...(extra !== undefined ? { extra } : {}),
    });
  }

  return specs;
}

/**
 * Reads a Markdown file from disk and parses all embedded `<!-- screenshot ... -->` specs.
 */
export function parseMarkdownScreenshotSpecsInFile(
  mdPath: string,
  repoRoot?: string,
  options?: ParseScreenshotSpecOptions,
): MarkdownScreenshotSpec[] {
  const absMdPath = path.resolve(mdPath);
  return parseMarkdownScreenshotSpecsFromString(
    fs.readFileSync(absMdPath, 'utf8'),
    absMdPath,
    repoRoot,
    options,
  );
}

function collectMarkdownFiles(dir: string, ignoreDirs: ReadonlySet<string>): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignoreDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectMarkdownFiles(full, ignoreDirs));
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      out.push(full);
    }
  }
  return out.sort();
}

/**
 * Recursively collects and validates all `<!-- screenshot ... -->` specs across a repository,
 * enforcing unique `id` values and unique output PNG paths.
 */
export function parseAllMarkdownScreenshotSpecs(
  repoRoot: string,
  options?: ParseAllScreenshotSpecsOptions,
): MarkdownScreenshotSpec[] {
  const ignoreDirs = options?.ignoreDirs ? new Set(options.ignoreDirs) : DEFAULT_IGNORE_DIRS;
  const searchRoots =
    options?.includeDirs && options.includeDirs.length > 0
      ? options.includeDirs.map((d) => path.resolve(repoRoot, d))
      : [path.resolve(repoRoot)];

  const mdFiles: string[] = [];
  for (const root of searchRoots) {
    mdFiles.push(...collectMarkdownFiles(root, ignoreDirs));
  }

  const specs: MarkdownScreenshotSpec[] = [];
  const seenIds = new Map<string, string>();
  const seenOutputs = new Map<string, string>();

  for (const mdPath of mdFiles) {
    for (const spec of parseMarkdownScreenshotSpecsInFile(mdPath, repoRoot, options)) {
      const prevIdMd = seenIds.get(spec.id);
      if (prevIdMd) {
        throw new Error(
          `Duplicate screenshot id "${spec.id}" in ${path.relative(repoRoot, prevIdMd)} and ${path.relative(repoRoot, mdPath)}`,
        );
      }
      seenIds.set(spec.id, mdPath);

      const prevOutMd = seenOutputs.get(spec.outputAbsPath);
      if (prevOutMd) {
        throw new Error(
          `Duplicate screenshot output "${path.relative(repoRoot, spec.outputAbsPath)}" in ${path.relative(repoRoot, prevOutMd)} and ${path.relative(repoRoot, mdPath)}`,
        );
      }
      seenOutputs.set(spec.outputAbsPath, mdPath);
      specs.push(spec);
    }
  }

  return specs;
}
