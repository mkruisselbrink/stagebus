// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-dependency documentation and PWA manifest integrity validator.
 * Verifies that relative Markdown links/images stay inside the repository root and
 * resolve to existing files, and optionally verifies that PWA manifest `icons` and
 * `screenshots` assets exist under `publicDir`.
 */

import fs from 'node:fs';
import path from 'node:path';

/** Single documentation link or PWA manifest asset validation failure. */
export interface DocsIntegrityIssue {
  readonly kind: 'markdown-link' | 'manifest-asset';
  readonly source: string;
  readonly target: string;
  readonly message: string;
}

/** Configuration options for {@link validateDocsIntegrity}. */
export interface DocsIntegrityOptions {
  /** Repository or package root directory that all relative paths must stay within. */
  readonly rootDir: string;
  /** Optional directories (relative to `rootDir` or absolute) to scan recursively for `.md` files. Defaults to `['docs']` when neither `markdownDirs` nor `markdownFiles` is provided. */
  readonly markdownDirs?: readonly string[];
  /** Optional explicit Markdown files (relative to `rootDir` or absolute) to validate. Defaults to `['README.md']` when neither `markdownDirs` nor `markdownFiles` is provided. */
  readonly markdownFiles?: readonly string[];
  /** Directory names skipped during recursive traversal. Defaults to `['node_modules', 'dist', '.git', 'coverage']`. */
  readonly ignoreDirs?: readonly string[];
  /** Optional path (relative to `rootDir` or absolute) to a Web App Manifest (`manifest.webmanifest`) whose `icons[].src` and `screenshots[].src` will be checked. */
  readonly manifestPath?: string;
  /** Optional base directory (relative to `rootDir` or absolute) for resolving manifest asset paths. Defaults to `<rootDir>/public`. */
  readonly publicDir?: string;
}

const DEFAULT_IGNORE_DIRS = ['node_modules', 'dist', '.git', 'coverage'] as const;

function collectMarkdownFiles(dir: string, ignoreDirs: ReadonlySet<string>): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignoreDirs.has(entry.name)) continue;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectMarkdownFiles(abs, ignoreDirs));
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      results.push(abs);
    }
  }
  return results;
}

function stripNonLinkRegions(rawMarkdown: string): string {
  return rawMarkdown
    .replace(/^(?:`{3,}|~{3,})[^\n]*\n[\s\S]*?^(?:`{3,}|~{3,})\s*$/gm, '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`\n]+`/g, '')
    .replace(/<!--[\s\S]*?-->/g, '');
}

function extractLinkTarget(rawTarget: string): string {
  const trimmed = rawTarget.trim();
  if (trimmed.startsWith('<')) {
    const closeIdx = trimmed.indexOf('>');
    if (closeIdx > 1) return trimmed.slice(1, closeIdx).trim();
  }
  const spaceIdx = trimmed.search(/\s/);
  return spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx);
}

function safeDecodeUri(target: string): string {
  try {
    return decodeURIComponent(target);
  } catch {
    return target;
  }
}

function isWithinDir(targetPath: string, baseDir: string): boolean {
  return targetPath === baseDir || targetPath.startsWith(baseDir + path.sep);
}

/**
 * Validates relative Markdown links/images and optional PWA manifest assets under `options.rootDir`.
 * Returns an empty array when all discovered links and assets resolve cleanly.
 */
export function validateDocsIntegrity(options: DocsIntegrityOptions): DocsIntegrityIssue[] {
  const rootDir = path.resolve(options.rootDir);
  const ignoreDirs = new Set<string>(options.ignoreDirs ?? DEFAULT_IGNORE_DIRS);
  const hasExplicitSources =
    options.markdownDirs !== undefined || options.markdownFiles !== undefined;

  const markdownDirs = hasExplicitSources ? (options.markdownDirs ?? []) : ['docs'];
  const markdownFiles = hasExplicitSources ? (options.markdownFiles ?? []) : ['README.md'];

  const discovered = new Set<string>();
  for (const relOrAbsFile of markdownFiles) {
    const absFile = path.resolve(rootDir, relOrAbsFile);
    if (fs.existsSync(absFile) && fs.statSync(absFile).isFile()) {
      discovered.add(absFile);
    }
  }
  for (const relOrAbsDir of markdownDirs) {
    const absDir = path.resolve(rootDir, relOrAbsDir);
    for (const file of collectMarkdownFiles(absDir, ignoreDirs)) {
      discovered.add(file);
    }
  }

  const issues: DocsIntegrityIssue[] = [];
  const sortedFiles = Array.from(discovered).sort();
  const linkRe = /!?\[[^\]]*\]\(([^)]+)\)/g;

  for (const file of sortedFiles) {
    const relFile = path.relative(rootDir, file);
    const cleaned = stripNonLinkRegions(fs.readFileSync(file, 'utf8'));

    for (const match of cleaned.matchAll(linkRe)) {
      const rawTarget = extractLinkTarget(match[1]);
      if (!rawTarget || /^(https?:|mailto:|tel:|data:|javascript:|#)/i.test(rawTarget)) {
        continue;
      }

      const stripped = rawTarget.split('#')[0].split('?')[0];
      if (!stripped) continue;

      const decoded = safeDecodeUri(stripped);
      const resolved = path.resolve(path.dirname(file), decoded);

      if (!isWithinDir(resolved, rootDir)) {
        issues.push({
          kind: 'markdown-link',
          source: relFile,
          target: rawTarget,
          message: `${relFile} -> ${rawTarget} escapes root directory`,
        });
      } else if (!fs.existsSync(resolved)) {
        issues.push({
          kind: 'markdown-link',
          source: relFile,
          target: rawTarget,
          message: `${relFile} -> ${rawTarget} does not exist`,
        });
      }
    }
  }

  if (options.manifestPath !== undefined) {
    const absManifest = path.resolve(rootDir, options.manifestPath);
    const relManifest = path.relative(rootDir, absManifest);
    const absPublicDir = path.resolve(rootDir, options.publicDir ?? 'public');

    if (!fs.existsSync(absManifest)) {
      issues.push({
        kind: 'manifest-asset',
        source: relManifest,
        target: options.manifestPath,
        message: `Manifest file "${relManifest}" does not exist`,
      });
    } else {
      const manifest = JSON.parse(fs.readFileSync(absManifest, 'utf8')) as {
        icons?: ReadonlyArray<{ src?: string }>;
        screenshots?: ReadonlyArray<{ src?: string }>;
      };

      const assetPaths = [
        ...(manifest.icons ?? []).map((item) => item.src ?? ''),
        ...(manifest.screenshots ?? []).map((item) => item.src ?? ''),
      ];

      for (const assetSrc of assetPaths) {
        if (!assetSrc || /^(https?:|data:)/i.test(assetSrc)) continue;
        const cleanSrc = safeDecodeUri(assetSrc.split('#')[0].split('?')[0]).replace(
          /^(?:\.\/|\/)+/,
          '',
        );
        const absAsset = path.resolve(absPublicDir, cleanSrc);
        if (!isWithinDir(absAsset, absPublicDir)) {
          issues.push({
            kind: 'manifest-asset',
            source: relManifest,
            target: assetSrc,
            message: `${relManifest} -> ${assetSrc} escapes public directory`,
          });
        } else if (!fs.existsSync(absAsset)) {
          issues.push({
            kind: 'manifest-asset',
            source: relManifest,
            target: assetSrc,
            message: `${relManifest} -> ${assetSrc} does not exist under ${path.relative(rootDir, absPublicDir) || '.'}`,
          });
        }
      }
    }
  }

  return issues;
}

/** Options for {@link validateDocImagesAcrossFiles}. */
export interface ValidateDocImagesOptions {
  /** Repository root directory. */
  readonly rootDir: string;
  /** Relative or absolute Markdown file paths whose `![](...)` images are audited together. */
  readonly docFiles: readonly string[];
  /** Relative or absolute images directory audited for orphaned `.png` files. */
  readonly imagesDir: string;
  /** Optional minimum expected image reference count across `docFiles`. */
  readonly minImages?: number;
  /** Minimum byte size for each referenced image file (default `1000`). */
  readonly minBytes?: number;
}

/**
 * Validates that every Markdown image across `docFiles` exists, meets `minBytes`,
 * and that no orphaned `.png` files remain in `imagesDir`.
 * Returns an empty array when all checks pass.
 */
export function validateDocImagesAcrossFiles(options: ValidateDocImagesOptions): string[] {
  const rootDir = path.resolve(options.rootDir);
  const imagesDir = path.resolve(rootDir, options.imagesDir);
  const minBytes = options.minBytes ?? 1000;
  const issues: string[] = [];
  const referenced = new Set<string>();
  let totalMatches = 0;

  for (const docRelOrAbs of options.docFiles) {
    const docPath = path.resolve(rootDir, docRelOrAbs);
    const label = path.relative(rootDir, docPath);
    if (!fs.existsSync(docPath)) {
      issues.push(`Missing documentation file: ${label}`);
      continue;
    }
    const content = fs.readFileSync(docPath, 'utf8');
    for (const m of content.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)) {
      totalMatches += 1;
      const rel = m[1]!;
      const full = path.resolve(path.dirname(docPath), rel);
      if (!fs.existsSync(full)) {
        issues.push(`Missing documentation image in ${label}: ${rel}`);
      } else if (fs.statSync(full).size < minBytes) {
        issues.push(`Empty or truncated image file in ${label}: ${rel}`);
      } else {
        referenced.add(path.basename(full));
      }
    }
  }

  if (options.minImages !== undefined && totalMatches < options.minImages) {
    issues.push(
      `Expected at least ${options.minImages} image references across ${options.docFiles.length} doc(s), found ${totalMatches}.`,
    );
  }

  if (fs.existsSync(imagesDir)) {
    for (const png of fs.readdirSync(imagesDir).filter((f) => f.endsWith('.png'))) {
      if (!referenced.has(png)) {
        issues.push(
          `Orphaned PNG in ${path.relative(rootDir, imagesDir)} not linked from docs: ${png}`,
        );
      }
    }
  }

  return issues;
}
