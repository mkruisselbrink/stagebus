// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Unit tests for declarative CUJ doc rendering, zero-drift checks, and multi-file image validation. */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateDocImagesAcrossFiles } from '../docs-integrity/docs-integrity.js';
import {
  collectDeclaredCujShots,
  renderCujIndexMarkdown,
  renderCujSuiteMarkdown,
  verifyCujDocsInSync,
  writeCujDocs,
  type CujDomainSuiteDoc,
} from './cuj-docs.js';

const SAMPLE_SUITES: readonly CujDomainSuiteDoc[] = [
  {
    slug: 'audio-metering',
    title: 'SPL Metering & Alerts',
    summary: 'Real-time SPL monitoring and threshold alerts.',
    scriptPath: 'docs/scripts/cuj-audio-metering.ts',
    journeys: [
      {
        id: 'CUJ-1',
        title: 'Live SPL Threshold Alert',
        routes: '/meter',
        steps: ['Open meter', 'Trigger alert'],
        shots: [{ shot: 'cuj01-spl-alert', caption: 'Live SPL threshold alert banner' }],
      },
    ],
  },
];

describe('cuj-docs & multi-file image integrity', () => {
  it('renders 1:1 index and domain Markdown guides and detects drift', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sbus-cuj-docs-'));
    try {
      const opts = { appName: 'WebSoundMeter', runCommand: 'npm run docs:cujs' };
      expect(collectDeclaredCujShots(SAMPLE_SUITES)).toEqual(new Set(['cuj01-spl-alert']));

      const idx = renderCujIndexMarkdown(SAMPLE_SUITES, opts);
      expect(idx).toContain('# WebSoundMeter Critical User Journeys (CUJ-1 – CUJ-1)');
      expect(idx).toContain('[SPL Metering & Alerts](audio-metering.md)');
      expect(idx).toContain('`docs/scripts/cuj-audio-metering.ts`');

      const guide = renderCujSuiteMarkdown(SAMPLE_SUITES[0]!, opts);
      expect(guide).toContain('## CUJ-1 — Live SPL Threshold Alert (/meter)');
      expect(guide).toContain('![Live SPL threshold alert banner](images/cuj01-spl-alert.png)');

      writeCujDocs(SAMPLE_SUITES, tmp, opts);
      expect(verifyCujDocsInSync(SAMPLE_SUITES, tmp, opts)).toEqual([]);

      // Mutate a file and confirm drift detection flags it
      fs.appendFileSync(path.join(tmp, 'audio-metering.md'), '\nmanual edit\n');
      expect(verifyCujDocsInSync(SAMPLE_SUITES, tmp, opts)).toHaveLength(1);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('validates linked images and detects orphaned PNGs across multiple Markdown files', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sbus-doc-imgs-'));
    try {
      const docsDir = path.join(tmp, 'docs/cujs');
      const imgDir = path.join(docsDir, 'images');
      fs.mkdirSync(imgDir, { recursive: true });
      fs.writeFileSync(path.join(imgDir, 'cuj01-spl-alert.png'), Buffer.alloc(1500, 1));
      writeCujDocs(SAMPLE_SUITES, docsDir, { appName: 'WebSoundMeter' });

      expect(
        validateDocImagesAcrossFiles({
          rootDir: tmp,
          docFiles: ['docs/cujs/README.md', 'docs/cujs/audio-metering.md'],
          imagesDir: 'docs/cujs/images',
          minImages: 1,
        }),
      ).toEqual([]);

      // Add an orphaned PNG
      fs.writeFileSync(path.join(imgDir, 'orphan.png'), Buffer.alloc(1500, 1));
      const issues = validateDocImagesAcrossFiles({
        rootDir: tmp,
        docFiles: ['docs/cujs/README.md', 'docs/cujs/audio-metering.md'],
        imagesDir: 'docs/cujs/images',
      });
      expect(issues.some((i) => i.includes('Orphaned PNG') && i.includes('orphan.png'))).toBe(true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
