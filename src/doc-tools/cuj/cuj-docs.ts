// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Declarative Critical User Journey (CUJ) documentation contract, 1:1 Markdown
 * generator (`README.md` index + per-domain `<slug>.md` guides), declared-shot
 * collector, and zero-drift verifier shared across SoundTools apps.
 */

import fs from 'node:fs';
import path from 'node:path';

/** Single Retina screenshot captured by a CUJ runner. */
export interface CujShotDoc {
  /** Base filename without `.png`, matching `snap(name)` / `snapFull(name)` in the runner. */
  readonly shot: string;
  /** Human-readable caption / alt text rendered in Markdown. */
  readonly caption: string;
}

/** Declarative specification for one Critical User Journey. */
export interface CujJourneyDoc {
  /** Stable journey identifier (e.g. `'CUJ-1'`). */
  readonly id: string;
  /** Human-readable journey title. */
  readonly title: string;
  /** App routes, views, or panels exercised by this journey. */
  readonly routes: string;
  /** Ordered user-facing steps verified by the Playwright assertions. */
  readonly steps: readonly string[];
  /** Screenshots captured by this journey in execution order. */
  readonly shots: readonly CujShotDoc[];
}

/** Domain-grouped CUJ suite mapping 1:1 between `docs/scripts/cuj-<slug>.ts` and `docs/cujs/<slug>.md`. */
export interface CujDomainSuiteDoc {
  /** Functional domain slug shared by the TS runner and generated `<slug>.md` guide. */
  readonly slug: string;
  /** Domain guide heading. */
  readonly title: string;
  /** Short 1–2 sentence overview of what this domain suite verifies. */
  readonly summary: string;
  /** Relative path to the executing TypeScript script from the repo root. */
  readonly scriptPath: string;
  /** Ordered journeys implemented in this domain runner. */
  readonly journeys: readonly CujJourneyDoc[];
}

/** Options customizing rendered CUJ Markdown guides for a specific application. */
export interface RenderCujDocsOptions {
  /** Application display name (e.g. `'StageManifest'`, `'WebSoundMeter'`). */
  readonly appName: string;
  /** Shell command to regenerate screenshots and guides (default `'npm run build && npm run docs:cujs'`). */
  readonly runCommand?: string;
  /** Shell command to re-render only Markdown guides without Playwright (default `'npm run docs:cujs:render'`). */
  readonly renderCommand?: string;
  /** Relative images directory from `docs/cujs/` (default `'images'`). */
  readonly imagesRelDir?: string;
  /** Relative path prefix from `docs/cujs/` back to repo root for script links (default `'../..'`). */
  readonly repoRootRelPrefix?: string;
  /** Optional callout summarizing non-visual unit/integration test coverage. */
  readonly nonVisualCoverageNote?: string;
}

const DEFAULT_RUN_COMMAND = 'npm run build && npm run docs:cujs';
const DEFAULT_RENDER_COMMAND = 'npm run docs:cujs:render';

function generatedHeader(renderCommand: string): string {
  return `<!-- Generated from co-located CUJ specs in docs/scripts/ via \`${renderCommand}\`. Do not edit by hand. -->`;
}

/** Returns the set of all declared shot basenames (without `.png`) across `suites`. */
export function collectDeclaredCujShots(suites: readonly CujDomainSuiteDoc[]): Set<string> {
  const shots = new Set<string>();
  for (const suite of suites) {
    for (const j of suite.journeys) {
      for (const s of j.shots) {
        shots.add(s.shot.endsWith('.png') ? s.shot.slice(0, -4) : s.shot);
      }
    }
  }
  return shots;
}

/** Renders a single domain CUJ guide (`docs/cujs/<slug>.md`). */
export function renderCujSuiteMarkdown(
  suite: CujDomainSuiteDoc,
  options: Pick<RenderCujDocsOptions, 'renderCommand' | 'imagesRelDir' | 'repoRootRelPrefix'> = {},
): string {
  const renderCommand = options.renderCommand ?? DEFAULT_RENDER_COMMAND;
  const imagesRelDir = (options.imagesRelDir ?? 'images').replace(/\/+$/, '');
  const rootPrefix = (options.repoRootRelPrefix ?? '../..').replace(/\/+$/, '');
  const totalShots = suite.journeys.reduce((acc, j) => acc + j.shots.length, 0);

  const lines: string[] = [
    generatedHeader(renderCommand),
    '',
    `# ${suite.title}`,
    '',
    suite.summary,
    '',
    '- **Back to index:** [CUJ Index](README.md)',
    `- **Executable spec:** [\`${suite.scriptPath}\`](${rootPrefix}/${suite.scriptPath})`,
    `- **Coverage:** ${suite.journeys.length} ${suite.journeys.length === 1 ? 'journey' : 'journeys'} · ${totalShots} Retina ${totalShots === 1 ? 'screenshot' : 'screenshots'}`,
    '',
  ];

  for (const j of suite.journeys) {
    lines.push('---', '', `## ${j.id} — ${j.title} (${j.routes})`, '');
    j.steps.forEach((step, idx) => {
      lines.push(`${idx + 1}. ${step}`);
    });
    if (j.shots.length > 0) {
      lines.push('');
      for (const s of j.shots) {
        const file = s.shot.endsWith('.png') ? s.shot : `${s.shot}.png`;
        lines.push(`![${s.caption}](${imagesRelDir}/${file})`, '');
      }
    }
  }

  return `${lines.join('\n').trimEnd()}\n`;
}

/** Renders the top-level `docs/cujs/README.md` index linking all domain guides and scripts 1:1. */
export function renderCujIndexMarkdown(
  suites: readonly CujDomainSuiteDoc[],
  options: RenderCujDocsOptions,
): string {
  const runCommand = options.runCommand ?? DEFAULT_RUN_COMMAND;
  const renderCommand = options.renderCommand ?? DEFAULT_RENDER_COMMAND;
  const imagesRelDir = (options.imagesRelDir ?? 'images').replace(/\/+$/, '');
  const rootPrefix = (options.repoRootRelPrefix ?? '../..').replace(/\/+$/, '');

  const totalJourneys = suites.reduce((acc, s) => acc + s.journeys.length, 0);
  const totalShots = suites.reduce(
    (acc, s) => acc + s.journeys.reduce((sum, j) => sum + j.shots.length, 0),
    0,
  );
  const firstId = suites[0]?.journeys[0]?.id ?? 'CUJ-1';
  const lastSuite = suites[suites.length - 1];
  const lastId = lastSuite?.journeys[lastSuite.journeys.length - 1]?.id ?? firstId;

  const lines: string[] = [
    generatedHeader(renderCommand),
    '',
    `# ${options.appName} Critical User Journeys (${firstId} – ${lastId})`,
    '',
    `Reproducible end-to-end **mutating** verification and visual walkthrough of all **${totalJourneys}** Critical User Journeys (**${totalShots}** Retina screenshots). Each domain guide below is generated directly from its co-located Playwright runner in \`docs/scripts/\` so descriptions, shot lists, and assertions stay 1:1 synchronized.`,
    '',
    `Regenerate all Retina screenshots and Markdown guides locally at any time (\`docs/cujs/${imagesRelDir}/\` is gitignored):`,
    '',
    '```bash',
    runCommand,
    '```',
    '',
    'To re-render only the Markdown guides after editing journey prose (without launching Playwright):',
    '',
    '```bash',
    renderCommand,
    '```',
    '',
    '## Domain Suites (1:1 Guide ↔ Script Map)',
    '',
    '| Domain Guide | Journeys | Screenshots | Executable Script |',
    '| --- | --- | ---: | --- |',
  ];

  for (const s of suites) {
    const ids =
      s.journeys.length === 1
        ? s.journeys[0]!.id
        : `${s.journeys[0]!.id} – ${s.journeys[s.journeys.length - 1]!.id}`;
    const shots = s.journeys.reduce((sum, j) => sum + j.shots.length, 0);
    lines.push(
      `| [${s.title}](${s.slug}.md) | ${ids} | ${shots} | [\`${s.scriptPath}\`](${rootPrefix}/${s.scriptPath}) |`,
    );
  }

  lines.push('', '## Journey Directory', '');

  for (const s of suites) {
    lines.push(`### [${s.title}](${s.slug}.md)`, '');
    for (const j of s.journeys) {
      lines.push(
        `- **${j.id}** — ${j.title} (${j.routes}) · ${j.shots.length} ${j.shots.length === 1 ? 'shot' : 'shots'}`,
      );
    }
    lines.push('');
  }

  if (options.nonVisualCoverageNote) {
    lines.push(`> **Non-Visual Automated Coverage:** ${options.nonVisualCoverageNote}`, '');
  }

  return `${lines.join('\n').trimEnd()}\n`;
}

/** Writes `README.md` and every `<slug>.md` guide into `docsDir`. */
export function writeCujDocs(
  suites: readonly CujDomainSuiteDoc[],
  docsDir: string,
  options: RenderCujDocsOptions,
): void {
  fs.mkdirSync(docsDir, { recursive: true });
  fs.writeFileSync(
    path.join(docsDir, 'README.md'),
    renderCujIndexMarkdown(suites, options),
    'utf8',
  );
  for (const suite of suites) {
    fs.writeFileSync(
      path.join(docsDir, `${suite.slug}.md`),
      renderCujSuiteMarkdown(suite, options),
      'utf8',
    );
  }
}

/**
 * Verifies that `README.md` and every `<slug>.md` in `docsDir` match the rendered
 * output of `suites` (returning human-readable drift messages; empty array when in sync).
 */
export function verifyCujDocsInSync(
  suites: readonly CujDomainSuiteDoc[],
  docsDir: string,
  options: RenderCujDocsOptions,
): string[] {
  const drift: string[] = [];
  const checkFile = (filename: string, expected: string): void => {
    const abs = path.join(docsDir, filename);
    if (!fs.existsSync(abs)) {
      drift.push(`Missing generated CUJ guide: ${filename}`);
      return;
    }
    const actual = fs.readFileSync(abs, 'utf8');
    if (actual !== expected) {
      drift.push(
        `CUJ guide "${filename}" is out of sync with co-located specs — run \`${options.renderCommand ?? DEFAULT_RENDER_COMMAND}\`.`,
      );
    }
  };
  checkFile('README.md', renderCujIndexMarkdown(suites, options));
  for (const suite of suites) {
    checkFile(`${suite.slug}.md`, renderCujSuiteMarkdown(suite, options));
  }
  return drift;
}
