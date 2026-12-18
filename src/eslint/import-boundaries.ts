// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-dependency ESLint rule (`sbus/import-boundaries`) enforcing resolved-path
 * architectural layer boundaries, package/subpath restrictions, and dynamic
 * sibling-folder isolation using Node's `node:path`.
 */

import path from 'node:path';
import type { Rule } from 'eslint';

/** Resolved repo-relative import target restriction within a boundary layer rule. */
export interface SbusBoundaryDisallowResolved {
  /** Repo-relative path prefix or glob (normalized from importing file) that is forbidden. */
  readonly prefix: string;
  /** Lint error message reported when an import/export resolves into `prefix`. */
  readonly message: string;
  /** Allow `import type` / `export type` references while banning runtime value imports. */
  readonly allowTypeImports?: boolean;
}

/** Package or subpath specifier restriction within a boundary layer rule. */
export interface SbusBoundaryDisallowPackage {
  /** Exact package name, trailing-slash prefix, or glob pattern (e.g. `'stagebus/ui'`, `'node:*'`). */
  readonly pattern: string;
  /** Lint error message reported when an import/export matches `pattern`. */
  readonly message: string;
  /** Allow `import type` / `export type` references while banning runtime value imports. */
  readonly allowTypeImports?: boolean;
}

/** Automatic sibling-folder isolation configuration under a common root directory. */
export interface SbusBoundaryIsolateSiblings {
  /** Repo-relative parent directory whose immediate child folders are mutually isolated. */
  readonly root: string;
  /** Optional custom lint error message when a sibling folder is imported. */
  readonly message?: string;
  /** Immediate child directory names under `root` exempt from sibling isolation. */
  readonly ignoreDirs?: readonly string[];
  /** Allow `import type` / `export type` references across sibling folders (default: `false`). */
  readonly allowTypeImports?: boolean;
}

/** Declarative layer boundary rule evaluated by `sbus/import-boundaries`. */
export interface SbusBoundaryLayerRule {
  /** Repo-relative directory prefixes or file globs for files in this layer. */
  readonly from: readonly string[];
  /** Optional repo-relative file prefixes or globs exempted from this rule's bans. */
  readonly exceptFrom?: readonly string[];
  /** Repo-relative path prefixes (resolved from importing file) that are forbidden. */
  readonly disallowResolved?: readonly SbusBoundaryDisallowResolved[];
  /** Exact package names or prefix/glob patterns that are forbidden. */
  readonly disallowPackages?: readonly SbusBoundaryDisallowPackage[];
  /** When set, auto-isolates every immediate child folder `<root>/<folder>/` from siblings. */
  readonly isolateSiblings?: SbusBoundaryIsolateSiblings;
}

/** Rule options object accepted by `sbus/import-boundaries`. */
export interface SbusImportBoundariesOptions {
  /** Ordered list of boundary layer rules to enforce. */
  readonly rules: readonly SbusBoundaryLayerRule[];
}

function toPosixPath(p: string): string {
  return p.split(path.sep).join('/');
}

function normalizeRepoPattern(raw: string): string {
  let out = raw.replace(/\\/g, '/');
  while (out.startsWith('./')) {
    out = out.slice(2);
  }
  while (out.startsWith('/')) {
    out = out.slice(1);
  }
  return out;
}

function escapeRegexLiteral(ch: string): string {
  return /[.+^$|()[\]\\]/.test(ch) ? `\\${ch}` : ch;
}

function globBodyToRegexSource(glob: string): string {
  let out = '';
  let i = 0;
  while (i < glob.length) {
    if (glob.startsWith('**/', i)) {
      out += '(?:.+/)?';
      i += 3;
      continue;
    }
    if (glob.startsWith('**', i)) {
      out += '.*';
      i += 2;
      continue;
    }
    const ch = glob[i]!;
    if (ch === '*') {
      out += '[^/]*';
      i += 1;
      continue;
    }
    if (ch === '?') {
      out += '[^/]';
      i += 1;
      continue;
    }
    if (ch === '{') {
      const closeIdx = glob.indexOf('}', i + 1);
      if (closeIdx !== -1) {
        const inner = glob.slice(i + 1, closeIdx);
        const parts = inner.split(',').map((part) => globBodyToRegexSource(part));
        out += `(?:${parts.join('|')})`;
        i = closeIdx + 1;
        continue;
      }
    }
    out += escapeRegexLiteral(ch);
    i += 1;
  }
  return out;
}

const globRegexCache = new Map<string, RegExp>();

function getGlobRegExp(pattern: string): RegExp {
  let cached = globRegexCache.get(pattern);
  if (!cached) {
    cached = new RegExp(`^${globBodyToRegexSource(pattern)}$`);
    globRegexCache.set(pattern, cached);
  }
  return cached;
}

function hasGlobSyntax(pattern: string): boolean {
  return (
    pattern.includes('*') ||
    pattern.includes('?') ||
    (pattern.includes('{') && pattern.includes('}'))
  );
}

function matchRepoPathPattern(relPath: string, rawPattern: string): boolean {
  const pattern = normalizeRepoPattern(rawPattern);
  if (pattern === '' || pattern === '.') return true;
  if (hasGlobSyntax(pattern)) {
    return getGlobRegExp(pattern).test(relPath);
  }
  if (pattern.endsWith('/')) {
    return relPath.startsWith(pattern);
  }
  return relPath === pattern || relPath.startsWith(`${pattern}/`);
}

function stripKnownExtension(p: string): string {
  return p.replace(/\.(?:d\.(?:ts|mts|cts)|ts|tsx|mts|cts|js|jsx|mjs|cjs)$/i, '');
}

function matchResolvedPrefix(relTarget: string, rawPrefix: string): boolean {
  const prefix = normalizeRepoPattern(rawPrefix);
  if (prefix === '' || prefix === '.') return true;
  if (hasGlobSyntax(prefix)) {
    return getGlobRegExp(prefix).test(relTarget);
  }
  if (prefix.endsWith('/')) {
    const dir = prefix.slice(0, -1);
    return relTarget.startsWith(prefix) || relTarget === dir;
  }
  if (relTarget === prefix || relTarget.startsWith(`${prefix}/`)) {
    return true;
  }
  const targetNoExt = stripKnownExtension(relTarget);
  const prefixNoExt = stripKnownExtension(prefix);
  return prefixNoExt.length > 0 && targetNoExt === prefixNoExt;
}

function matchPackagePattern(specifier: string, pattern: string): boolean {
  if (pattern.includes('*') || pattern.includes('?')) {
    const escaped = pattern
      .replace(/[.+^$|()[\]\\{}]/g, '\\$&')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.');
    return new RegExp(`^${escaped}$`).test(specifier);
  }
  if (pattern.endsWith('/')) {
    return specifier.startsWith(pattern);
  }
  return specifier === pattern;
}

function isRelativeSpecifier(specifier: string): boolean {
  return (
    specifier === '.' ||
    specifier === '..' ||
    specifier.startsWith('./') ||
    specifier.startsWith('../')
  );
}

function stripQueryAndHash(specifier: string): string {
  return specifier.replace(/[?#].*$/, '');
}

function extractSiblingFolder(
  relPath: string,
  normalizedRoot: string,
  isTarget: boolean,
): string | null {
  if (!relPath.startsWith(`${normalizedRoot}/`)) return null;
  const rest = relPath.slice(normalizedRoot.length + 1);
  if (!rest) return null;
  const slashIdx = rest.indexOf('/');
  if (slashIdx !== -1) {
    return rest.slice(0, slashIdx);
  }
  if (isTarget && !/\.[a-z0-9]+$/i.test(rest)) {
    return rest;
  }
  return null;
}

interface SpecifierLike {
  readonly type?: string;
  readonly importKind?: 'type' | 'value';
  readonly exportKind?: 'type' | 'value';
}

interface ImportOrExportNodeLike {
  readonly importKind?: 'type' | 'value';
  readonly exportKind?: 'type' | 'value';
  readonly source?: {
    readonly type?: string;
    readonly value?: unknown;
    readonly expressions?: readonly unknown[];
    readonly quasis?: readonly {
      readonly value: { readonly cooked?: string; readonly raw: string };
    }[];
  } | null;
  readonly specifiers?: readonly SpecifierLike[];
}

function getStaticImportExpressionSource(node: ImportOrExportNodeLike): string | null {
  const src = node.source;
  if (!src) return null;
  if (src.type === 'Literal' && typeof src.value === 'string') {
    return src.value;
  }
  if (
    src.type === 'TemplateLiteral' &&
    Array.isArray(src.expressions) &&
    src.expressions.length === 0 &&
    Array.isArray(src.quasis) &&
    src.quasis.length === 1
  ) {
    const q = src.quasis[0];
    return q ? (q.value.cooked ?? q.value.raw) : null;
  }
  return null;
}

function isImportDeclTypeOnly(node: ImportOrExportNodeLike): boolean {
  if (node.importKind === 'type') return true;
  if (!Array.isArray(node.specifiers) || node.specifiers.length === 0) return false;
  return node.specifiers.every((s) => s.type === 'ImportSpecifier' && s.importKind === 'type');
}

function isExportNamedDeclTypeOnly(node: ImportOrExportNodeLike): boolean {
  if (node.exportKind === 'type') return true;
  if (!Array.isArray(node.specifiers) || node.specifiers.length === 0) return false;
  return node.specifiers.every((s) => s.type === 'ExportSpecifier' && s.exportKind === 'type');
}

/** ESLint rule enforcing resolved-path layer boundaries, package bans, and sibling isolation. */
export const importBoundariesRule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Enforce resolved-path architectural layer boundaries, package restrictions, and sibling isolation.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          rules: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                from: { type: 'array', items: { type: 'string' }, minItems: 1 },
                exceptFrom: { type: 'array', items: { type: 'string' } },
                disallowResolved: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      prefix: { type: 'string', minLength: 1 },
                      message: { type: 'string', minLength: 1 },
                      allowTypeImports: { type: 'boolean' },
                    },
                    required: ['prefix', 'message'],
                    additionalProperties: false,
                  },
                },
                disallowPackages: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      pattern: { type: 'string', minLength: 1 },
                      message: { type: 'string', minLength: 1 },
                      allowTypeImports: { type: 'boolean' },
                    },
                    required: ['pattern', 'message'],
                    additionalProperties: false,
                  },
                },
                isolateSiblings: {
                  type: 'object',
                  properties: {
                    root: { type: 'string', minLength: 1 },
                    message: { type: 'string', minLength: 1 },
                    ignoreDirs: { type: 'array', items: { type: 'string' } },
                    allowTypeImports: { type: 'boolean' },
                  },
                  required: ['root'],
                  additionalProperties: false,
                },
              },
              required: ['from'],
              additionalProperties: false,
            },
          },
        },
        required: ['rules'],
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const rawFilename = context.filename;
    if (!rawFilename || rawFilename === '<input>') return {};

    const cwd = path.resolve(context.cwd);
    const resolvedFilename = path.resolve(cwd, rawFilename);
    const relFile = toPosixPath(path.relative(cwd, resolvedFilename));
    if (!relFile || relFile === '..' || relFile.startsWith('../') || path.isAbsolute(relFile)) {
      return {};
    }

    const opts = (context.options[0] ?? { rules: [] }) as SbusImportBoundariesOptions;
    const activeRules = opts.rules.filter(
      (rule) =>
        rule.from.some((pattern) => matchRepoPathPattern(relFile, pattern)) &&
        !(rule.exceptFrom?.some((pattern) => matchRepoPathPattern(relFile, pattern)) ?? false),
    );
    if (activeRules.length === 0) return {};

    const fileDir = path.dirname(resolvedFilename);

    const checkSpecifier = (node: Rule.Node, rawSpecifier: string, isTypeOnly: boolean): void => {
      const cleanSpecifier = stripQueryAndHash(rawSpecifier);
      const isRelative = isRelativeSpecifier(cleanSpecifier);
      const relTarget = isRelative
        ? toPosixPath(path.relative(cwd, path.resolve(fileDir, cleanSpecifier)))
        : null;

      for (const rule of activeRules) {
        if (isRelative && relTarget !== null) {
          if (rule.disallowResolved) {
            for (const ban of rule.disallowResolved) {
              if (isTypeOnly && ban.allowTypeImports) continue;
              if (matchResolvedPrefix(relTarget, ban.prefix)) {
                context.report({ node, message: ban.message });
                return;
              }
            }
          }

          if (rule.isolateSiblings) {
            const iso = rule.isolateSiblings;
            if (!(isTypeOnly && iso.allowTypeImports)) {
              const normalizedRoot = normalizeRepoPattern(iso.root).replace(/\/+$/, '');
              const ignoreSet = new Set(iso.ignoreDirs ?? []);
              const sourceFolder = extractSiblingFolder(relFile, normalizedRoot, false);
              const targetFolder = extractSiblingFolder(relTarget, normalizedRoot, true);
              if (
                sourceFolder &&
                targetFolder &&
                !ignoreSet.has(sourceFolder) &&
                !ignoreSet.has(targetFolder) &&
                sourceFolder !== targetFolder
              ) {
                context.report({
                  node,
                  message:
                    iso.message ??
                    `Sibling folders under '${normalizedRoot}' are isolated: '${sourceFolder}' must not import '${targetFolder}'.`,
                });
                return;
              }
            }
          }
        } else if (!isRelative && rule.disallowPackages) {
          for (const ban of rule.disallowPackages) {
            if (isTypeOnly && ban.allowTypeImports) continue;
            if (matchPackagePattern(cleanSpecifier, ban.pattern)) {
              context.report({ node, message: ban.message });
              return;
            }
          }
        }
      }
    };

    return {
      ImportDeclaration(rawNode) {
        const node = rawNode as unknown as ImportOrExportNodeLike;
        if (typeof node.source?.value !== 'string') return;
        checkSpecifier(rawNode, node.source.value, isImportDeclTypeOnly(node));
      },
      ExportNamedDeclaration(rawNode) {
        const node = rawNode as unknown as ImportOrExportNodeLike;
        if (!node.source || typeof node.source.value !== 'string') return;
        checkSpecifier(rawNode, node.source.value, isExportNamedDeclTypeOnly(node));
      },
      ExportAllDeclaration(rawNode) {
        const node = rawNode as unknown as ImportOrExportNodeLike;
        if (typeof node.source?.value !== 'string') return;
        checkSpecifier(rawNode, node.source.value, node.exportKind === 'type');
      },
      ImportExpression(rawNode) {
        const node = rawNode as unknown as ImportOrExportNodeLike;
        const spec = getStaticImportExpressionSource(node);
        if (spec === null) return;
        checkSpecifier(rawNode, spec, false);
      },
    };
  },
};
