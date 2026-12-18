// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Interactive SVG acoustic profile visualizer (`<sbus-speaker-acoustics-card>`)
 * rendering `.wss-speaker.json` frequency response and horizontal/vertical polar
 * directivity plots with `--_sbus-*` design tokens and an optional `actions` slot.
 */

import type { AcousticProfileSummary, PolarSliceCurve } from '../contracts/wss-types.js';
import { LitElement, css, html, nothing, svg } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { sbusControlsCss } from '../ui/styles/controls.css.js';
import { sbusTokensCss } from '../ui/styles/tokens.css.js';

const FR_X_LEFT = 36;
const FR_WIDTH = 230;
const FR_Y_TOP = 14;
const FR_HEIGHT = 100;
const FR_TICKS: readonly { readonly hz: number; readonly label: string }[] = [
  { hz: 50, label: '50' },
  { hz: 200, label: '200' },
  { hz: 1000, label: '1k' },
  { hz: 5000, label: '5k' },
  { hz: 20000, label: '20 kHz' },
];

function freqToX(hz: number): number {
  const minLog = Math.log10(20);
  const maxLog = Math.log10(20000);
  const clamped = Math.max(20, Math.min(20000, hz));
  return FR_X_LEFT + ((Math.log10(clamped) - minLog) / (maxLog - minLog)) * FR_WIDTH;
}

/** Builds an SVG `<polyline>` `points` string for an on-axis frequency response trace. */
export function buildFrPolyline(
  frequenciesHz: readonly number[],
  magDb: readonly number[],
): string {
  const n = Math.min(frequenciesHz.length, magDb.length);
  if (n === 0) return '';
  const maxSpl = Math.max(...magDb.slice(0, n));
  const minSpl = maxSpl - 30;
  const pts: string[] = [];

  for (let i = 0; i < n; i++) {
    const x = freqToX(frequenciesHz[i]!);
    const clamped = Math.max(minSpl, Math.min(maxSpl, magDb[i]!));
    const y = FR_Y_TOP + FR_HEIGHT - ((clamped - minSpl) / 30) * FR_HEIGHT;
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

/** Builds an SVG `<polygon>` `points` string for a polar directivity slice curve. */
export function buildPolarPolygon(curve: PolarSliceCurve | undefined): string {
  if (!curve) return '';
  const n = Math.min(curve.anglesDeg.length, curve.attenuationDb.length);
  if (n === 0) return '';
  const cx = 88;
  const cy = 82;
  const maxR = 58;
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const norm = Math.max(0, Math.min(1, (curve.attenuationDb[i]! + 24) / 24));
    const r = norm * maxR;
    const rad = ((curve.anglesDeg[i]! - 90) * Math.PI) / 180;
    const x = cx + r * Math.cos(rad);
    const y = cy + r * Math.sin(rad);
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

const SYMMETRY_LABELS: Readonly<Record<string, string>> = {
  quadrant: 'H/V Symmetric',
  horizontal: 'H Symmetric',
  vertical: 'V Symmetric',
  axial: 'Axial Symmetric',
  full: 'Full 360°',
  none: 'Asymmetric',
};

function humanizeAcousticToken(token: string): string {
  const mapped = SYMMETRY_LABELS[token.toLowerCase()];
  if (mapped) return mapped;
  return token.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Displays parsed `.wss-speaker.json` acoustic specs, FR plot, and H/V polar plots. */
@customElement('sbus-speaker-acoustics-card')
export class SbusSpeakerAcousticsCard extends LitElement {
  static styles = [
    sbusTokensCss,
    sbusControlsCss,
    css`
      :host {
        display: block;
      }

      .acoustics-card {
        background: var(--_sbus-bg-card);
        border: 1px solid var(--_sbus-border-card);
        border-radius: var(--_sbus-radius-lg, 8px);
        padding: 12px;
        color: var(--_sbus-text-primary);
        box-shadow: var(--_sbus-shadow);
      }

      .acoustics-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }

      .acoustics-title-row {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }

      .acoustics-name {
        font-size: 13px;
        font-weight: 700;
        color: var(--_sbus-text-primary);
      }

      .acoustics-actions {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }

      .acoustics-metrics {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 8px;
        font-variant-numeric: tabular-nums;
      }

      .acoustics-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 10px;
        margin-top: 10px;
      }

      .plot-box {
        background: var(--_sbus-bg-panel);
        border: 1px solid var(--_sbus-border-subtle);
        border-radius: var(--_sbus-radius-md, 6px);
        padding: 8px;
      }

      .plot-title {
        font-size: 11px;
        font-weight: 600;
        color: var(--_sbus-text-muted);
        margin: 0 0 6px;
      }

      .polar-legend {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        align-items: center;
        font-size: 10.5px;
        color: var(--_sbus-text-muted);
        margin-bottom: 6px;
      }

      .legend-item {
        display: inline-flex;
        align-items: center;
        gap: 5px;
      }

      .legend-swatch {
        width: 16px;
        height: 2px;
        display: inline-block;
      }

      .legend-swatch-h {
        background: var(--_sbus-accent-bright);
      }

      .legend-swatch-v {
        border-top: 2px dashed var(--_sbus-warning);
        height: 0;
      }

      svg {
        width: auto;
        max-width: 100%;
        max-height: 210px;
        height: auto;
        display: block;
        margin: 0 auto;
      }
    `,
  ];

  @property({ attribute: false })
  public summary: AcousticProfileSummary | null = null;

  /** When true, hides the card header and metric badges (useful when embedded inside a catalog card that already displays them). */
  @property({ type: Boolean })
  public compact = false;

  protected render() {
    const s = this.summary;
    if (!s) return nothing;

    const frPoints = buildFrPolyline(s.onAxis.frequenciesHz, s.onAxis.magDb);
    const hCurve = s.horizontalPolar.find((c) => c.frequencyHz === 2000) ?? s.horizontalPolar[0];
    const vCurve = s.verticalPolar.find((c) => c.frequencyHz === 2000) ?? s.verticalPolar[0];

    return html`
      <div class="acoustics-card">
        ${
          this.compact
            ? nothing
            : html`
                <div class="acoustics-header">
                  <div class="acoustics-title-row">
                    <strong class="acoustics-name">${s.name}</strong>
                    <span class="sbus-badge">${humanizeAcousticToken(s.category)}</span>
                    <span class="sbus-badge">${humanizeAcousticToken(s.symmetry)}</span>
                  </div>
                  <div class="acoustics-actions">
                    <slot name="actions"></slot>
                  </div>
                </div>

                <div class="acoustics-metrics">
                  <span class="sbus-badge">Max SPL: ${s.maxContinuousSpl1mDb} dB</span>
                  <span class="sbus-badge">Sens: ${s.sensitivity1W1mDbSpl} dB</span>
                  <span class="sbus-badge">
                    Coverage: ${s.nominalDispersionDeg.horizontal}° ×
                    ${s.nominalDispersionDeg.vertical}°
                  </span>
                  <span class="sbus-badge">${s.passbandHz.low3dB}–${s.passbandHz.high3dB} Hz</span>
                </div>
              `
        }

        <div class="acoustics-grid" style=${this.compact ? 'margin-top:0' : ''}>
          <div class="plot-box">
            <p class="plot-title">On-Axis Frequency Response (20 Hz – 20 kHz, normalized dB)</p>
            <svg viewBox="0 0 280 140" role="img" aria-label="On-axis frequency response plot">
              ${svg`
                <rect x="${FR_X_LEFT}" y="${FR_Y_TOP}" width="${FR_WIDTH}" height="${FR_HEIGHT}" fill="none" stroke="currentColor" stroke-opacity="0.22" />
                <line x1="${FR_X_LEFT}" y1="${FR_Y_TOP + FR_HEIGHT / 2}" x2="${FR_X_LEFT + FR_WIDTH}" y2="${FR_Y_TOP + FR_HEIGHT / 2}" stroke="currentColor" stroke-opacity="0.16" stroke-dasharray="3 3" />
                <text x="${FR_X_LEFT - 4}" y="${FR_Y_TOP + 3}" text-anchor="end" font-size="8" fill="currentColor" fill-opacity="0.72">0 dB</text>
                <text x="${FR_X_LEFT - 4}" y="${FR_Y_TOP + FR_HEIGHT / 2 + 3}" text-anchor="end" font-size="8" fill="currentColor" fill-opacity="0.72">-15</text>
                <text x="${FR_X_LEFT - 4}" y="${FR_Y_TOP + FR_HEIGHT + 2}" text-anchor="end" font-size="8" fill="currentColor" fill-opacity="0.72">-30</text>
                ${FR_TICKS.map((t, idx) => {
                  const x = freqToX(t.hz);
                  const anchor = idx === FR_TICKS.length - 1 ? 'end' : 'middle';
                  return svg`
                    <line x1="${x.toFixed(1)}" y1="${FR_Y_TOP}" x2="${x.toFixed(1)}" y2="${FR_Y_TOP + FR_HEIGHT}" stroke="currentColor" stroke-opacity="0.11" />
                    <text x="${x.toFixed(1)}" y="${FR_Y_TOP + FR_HEIGHT + 13}" text-anchor="${anchor}" font-size="8" fill="currentColor" fill-opacity="0.72">${t.label}</text>
                  `;
                })}
                ${frPoints ? svg`<polyline points="${frPoints}" fill="none" stroke="var(--_sbus-accent-bright)" stroke-width="2" />` : ''}
              `}
            </svg>
          </div>
          <div class="plot-box">
            <p class="plot-title">
              Polar Directivity (${hCurve ? `${hCurve.frequencyHz} Hz` : '2 kHz'})
            </p>
            <div class="polar-legend">
              <span class="legend-item">
                <span class="legend-swatch legend-swatch-h" aria-hidden="true"></span>
                Horizontal (solid)
              </span>
              <span class="legend-item">
                <span class="legend-swatch legend-swatch-v" aria-hidden="true"></span>
                Vertical (dashed)
              </span>
            </div>
            <svg
              viewBox="0 0 176 164"
              role="img"
              aria-label="Horizontal and vertical polar directivity plot"
            >
              ${svg`
                <circle cx="88" cy="82" r="58" fill="none" stroke="currentColor" stroke-opacity="0.22" />
                <circle cx="88" cy="82" r="29" fill="none" stroke="currentColor" stroke-opacity="0.16" stroke-dasharray="2 2" />
                <line x1="88" y1="24" x2="88" y2="140" stroke="currentColor" stroke-opacity="0.15" />
                <line x1="30" y1="82" x2="146" y2="82" stroke="currentColor" stroke-opacity="0.15" />
                <text x="88" y="16" text-anchor="middle" font-size="8" fill="currentColor" fill-opacity="0.72">0°</text>
                <text x="152" y="85" text-anchor="start" font-size="8" fill="currentColor" fill-opacity="0.72">90°</text>
                <text x="88" y="154" text-anchor="middle" font-size="8" fill="currentColor" fill-opacity="0.72">180°</text>
                <text x="24" y="85" text-anchor="end" font-size="8" fill="currentColor" fill-opacity="0.72">-90°</text>
                <text x="111" y="108" text-anchor="start" font-size="7" fill="currentColor" fill-opacity="0.65">-12 dB</text>
                ${hCurve ? svg`<polygon points="${buildPolarPolygon(hCurve)}" fill="var(--_sbus-accent-bright)" fill-opacity="0.18" stroke="var(--_sbus-accent-bright)" stroke-width="1.8" />` : ''}
                ${vCurve ? svg`<polygon points="${buildPolarPolygon(vCurve)}" fill="none" stroke="var(--_sbus-warning)" stroke-width="1.6" stroke-dasharray="4 3" />` : ''}
              `}
            </svg>
          </div>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sbus-speaker-acoustics-card': SbusSpeakerAcousticsCard;
  }
}
