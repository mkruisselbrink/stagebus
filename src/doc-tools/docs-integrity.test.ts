// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateDocsIntegrity } from './docs-integrity.js';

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
});
