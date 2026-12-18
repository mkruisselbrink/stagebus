// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared decorative SVG iconography (`aria-hidden="true"`, `currentColor` strokes)
 * for `stagebus/ui` application headers and toolbars.
 */

import { svg, type SVGTemplateResult } from 'lit';

/** Renders a compact downward chevron icon for dropdown and popover triggers. */
export function renderChevronDownSvg(): SVGTemplateResult {
  return svg`<svg width="10" height="6" viewBox="0 0 10 6" fill="none" aria-hidden="true" focusable="false">
    <path d="M1.5 1.25L5 4.75L8.5 1.25" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
  </svg>`;
}

/** Renders a curved-arrow undo icon. */
export function renderUndoIconSvg(): SVGTemplateResult {
  return svg`<svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
    <path d="M6 3.5L2.5 7L6 10.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M3 7H10C12.2 7 13.75 8.55 13.75 10.6C13.75 12.1 12.8 13.2 11.4 13.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
  </svg>`;
}

/** Renders a curved-arrow redo icon. */
export function renderRedoIconSvg(): SVGTemplateResult {
  return svg`<svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
    <path d="M10 3.5L13.5 7L10 10.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M13 7H6C3.8 7 2.25 8.55 2.25 10.6C2.25 12.1 3.2 13.2 4.6 13.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
  </svg>`;
}

/** Renders a solid play triangle icon. */
export function renderPlayIconSvg(): SVGTemplateResult {
  return svg`<svg width="11" height="11" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true" focusable="false">
    <path d="M2.5 1.8L10 6L2.5 10.2V1.8Z" />
  </svg>`;
}

/** Renders a dual-bar pause icon. */
export function renderPauseIconSvg(): SVGTemplateResult {
  return svg`<svg width="11" height="11" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true" focusable="false">
    <rect x="2.2" y="2" width="2.7" height="8" rx="0.7" />
    <rect x="7.1" y="2" width="2.7" height="8" rx="0.7" />
  </svg>`;
}

/** Renders a rounded square stop icon. */
export function renderStopSquareIconSvg(): SVGTemplateResult {
  return svg`<svg width="10" height="10" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true" focusable="false">
    <rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1.2" />
  </svg>`;
}

/** Renders a three-track horizontal faders/sliders icon. */
export function renderSlidersIconSvg(): SVGTemplateResult {
  return svg`<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
    <line x1="2" y1="4" x2="14" y2="4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
    <circle cx="6" cy="4" r="1.8" fill="currentColor" />
    <line x1="2" y1="8" x2="14" y2="8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
    <circle cx="11" cy="8" r="1.8" fill="currentColor" />
    <line x1="2" y1="12" x2="14" y2="12" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
    <circle cx="7.5" cy="12" r="1.8" fill="currentColor" />
  </svg>`;
}

/** Renders a front-panel audio interface icon. */
export function renderAudioInterfaceIconSvg(): SVGTemplateResult {
  return svg`<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
    <rect x="1.5" y="4" width="13" height="8" rx="1.8" stroke="currentColor" stroke-width="1.4" />
    <circle cx="5" cy="8" r="1.3" fill="currentColor" />
    <circle cx="8.5" cy="8" r="1.3" fill="currentColor" />
    <line x1="11.5" y1="6.8" x2="12.8" y2="6.8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
    <line x1="11.5" y1="9.2" x2="12.8" y2="9.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
  </svg>`;
}

/** Renders a single-cycle sine wave icon for signal generator controls. */
export function renderSineWaveIconSvg(): SVGTemplateResult {
  return svg`<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
    <path d="M1.5 8C3.2 3, 5.8 3, 8 8C10.2 13, 12.8 13, 14.5 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
  </svg>`;
}

/** Renders a circular question-mark help icon. */
export function renderHelpQuestionSvg(): SVGTemplateResult {
  return svg`<svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
    <circle cx="8" cy="8" r="6.5" stroke="currentColor" stroke-width="1.4" />
    <path d="M6.3 6.2C6.5 5.1 7.4 4.6 8.3 4.7C9.2 4.8 9.9 5.5 9.8 6.4C9.7 7.3 8.6 7.6 8.1 8.3C7.95 8.5 7.9 8.8 7.9 9.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
    <circle cx="8" cy="11.5" r="0.85" fill="currentColor" />
  </svg>`;
}
