// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import '../../define/sbus-help-modal.js';
import { SbusHelpModal, renderGithubMarkSvg, resolveHelpCommitLink } from './sbus-help-modal.js';

describe('sbus-help-modal', () => {
  it('registers SbusHelpModal with repo-agnostic defaults and required styles', () => {
    const modal = new SbusHelpModal();
    expect(modal.open).toBe(false);
    expect(modal.repoUrl).toBe('');
    expect(modal.footerNote).toBe('');
    expect(modal.dialogTestId).toBe('help-modal');

    const stylesText = SbusHelpModal.styles.map((s) => s.toString()).join('\n');
    expect(stylesText).toContain('.resource-card');
    expect(stylesText).toContain('.shortcut-table');
    expect(stylesText).toContain('.commit-link');
    expect(stylesText).toContain('focus-visible');

    const svgTpl = renderGithubMarkSvg();
    expect(svgTpl.strings.join('')).toContain('aria-hidden="true"');
  });

  it('resolves deployed hexadecimal git commit SHAs against the supplied repoUrl and omits empty/invalid values', () => {
    const repoUrl = 'https://github.com/mkruisselbrink/WebSoundMeter';
    expect(resolveHelpCommitLink(undefined, repoUrl)).toBeNull();
    expect(resolveHelpCommitLink('', repoUrl)).toBeNull();
    expect(resolveHelpCommitLink('   ', repoUrl)).toBeNull();
    expect(resolveHelpCommitLink('not-a-sha!', repoUrl)).toBeNull();
    expect(resolveHelpCommitLink('123456', repoUrl)).toBeNull();

    const fullSha = 'DF48C8B1A2B3C4D5E6F708192A3B4C5D6E7F8091';
    expect(resolveHelpCommitLink(fullSha, undefined)).toBeNull();
    expect(resolveHelpCommitLink(fullSha, '')).toBeNull();
    expect(resolveHelpCommitLink(fullSha, '   ')).toBeNull();

    const resolved = resolveHelpCommitLink(fullSha, `${repoUrl}/`);
    expect(resolved).toEqual({
      sha: fullSha.toLowerCase(),
      shortSha: 'df48c8b1',
      href: `${repoUrl}/commit/${fullSha.toLowerCase()}`,
    });
  });
});
