// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
  renderAudioInterfaceIconSvg,
  renderChevronDownSvg,
  renderHelpQuestionSvg,
  renderPauseIconSvg,
  renderPlayIconSvg,
  renderRedoIconSvg,
  renderSineWaveIconSvg,
  renderSlidersIconSvg,
  renderStopSquareIconSvg,
  renderUndoIconSvg,
} from './sbus-icons.js';

describe('sbus-icons SVG templates', () => {
  it('marks all 10 generic decorative icons aria-hidden="true"', () => {
    const all = [
      renderChevronDownSvg(),
      renderUndoIconSvg(),
      renderRedoIconSvg(),
      renderPlayIconSvg(),
      renderPauseIconSvg(),
      renderStopSquareIconSvg(),
      renderSlidersIconSvg(),
      renderAudioInterfaceIconSvg(),
      renderSineWaveIconSvg(),
      renderHelpQuestionSvg(),
    ];

    for (const tpl of all) {
      const joined = tpl.strings.join('');
      expect(joined).toContain('aria-hidden="true"');
      expect(joined).toContain('<svg');
    }
  });
});
