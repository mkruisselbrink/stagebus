// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-dependency ESLint rule (`sbus/import-boundaries`) enforcing resolved-path
 * architectural layer boundaries, package/subpath restrictions, `new URL(..., import.meta.url)`
 * targets, root-absolute/filesystem-absolute specifiers, and sibling-folder isolation.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { Rule } from 'eslint';
import type * as ESTree from 'estree';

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
  /** Explicit repository root directory used to resolve repo-relative paths. */
  readonly rootDir?: string;
}

const ESLINT_CONFIG_FILENAMES: readonly string[] = [
  'eslint.config.js',
  'eslint.config.mjs',
  'eslint.config.cjs',
  'eslint.config.ts',
];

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

function resolveRootDir(cwd: string, resolvedFilename: string, explicitRootDir?: string): string {
  if (explicitRootDir) {
    return path.resolve(cwd, explicitRootDir);
  }
  let dir = path.dirname(resolvedFilename);
  while (true) {
    for (const cfg of ESLINT_CONFIG_FILENAMES) {
      if (fs.existsSync(path.join(dir, cfg))) {
        return dir;
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return cwd;
}

function resolveTargetCandidates(
  cleanSpecifier: string,
  relFile: string,
  fileDir: string,
  rootDir: string,
): readonly string[] | null {
  if (isRelativeSpecifier(cleanSpecifier)) {
    return [toPosixPath(path.relative(rootDir, path.resolve(fileDir, cleanSpecifier)))];
  }
  if (cleanSpecifier.startsWith('/')) {
    const fsRel = toPosixPath(path.relative(rootDir, cleanSpecifier));
    if (fsRel && !fsRel.startsWith('../') && !path.isAbsolute(fsRel)) {
      return [fsRel];
    }
    const stripped = cleanSpecifier.slice(1);
    const candidates = [stripped];
    const wsMatch = /^(apps\/[^/]+|packages\/[^/]+|app)\//.exec(relFile);
    if (wsMatch) {
      candidates.push(`${wsMatch[1]}/${stripped}`);
    }
    return candidates;
  }
  return null;
}

function getStaticStringFromExpr(
  expr: ESTree.Expression | ESTree.PrivateIdentifier,
): string | null {
  if (expr.type === 'Literal' && typeof expr.value === 'string') {
    return expr.value;
  }
  if (
    expr.type === 'TemplateLiteral' &&
    expr.expressions.length === 0 &&
    expr.quasis.length === 1
  ) {
    const q = expr.quasis[0];
    return q ? (q.value.cooked ?? q.value.raw) : null;
  }
  return null;
}

function isImportMetaUrlExpr(node: ESTree.Expression | ESTree.SpreadElement): boolean {
  if (node.type !== 'MemberExpression') return false;
  if (
    node.object.type !== 'MetaProperty' ||
    node.object.meta.name !== 'import' ||
    node.object.property.name !== 'meta'
  ) {
    return false;
  }
  if (!node.computed && node.property.type === 'Identifier') {
    return node.property.name === 'url';
  }
  if (node.computed) {
    return getStaticStringFromExpr(node.property) === 'url';
  }
  return false;
}

function isUrlConstructorCallee(callee: ESTree.Expression | ESTree.Super): boolean {
  if (callee.type === 'Identifier' && callee.name === 'URL') return true;
  if (callee.type !== 'MemberExpression') return false;
  if (!callee.computed) {
    return callee.property.type === 'Identifier' && callee.property.name === 'URL';
  }
  return getStaticStringFromExpr(callee.property) === 'URL';
}

function readTsKind(node: object, key: 'importKind' | 'exportKind'): string | undefined {
  const val = Reflect.get(node, key);
  return typeof val === 'string' ? val : undefined;
}

function isImportDeclTypeOnly(node: ESTree.ImportDeclaration): boolean {
  if (readTsKind(node, 'importKind') === 'type') return true;
  if (node.specifiers.length === 0) return false;
  return node.specifiers.every(
    (s) => s.type === 'ImportSpecifier' && readTsKind(s, 'importKind') === 'type',
  );
}

function isExportNamedDeclTypeOnly(node: ESTree.ExportNamedDeclaration): boolean {
  if (readTsKind(node, 'exportKind') === 'type') return true;
  if (node.specifiers.length === 0) return false;
  return node.specifiers.every(
    (s) => s.type === 'ExportSpecifier' && readTsKind(s, 'exportKind') === 'type',
  );
}

function findResolvedViolation(
  rule: SbusBoundaryLayerRule,
  relFile: string,
  relTarget: string,
  isTypeOnly: boolean,
): string | null {
  if (rule.disallowResolved) {
    for (const ban of rule.disallowResolved) {
      if (isTypeOnly && ban.allowTypeImports) continue;
      if (matchResolvedPrefix(relTarget, ban.prefix)) {
        return ban.message;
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
        return (
          iso.message ??
          `Sibling folders under '${normalizedRoot}' are isolated: '${sourceFolder}' must not import '${targetFolder}'.`
        );
      }
    }
  }
  return null;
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
          rootDir: { type: 'string', minLength: 1 },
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

    const opts = (context.options[0] ?? { rules: [] }) as SbusImportBoundariesOptions;
    const cwd = path.resolve(context.cwd);
    const resolvedFilename = path.resolve(cwd, rawFilename);
    const rootDir = resolveRootDir(cwd, resolvedFilename, opts.rootDir);
    const relFile = toPosixPath(path.relative(rootDir, resolvedFilename));
    if (!relFile || relFile === '..' || relFile.startsWith('../') || path.isAbsolute(relFile)) {
      return {};
    }

    const activeRules = opts.rules.filter(
      (rule) =>
        rule.from.some((pattern) => matchRepoPathPattern(relFile, pattern)) &&
        !(rule.exceptFrom?.some((pattern) => matchRepoPathPattern(relFile, pattern)) ?? false),
    );
    if (activeRules.length === 0) return {};

    const fileDir = path.dirname(resolvedFilename);

    const checkSpecifier = (node: Rule.Node, rawSpecifier: string, isTypeOnly: boolean): void => {
      const cleanSpecifier = stripQueryAndHash(rawSpecifier);
      const targetCandidates = resolveTargetCandidates(cleanSpecifier, relFile, fileDir, rootDir);

      for (const rule of activeRules) {
        if (targetCandidates !== null) {
          for (const relTarget of targetCandidates) {
            const violation = findResolvedViolation(rule, relFile, relTarget, isTypeOnly);
            if (violation) {
              context.report({ node, message: violation });
              return;
            }
          }
        } else if (rule.disallowPackages) {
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
      ImportDeclaration(node) {
        if (typeof node.source.value !== 'string') return;
        checkSpecifier(node, node.source.value, isImportDeclTypeOnly(node));
      },
      ExportNamedDeclaration(node) {
        if (!node.source || typeof node.source.value !== 'string') return;
        checkSpecifier(node, node.source.value, isExportNamedDeclTypeOnly(node));
      },
      ExportAllDeclaration(node) {
        if (typeof node.source.value !== 'string') return;
        checkSpecifier(node, node.source.value, readTsKind(node, 'exportKind') === 'type');
      },
      ImportExpression(node) {
        const spec = getStaticStringFromExpr(node.source);
        if (spec === null) return;
        checkSpecifier(node, spec, false);
      },
      NewExpression(node) {
        if (!isUrlConstructorCallee(node.callee) || node.arguments.length < 2) return;
        const firstArg = node.arguments[0];
        const secondArg = node.arguments[1];
        if (!firstArg || firstArg.type === 'SpreadElement' || !secondArg) return;
        if (!isImportMetaUrlExpr(secondArg)) return;
        const spec = getStaticStringFromExpr(firstArg);
        if (spec === null) return;
        checkSpecifier(node, spec, false);
      },
    };
  },
};
