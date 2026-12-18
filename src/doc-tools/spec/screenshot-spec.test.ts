// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  parseAllMarkdownScreenshotSpecs,
  parseMarkdownScreenshotSpecsFromString,
  parseMarkdownScreenshotSpecsInFile,
} from './screenshot-spec.js';
import { MAX_SCREENSHOT_STEPS } from './types.js';

describe('screenshot-spec (hybrid declarative + imperative parser)', () => {
  it('parses declarative specs with url, theme, setup, steps, pwaCopy, testid, offset, and ok tone', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbus-spec-decl-'));
    const mdPath = path.join(tmpDir, 'docs', 'guide.md');

    try {
      const md = [
        '# Declarative Guide',
        '',
        '<!-- screenshot',
        'id: patch-list-modal',
        'app: stagemanifest',
        'url: /events/evt-1?tab=patch',
        'theme: light',
        'region: patch-dialog',
        'padding: 16',
        'pwaCopy: public/screenshots/01-patch-list.png',
        'setup: seed-festival-event',
        'steps:',
        '  - click: btn-add-channel',
        '    nth: 0',
        '  - fill: input-source-name',
        '    value: Kick In',
        '  - select: select-signal-type',
        '    value: mic',
        '  - press: Enter',
        '  - custom: assign-stagebox',
        '    args: { device: SB-A, channel: 1 }',
        'annotations:',
        '  - badge: 1',
        '    testid: patch-channel-row',
        '    nth: 0',
        '    label: "48V Active"',
        '    tone: ok',
        '    placement: right',
        '    offset: [14, -8]',
        '    highlightPadding: 4',
        '-->',
        '![Patch List Modal](./images/01-patch-modal.png)',
      ].join('\n');

      const specs = parseMarkdownScreenshotSpecsFromString(md, mdPath, tmpDir);
      expect(specs).toHaveLength(1);

      const spec = specs[0];
      expect(spec.id).toBe('patch-list-modal');
      expect(spec.app).toBe('stagemanifest');
      expect(spec.scene).toBeUndefined();
      expect(spec.url).toBe('/events/evt-1?tab=patch');
      expect(spec.theme).toBe('light');
      expect(spec.regions).toEqual(['patch-dialog']);
      expect(spec.padding).toBe(16);
      expect(spec.pwaCopy).toBe('public/screenshots/01-patch-list.png');
      expect(spec.setup).toBe('seed-festival-event');
      expect(spec.viewport).toEqual({ width: 1440, height: 900, touch: false });
      expect(spec.outputAbsPath).toBe(path.join(tmpDir, 'docs', 'images', '01-patch-modal.png'));

      expect(spec.steps).toEqual([
        { kind: 'click', testid: 'btn-add-channel', nth: 0 },
        { kind: 'fill', testid: 'input-source-name', value: 'Kick In', nth: undefined },
        { kind: 'select', testid: 'select-signal-type', value: 'mic', nth: undefined },
        { kind: 'press', key: 'Enter' },
        { kind: 'custom', name: 'assign-stagebox', args: { device: 'SB-A', channel: 1 } },
      ]);

      expect(spec.annotations).toEqual([
        {
          badge: 1,
          testid: 'patch-channel-row',
          target: undefined,
          nth: 0,
          subbox: undefined,
          offset: [14, -8],
          label: '48V Active',
          placement: 'right',
          tone: 'ok',
          highlightPadding: 4,
        },
      ]);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('parses imperative multi-scene specs, defaults id to scene, and supports table image bindings', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbus-spec-scene-'));
    const mdPath = path.join(tmpDir, 'sample.md');

    try {
      fs.writeFileSync(
        mdPath,
        [
          '# Sample Tutorial',
          '',
          '<!-- screenshot',
          'app: wsm',
          'scene: sample-scene-one',
          'description: Hardware audio interface routing with pink noise generator active.',
          'regions: [topbar, charts-column]',
          'padding: { top: 0, bottom: 16 }',
          'annotations:',
          '  - badge: 1',
          '    target: "[data-testid=\'btn-io-popover\']"',
          '    label: "USB Loopback"',
          '    placement: bottom',
          '    tone: accent',
          '-->',
          '![Hardware Setup](./images/01-setup.png)',
          '',
          '<!-- screenshot',
          'image: ./images/02-left.png',
          'app: wsm',
          'scene: sample-table-left',
          'viewport: { width: 390, height: 844, touch: true }',
          'description: Handheld phone SPL trend view with active ring banner.',
          '-->',
          '<!-- screenshot',
          'image: ./images/03-right.png',
          'app: wss',
          'scene: sample-table-right',
          'description: Sub-array cardioid null highlighted on Plan View.',
          'annotations:',
          '  - badge: A',
          '    target: "[data-testid=\'viewport-plan\']"',
          '    subbox: [0.1, 0.25, 0.2, 0.4]',
          '    label: "Stage Null"',
          '    tone: warn',
          '-->',
          '',
          '| Left | Right |',
          '| :---: | :---: |',
          '| ![Left](./images/02-left.png) | ![Right](./images/03-right.png) |',
        ].join('\n'),
        'utf8',
      );

      const specs = parseMarkdownScreenshotSpecsInFile(mdPath);
      expect(specs).toHaveLength(3);

      expect(specs[0].id).toBe('sample-scene-one');
      expect(specs[0].scene).toBe('sample-scene-one');
      expect(specs[0].regions).toEqual(['topbar', 'charts-column']);
      expect(specs[0].outputAbsPath).toBe(path.join(tmpDir, 'images', '01-setup.png'));
      expect(specs[0].annotations).toHaveLength(1);
      expect(specs[0].annotations[0].badge).toBe(1);
      expect(specs[0].annotations[0].target).toBe("[data-testid='btn-io-popover']");
      expect(specs[0].annotations[0].label).toBe('USB Loopback');

      expect(specs[1].id).toBe('sample-table-left');
      expect(specs[1].scene).toBe('sample-table-left');
      expect(specs[1].viewport).toEqual({ width: 390, height: 844, touch: true });
      expect(specs[1].outputAbsPath).toBe(path.join(tmpDir, 'images', '02-left.png'));

      expect(specs[2].id).toBe('sample-table-right');
      expect(specs[2].scene).toBe('sample-table-right');
      expect(specs[2].annotations[0].subbox).toEqual([0.1, 0.25, 0.2, 0.4]);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('validates schema errors with clear file and line context', () => {
    const mdPath = '/repo/docs/broken.md';

    expect(() =>
      parseMarkdownScreenshotSpecsFromString(
        ['<!-- screenshot', 'app: wsm', '-->', '![Shot](./a.png)'].join('\n'),
        mdPath,
      ),
    ).toThrow(/specify "id" or "scene"/);

    expect(() =>
      parseMarkdownScreenshotSpecsFromString(
        ['<!-- screenshot', 'id: NotKebabCase', '-->', '![Shot](./a.png)'].join('\n'),
        mdPath,
      ),
    ).toThrow(/lowercase kebab-case/);

    expect(() =>
      parseMarkdownScreenshotSpecsFromString(
        ['<!-- screenshot', 'id: unknown-key', 'book: demo', '-->', '![Shot](./a.png)'].join('\n'),
        mdPath,
      ),
    ).toThrow(/unknown key "book"/);

    const withExtra = parseMarkdownScreenshotSpecsFromString(
      ['<!-- screenshot', 'id: with-extra', 'book: demo', '-->', '![Shot](./a.png)'].join('\n'),
      mdPath,
      undefined,
      { extraKeys: ['book'] },
    );
    expect(withExtra[0]?.extra).toEqual({ book: 'demo' });

    expect(() =>
      parseMarkdownScreenshotSpecsFromString(
        [
          '<!-- screenshot',
          'id: bad-ann',
          'annotations:',
          '  - testid: foo',
          '    target: ".bar"',
          '-->',
          '![Shot](./a.png)',
        ].join('\n'),
        mdPath,
      ),
    ).toThrow(/exactly one of "testid" or "target"/);

    expect(() =>
      parseMarkdownScreenshotSpecsFromString(
        [
          '<!-- screenshot',
          'id: bad-offset',
          'annotations:',
          '  - testid: foo',
          '    offset: [10]',
          '-->',
          '![Shot](./a.png)',
        ].join('\n'),
        mdPath,
      ),
    ).toThrow(/"offset" must be \[dx, dy\]/);

    expect(() =>
      parseMarkdownScreenshotSpecsFromString(
        [
          '<!-- screenshot',
          'id: bad-tone',
          'annotations:',
          '  - testid: foo',
          '    tone: neon',
          '-->',
          '![Shot](./a.png)',
        ].join('\n'),
        mdPath,
      ),
    ).toThrow(/invalid tone "neon"/);

    expect(() =>
      parseMarkdownScreenshotSpecsFromString(
        [
          '<!-- screenshot',
          'id: both-regions',
          'region: a',
          'regions: [b]',
          '-->',
          '![Shot](./a.png)',
        ].join('\n'),
        mdPath,
      ),
    ).toThrow(/specify either "region" or "regions", not both/);

    const tooManySteps = Array.from(
      { length: MAX_SCREENSHOT_STEPS + 1 },
      (_, i) => `  - click: btn-${i}`,
    );
    expect(() =>
      parseMarkdownScreenshotSpecsFromString(
        [
          '<!-- screenshot',
          'id: too-many-steps',
          'steps:',
          ...tooManySteps,
          '-->',
          '![S](./a.png)',
        ].join('\n'),
        mdPath,
      ),
    ).toThrow(/exceeds limit/);

    expect(() =>
      parseMarkdownScreenshotSpecsFromString(
        ['<!-- screenshot', 'id: orphan-block', '-->', 'No image here.'].join('\n'),
        mdPath,
      ),
    ).toThrow(/no !\[alt\]\(path\) image found/);
  });

  it('rejects duplicate ids and duplicate output paths in parseAllMarkdownScreenshotSpecs', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbus-spec-all-'));
    try {
      const docsDir = path.join(tmpDir, 'docs');
      fs.mkdirSync(docsDir, { recursive: true });
      fs.writeFileSync(
        path.join(docsDir, 'a.md'),
        ['<!-- screenshot', 'id: shared-shot', '-->', '![A](./img/a.png)'].join('\n'),
        'utf8',
      );
      fs.writeFileSync(
        path.join(docsDir, 'b.md'),
        ['<!-- screenshot', 'id: shared-shot', '-->', '![B](./img/b.png)'].join('\n'),
        'utf8',
      );

      expect(() => parseAllMarkdownScreenshotSpecs(tmpDir, { includeDirs: ['docs'] })).toThrow(
        /Duplicate screenshot id "shared-shot"/,
      );

      fs.writeFileSync(
        path.join(docsDir, 'b.md'),
        ['<!-- screenshot', 'id: second-shot', '-->', '![B](./img/a.png)'].join('\n'),
        'utf8',
      );

      expect(() => parseAllMarkdownScreenshotSpecs(tmpDir, { includeDirs: ['docs'] })).toThrow(
        /Duplicate screenshot output/,
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('loads yaml lazily and throws an actionable error when optional yaml peer is missing', async () => {
    vi.resetModules();
    const requireSpy = vi.fn(() => {
      throw new Error("Cannot find module 'yaml'");
    });
    vi.doMock('node:module', () => ({
      createRequire: () => requireSpy,
    }));

    try {
      const mod = await import('./screenshot-spec.js');
      const barrel = await import('../index.js');

      // Importing doc-tools and parsing non-YAML Markdown must not load yaml
      expect(typeof barrel.validateDocsIntegrity).toBe('function');
      expect(
        mod.parseMarkdownScreenshotSpecsFromString(
          '# Plain Guide\n\nNo screenshot blocks here.\n',
          '/repo/docs/plain.md',
        ),
      ).toEqual([]);
      expect(requireSpy).not.toHaveBeenCalled();

      // Parsing a <!-- screenshot --> block requires yaml and gives an actionable install hint
      expect(() =>
        mod.parseMarkdownScreenshotSpecsFromString(
          ['<!-- screenshot', 'id: lazy-test', '-->', '![Shot](./shot.png)'].join('\n'),
          '/repo/docs/guide.md',
        ),
      ).toThrow(/npm install -D yaml/);
      expect(requireSpy).toHaveBeenCalledWith('yaml');
    } finally {
      vi.doUnmock('node:module');
      vi.resetModules();
    }
  });
});
