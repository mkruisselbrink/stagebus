// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * `<sbus-knob>` SVG rotary encoder control for console channel and DSP processing blocks.
 *
 * Supports vertical pointer drag (with `Shift` fine-trim), mouse wheel,
 * keyboard arrows/Home, double-click default reset, inline numeric edit,
 * unipolar & bipolar arcs, and optional logarithmic scaling (for frequency parameters).
 */

import { LitElement, css, html, nothing, svg } from 'lit';
import { property, state } from 'lit/decorators.js';
import { sbusTokensCss } from '../ui/styles/tokens.css.js';

const START_DEG = -135;
const END_DEG = 135;
const SWEEP_DEG = END_DEG - START_DEG;

/** Maps a parameter value within `[min, max]` to a normalized `[0, 1]` knob position. */
export function valueToKnobNorm(
  value: number,
  min: number,
  max: number,
  logScale: boolean,
): number {
  if (max <= min) return 0;
  const clamped = Math.max(min, Math.min(max, value));
  if (logScale && min > 0) {
    return Math.log(clamped / min) / Math.log(max / min);
  }
  return (clamped - min) / (max - min);
}

/** Maps a normalized `[0, 1]` knob position back to a snapped parameter value in `[min, max]`. */
export function knobNormToValue(
  norm: number,
  min: number,
  max: number,
  step: number,
  logScale: boolean,
): number {
  const n = Math.max(0, Math.min(1, norm));
  const raw = logScale && min > 0 ? min * Math.pow(max / min, n) : min + n * (max - min);
  if (step > 0) {
    const snapped = Math.round(raw / step) * step;
    const decimals = step < 1 ? Math.min(3, String(step).split('.')[1]?.length ?? 1) : 0;
    return Number(Math.max(min, Math.min(max, snapped)).toFixed(decimals));
  }
  return Math.max(min, Math.min(max, raw));
}

function polarToCartesian(cx: number, cy: number, r: number, degFromTop: number): [number, number] {
  const rad = ((degFromTop - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const delta = endDeg - startDeg;
  if (Math.abs(delta) < 0.5) return '';
  const [sx, sy] = polarToCartesian(cx, cy, r, startDeg);
  const [ex, ey] = polarToCartesian(cx, cy, r, endDeg);
  const largeArc = Math.abs(delta) > 180 ? 1 : 0;
  const sweepFlag = delta > 0 ? 1 : 0;
  return `M ${sx.toFixed(2)} ${sy.toFixed(2)} A ${r} ${r} 0 ${largeArc} ${sweepFlag} ${ex.toFixed(2)} ${ey.toFixed(2)}`;
}

/**
 * Rotary SVG encoder custom element (`<sbus-knob>`) for console channel and DSP parameters.
 *
 * @fires knob-input - Dispatched continuously while dragging with `{ value }`.
 * @fires knob-change - Dispatched when a value change is committed with `{ value }`.
 */
export class SbusKnob extends LitElement {
  static styles = [
    sbusTokensCss,
    css`
      :host {
        display: inline-flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        user-select: none;
        touch-action: none;
        width: var(--sbus-knob-width, 56px);
      }

      .knob-hit {
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: ns-resize;
        border-radius: 50%;
        outline: none;
      }

      .knob-hit:focus-visible {
        box-shadow: 0 0 0 2px var(--sbus-knob-accent, var(--_sbus-accent-bright));
      }

      .knob-svg {
        display: block;
        width: var(--sbus-knob-size, 42px);
        height: var(--sbus-knob-size, 42px);
      }

      .knob-label {
        font-size: 9.5px;
        font-weight: 600;
        letter-spacing: 0.03em;
        text-transform: uppercase;
        color: var(--_sbus-text-muted);
        line-height: 1.1;
        text-align: center;
        white-space: nowrap;
      }

      .knob-val {
        font-family: var(--_sbus-font-mono, monospace);
        font-variant-numeric: tabular-nums;
        font-size: 10px;
        color: var(--_sbus-text-primary);
        line-height: 1.1;
        text-align: center;
        white-space: nowrap;
        cursor: text;
        border-radius: 3px;
        padding: 1px 3px;
      }

      @media (hover: hover) {
        .knob-val:hover {
          background: var(--_sbus-accent-bg);
        }
      }

      .knob-val-input {
        width: 52px;
        font-family: var(--_sbus-font-mono, monospace);
        font-size: 10px;
        text-align: center;
        background: var(--_sbus-bg-input);
        color: var(--_sbus-text-primary);
        border: 1px solid var(--sbus-knob-accent, var(--_sbus-accent-bright));
        border-radius: 3px;
        padding: 0 2px;
        outline: none;
      }
    `,
  ];

  @property({ type: String }) public label = '';
  @property({ type: Number }) public value = 0;
  @property({ type: Number }) public min = 0;
  @property({ type: Number }) public max = 100;
  @property({ type: Number }) public step = 1;
  @property({ type: Number }) public defaultValue: number | null = null;
  @property({ type: Boolean }) public bipolar = false;
  @property({ type: Boolean }) public logScale = false;
  @property({ type: String }) public displayValue = '';
  @property({ type: String }) public accent = '';

  @state() private editing = false;

  private draggingPointerId: number | null = null;
  private dragStartY = 0;
  private dragStartNorm = 0;

  private startTextEdit(): void {
    this.editing = true;
    void this.updateComplete.then(() => {
      const inp = this.renderRoot.querySelector<HTMLInputElement>('.knob-val-input');
      inp?.focus();
      inp?.select();
    });
  }

  private commitTextEdit(raw: string): void {
    this.editing = false;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(this.min, Math.min(this.max, parsed));
    this.emitValue(clamped, true);
  }

  private emitValue(next: number, commit: boolean): void {
    if (next !== this.value) {
      this.value = next;
      this.dispatchEvent(
        new CustomEvent('knob-input', { detail: { value: next }, bubbles: true, composed: true }),
      );
    }
    if (commit) {
      this.dispatchEvent(
        new CustomEvent('knob-change', { detail: { value: next }, bubbles: true, composed: true }),
      );
    }
  }

  private onPointerDown(ev: PointerEvent): void {
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    ev.preventDefault();
    const target = ev.currentTarget as HTMLElement;
    target.setPointerCapture?.(ev.pointerId);
    this.draggingPointerId = ev.pointerId;
    this.dragStartY = ev.clientY;
    this.dragStartNorm = valueToKnobNorm(this.value, this.min, this.max, this.logScale);
  }

  private onPointerMove(ev: PointerEvent): void {
    if (this.draggingPointerId !== ev.pointerId) return;
    const dy = this.dragStartY - ev.clientY;
    const sensitivity = ev.shiftKey ? 520 : 130;
    const nextNorm = Math.max(0, Math.min(1, this.dragStartNorm + dy / sensitivity));
    const nextVal = knobNormToValue(nextNorm, this.min, this.max, this.step, this.logScale);
    this.emitValue(nextVal, false);
  }

  private onPointerUp(ev: PointerEvent): void {
    if (this.draggingPointerId !== ev.pointerId) return;
    this.draggingPointerId = null;
    this.dispatchEvent(
      new CustomEvent('knob-change', {
        detail: { value: this.value },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private onWheel(ev: WheelEvent): void {
    ev.preventDefault();
    const dir = ev.deltaY < 0 ? 1 : -1;
    const norm = valueToKnobNorm(this.value, this.min, this.max, this.logScale);
    const deltaNorm = (ev.shiftKey ? 0.008 : 0.03) * dir;
    const nextVal = knobNormToValue(norm + deltaNorm, this.min, this.max, this.step, this.logScale);
    this.emitValue(nextVal, true);
  }

  private onDblClick(): void {
    if (this.defaultValue !== null) {
      this.emitValue(this.defaultValue, true);
    }
  }

  private onKeyDown(ev: KeyboardEvent): void {
    let dir = 0;
    if (ev.key === 'ArrowUp' || ev.key === 'ArrowRight') dir = 1;
    else if (ev.key === 'ArrowDown' || ev.key === 'ArrowLeft') dir = -1;
    else if (ev.key === 'Home' && this.defaultValue !== null) {
      ev.preventDefault();
      this.emitValue(this.defaultValue, true);
      return;
    }
    if (dir !== 0) {
      ev.preventDefault();
      const norm = valueToKnobNorm(this.value, this.min, this.max, this.logScale);
      const deltaNorm = (ev.shiftKey ? 0.01 : 0.04) * dir;
      const nextVal = knobNormToValue(
        norm + deltaNorm,
        this.min,
        this.max,
        this.step,
        this.logScale,
      );
      this.emitValue(nextVal, true);
    }
  }

  public render() {
    const norm = valueToKnobNorm(this.value, this.min, this.max, this.logScale);
    const angle = START_DEG + norm * SWEEP_DEG;
    const trackPath = describeArc(24, 24, 19, START_DEG, END_DEG);
    const activePath = this.bipolar
      ? describeArc(24, 24, 19, 0, angle)
      : describeArc(24, 24, 19, START_DEG, angle);
    const [ix, iy] = polarToCartesian(24, 24, 12, angle);
    const [cx, cy] = polarToCartesian(24, 24, 4, angle);
    const shownText = this.displayValue || String(this.value);
    const strokeAccent = this.accent || 'var(--_sbus-accent-bright)';
    const accentStyle = this.accent ? `--sbus-knob-accent:${this.accent}` : nothing;

    return html`
      ${this.label ? html`<span class="knob-label">${this.label}</span>` : nothing}
      <div
        class="knob-hit"
        role="slider"
        tabindex="0"
        aria-label=${this.label || 'Control'}
        aria-valuemin=${String(this.min)}
        aria-valuemax=${String(this.max)}
        aria-valuenow=${String(this.value)}
        aria-valuetext=${shownText}
        style=${accentStyle}
        @pointerdown=${this.onPointerDown}
        @pointermove=${this.onPointerMove}
        @pointerup=${this.onPointerUp}
        @pointercancel=${this.onPointerUp}
        @wheel=${this.onWheel}
        @dblclick=${this.onDblClick}
        @keydown=${this.onKeyDown}
      >
        ${svg`
          <svg class="knob-svg" viewBox="0 0 48 48" aria-hidden="true">
            <path d=${trackPath} fill="none" stroke="var(--_sbus-border-subtle)" stroke-width="3.2" stroke-linecap="round" />
            ${activePath ? svg`<path d=${activePath} fill="none" stroke=${strokeAccent} stroke-width="3.2" stroke-linecap="round" />` : ''}
            <circle cx="24" cy="24" r="14" fill="var(--_sbus-bg-header)" stroke="var(--_sbus-border-strong)" stroke-width="1.2" />
            <line x1=${cx.toFixed(1)} y1=${cy.toFixed(1)} x2=${ix.toFixed(1)} y2=${iy.toFixed(1)} stroke="var(--_sbus-text-primary)" stroke-width="2" stroke-linecap="round" />
          </svg>
        `}
      </div>
      ${
        this.editing
          ? html`
              <input
                type="number"
                class="knob-val-input"
                aria-label="${this.label || 'Control'} numeric value"
                style=${accentStyle}
                .value=${String(this.value)}
                min=${String(this.min)}
                max=${String(this.max)}
                step=${String(this.step)}
                @blur=${(e: Event) => this.commitTextEdit((e.currentTarget as HTMLInputElement).value)}
                @keydown=${(e: KeyboardEvent) => {
                  if (e.key === 'Enter') {
                    this.commitTextEdit((e.currentTarget as HTMLInputElement).value);
                  } else if (e.key === 'Escape') {
                    this.editing = false;
                  }
                }}
              />
            `
          : html`
              <span
                class="knob-val"
                title="Click to type exact value"
                @click=${() => this.startTextEdit()}
              >
                ${shownText}
              </span>
            `
      }
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sbus-knob': SbusKnob;
  }
}
