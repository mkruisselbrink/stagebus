// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateDocImagesAcrossFiles, validateDocsIntegrity } from './docs-integrity.js';

function createTempRepo(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeFile(filePath: string, content: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
}

describe('validateDocsIntegrity', () => {
  it('passes for valid Markdown docs, external links, anchors, and PWA manifest assets', () => {
    const rootDir = createTempRepo('sbus-docs-ok-');
    try {
      writeFile(
        path.join(rootDir, 'README.md'),
        [
          '# App',
          'See [User Guide](./docs/guide.md#getting-started) and [Website](https://example.com).',
          'Email [Support](mailto:support@example.com) or jump to [top](#app).',
        ].join('\n'),
      );
      writeFile(
        path.join(rootDir, 'docs', 'guide.md'),
        ['# Guide', '![Overview](./images/overview.png "Overview")'].join('\n'),
      );
      writeFile(path.join(rootDir, 'docs', 'images', 'overview.png'), 'png');
      writeFile(
        path.join(rootDir, 'public', 'manifest.webmanifest'),
        JSON.stringify({
          icons: [{ src: './icons/icon-192.png' }, { src: '/icons/icon-512.png' }],
          screenshots: [{ src: 'screenshots/01-main.png' }],
        }),
      );
      writeFile(path.join(rootDir, 'public', 'icons', 'icon-192.png'), 'png');
      writeFile(path.join(rootDir, 'public', 'icons', 'icon-512.png'), 'png');
      writeFile(path.join(rootDir, 'public', 'screenshots', '01-main.png'), 'png');

      const issues = validateDocsIntegrity({
        rootDir,
        manifestPath: 'public/manifest.webmanifest',
      });
      expect(issues).toEqual([]);
    } finally {
      fs.rmSync(rootDir, { recursive: true, force: true });
    }
  });

  it('reports broken relative Markdown links and images', () => {
    const rootDir = createTempRepo('sbus-docs-broken-');
    try {
      writeFile(
        path.join(rootDir, 'docs', 'tutorial.md'),
        [
          '# Tutorial',
          'See [Missing Doc](./missing.md) and ![Missing Image](./images/nope.png).',
        ].join('\n'),
      );

      const issues = validateDocsIntegrity({ rootDir });
      expect(issues).toHaveLength(2);
      expect(issues[0]).toMatchObject({
        kind: 'markdown-link',
        source: path.join('docs', 'tutorial.md'),
        target: './missing.md',
      });
      expect(issues[1]).toMatchObject({
        kind: 'markdown-link',
        source: path.join('docs', 'tutorial.md'),
        target: './images/nope.png',
      });
    } finally {
      fs.rmSync(rootDir, { recursive: true, force: true });
    }
  });

  it('flags relative links that traverse outside rootDir even if the target exists', () => {
    const parentDir = createTempRepo('sbus-docs-escape-');
    const rootDir = path.join(parentDir, 'repo');
    try {
      writeFile(path.join(parentDir, 'secret.txt'), 'outside');
      writeFile(path.join(rootDir, 'README.md'), '[Escape](../secret.txt)');

      const issues = validateDocsIntegrity({ rootDir });
      expect(issues).toHaveLength(1);
      expect(issues[0]).toMatchObject({
        kind: 'markdown-link',
        source: 'README.md',
        target: '../secret.txt',
      });
      expect(issues[0].message).toContain('escapes root directory');
    } finally {
      fs.rmSync(parentDir, { recursive: true, force: true });
    }
  });

  it('ignores links inside fenced code blocks, inline code, and HTML comments', () => {
    const rootDir = createTempRepo('sbus-docs-fenced-');
    try {
      writeFile(
        path.join(rootDir, 'docs', 'examples.md'),
        [
          '# Examples',
          '',
          '```md',
          '![Fake](./does-not-exist.png)',
          '[Fake Link](../escape.md)',
          '```',
          '',
          '~~~markdown',
          '[Tilde Fake](./tilde-missing.md)',
          '~~~',
          '',
          'Inline `[Inline Fake](./inline-missing.md)` should be ignored.',
          '',
          '<!-- [Comment Fake](./comment-missing.md) -->',
        ].join('\n'),
      );

      const issues = validateDocsIntegrity({ rootDir });
      expect(issues).toEqual([]);
    } finally {
      fs.rmSync(rootDir, { recursive: true, force: true });
    }
  });

  it('reports missing PWA manifest icon and screenshot assets', () => {
    const rootDir = createTempRepo('sbus-docs-manifest-');
    try {
      writeFile(
        path.join(rootDir, 'public', 'manifest.webmanifest'),
        JSON.stringify({
          icons: [{ src: './icons/present.png' }, { src: './icons/missing.png' }],
          screenshots: [{ src: './screenshots/missing-shot.png' }],
        }),
      );
      writeFile(path.join(rootDir, 'public', 'icons', 'present.png'), 'png');

      const issues = validateDocsIntegrity({
        rootDir,
        manifestPath: 'public/manifest.webmanifest',
      });
      expect(issues).toHaveLength(2);
      expect(issues).toEqual([
        expect.objectContaining({
          kind: 'manifest-asset',
          source: path.join('public', 'manifest.webmanifest'),
          target: './icons/missing.png',
        }),
        expect.objectContaining({
          kind: 'manifest-asset',
          source: path.join('public', 'manifest.webmanifest'),
          target: './screenshots/missing-shot.png',
        }),
      ]);
    } finally {
      fs.rmSync(rootDir, { recursive: true, force: true });
    }
  });

  it('validates #heading anchors in same-file and cross-file Markdown links when validateAnchors is true', () => {
    const rootDir = createTempRepo('sbus-docs-anchors-');
    try {
      writeFile(
        path.join(rootDir, 'README.md'),
        [
          '# App Overview',
          'Jump to [Setup](#setup-guide), [Budgets](#budgets--budget-vs-actual), [Broken](#no-such-section), or [Guide](./docs/guide.md#getting-started) and [Bad Guide](./docs/guide.md#missing-anchor).',
          '## Setup Guide',
          '## Budgets & Budget-vs-Actual',
        ].join('\n'),
      );
      writeFile(
        path.join(rootDir, 'docs', 'guide.md'),
        ['# Guide', '## Getting Started', '## Getting Started'].join('\n'),
      );

      // Disabled by default (backwards compatible)
      expect(validateDocsIntegrity({ rootDir })).toEqual([]);

      // Enabled reports only the two broken anchors
      const issues = validateDocsIntegrity({ rootDir, validateAnchors: true });
      expect(issues).toHaveLength(2);
      expect(issues.map((i) => i.target)).toEqual([
        '#no-such-section',
        './docs/guide.md#missing-anchor',
      ]);
    } finally {
      fs.rmSync(rootDir, { recursive: true, force: true });
    }
  });

  it('validates PNG magic header and IHDR dimensions in validateDocImagesAcrossFiles', () => {
    const rootDir = createTempRepo('sbus-docs-png-');
    try {
      const makeFakePng = (width: number, height: number): Buffer => {
        const buf = Buffer.alloc(1200, 0);
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
        buf.writeUInt32BE(13, 8);
        buf.write('IHDR', 12, 'ascii');
        buf.writeUInt32BE(width, 16);
        buf.writeUInt32BE(height, 20);
        return buf;
      };

      writeFile(
        path.join(rootDir, 'docs', 'guide.md'),
        [
          '![Good](./images/good.png)',
          '![Small](./images/small.png)',
          '![Corrupt](./images/corrupt.png)',
        ].join('\n'),
      );
      fs.mkdirSync(path.join(rootDir, 'docs', 'images'), { recursive: true });
      fs.writeFileSync(path.join(rootDir, 'docs', 'images', 'good.png'), makeFakePng(1440, 900));
      fs.writeFileSync(path.join(rootDir, 'docs', 'images', 'small.png'), makeFakePng(100, 80));
      fs.writeFileSync(
        path.join(rootDir, 'docs', 'images', 'corrupt.png'),
        Buffer.alloc(1200, 0x41),
      );

      const issues = validateDocImagesAcrossFiles({
        rootDir,
        docFiles: ['docs/guide.md'],
        imagesDir: 'docs/images',
        validatePngHeader: true,
        minWidth: 400,
        minHeight: 200,
      });
      expect(issues).toHaveLength(3);
      expect(issues[0]).toContain('PNG width too small');
      expect(issues[1]).toContain('PNG height too small');
      expect(issues[2]).toContain('Invalid PNG header/IHDR');
    } finally {
      fs.rmSync(rootDir, { recursive: true, force: true });
    }
  });
});
