// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared DSP chain inspector editor for gain, delay, polarity, mute, crossovers,
 * and parametric EQ bands across `stagebus/audio-ui` host applications.
 */

import type { BiquadFilterType } from '../dsp/biquad.js';
import type { CrossoverTopology } from '../dsp/crossovers.js';
import type { ParametricEqBand, SourceDspConfig, SourceDspConfigPatch } from '../dsp/dsp-chain.js';
import { LitElement, html, nothing } from 'lit';
import { property } from 'lit/decorators.js';
import { numVal } from '../ui/inspector/field-primitives.js';
import { sbusControlsCss } from '../ui/styles/controls.css.js';
import { sbusPanelsCss } from '../ui/styles/panels.css.js';
import { sbusTokensCss } from '../ui/styles/tokens.css.js';

/** Available high-pass and low-pass crossover topology options for the DSP chain editor. */
export const CROSSOVER_TOPOLOGY_OPTIONS: ReadonlyArray<{
  readonly value: CrossoverTopology;
  readonly label: string;
}> = [
  { value: 'off', label: 'Off (Bypass)' },
  { value: 'butterworth-12', label: 'BW 12 dB/oct' },
  { value: 'butterworth-18', label: 'BW 18 dB/oct' },
  { value: 'butterworth-24', label: 'BW 24 dB/oct' },
  { value: 'butterworth-48', label: 'BW 48 dB/oct' },
  { value: 'linkwitz-riley-12', label: 'LR 12 dB/oct' },
  { value: 'linkwitz-riley-24', label: 'LR 24 dB/oct' },
  { value: 'linkwitz-riley-48', label: 'LR 48 dB/oct' },
];

/** Available biquad filter types for parametric EQ bands. */
export const EQ_FILTER_TYPE_OPTIONS: ReadonlyArray<{
  readonly value: BiquadFilterType;
  readonly label: string;
}> = [
  { value: 'peaking', label: 'Peaking (Bell)' },
  { value: 'lowshelf', label: 'Low Shelf' },
  { value: 'highshelf', label: 'High Shelf' },
  { value: 'highpass', label: 'High-Pass (Q)' },
  { value: 'lowpass', label: 'Low-Pass (Q)' },
  { value: 'notch', label: 'Notch' },
  { value: 'bandpass', label: 'Band-Pass' },
  { value: 'allpass', label: 'All-Pass (Phase)' },
];

/** Optional `data-testid` overrides for controls rendered inside `SbusDspChainEditor`. */
export interface DspChainEditorTestIds {
  readonly gainDb?: string;
  readonly delayMs?: string;
  readonly invertPolarity?: string;
  readonly muted?: string;
  readonly hpfTopology?: string;
  readonly hpfFrequency?: string;
  readonly lpfTopology?: string;
  readonly lpfFrequency?: string;
  readonly addEqBand?: string;
  readonly eqBandCardPrefix?: string;
}

/** Event detail emitted by `<sbus-dsp-chain-editor>` when top-level DSP parameters change. */
export interface DspPatchEventDetail {
  readonly entityId: string;
  readonly patch: SourceDspConfigPatch;
  readonly transactionKey?: string;
}

/** Event detail emitted by `<sbus-dsp-chain-editor>` when a parametric EQ band changes. */
export interface EqBandPatchEventDetail {
  readonly entityId: string;
  readonly bandIndex: number;
  readonly bandId: string;
  readonly patch: Partial<ParametricEqBand>;
  readonly transactionKey?: string;
}

/** Event detail emitted by `<sbus-dsp-chain-editor>` when adding an EQ band is requested. */
export interface EqBandAddEventDetail {
  readonly entityId: string;
}

/** Event detail emitted by `<sbus-dsp-chain-editor>` when removing an EQ band is requested. */
export interface EqBandRemoveEventDetail {
  readonly entityId: string;
  readonly bandIndex: number;
  readonly bandId: string;
}

/**
 * Standalone Lit custom element (`<sbus-dsp-chain-editor>`) rendering gain, delay,
 * polarity, mute, crossover, and parametric EQ controls for a DSP chain.
 *
 * @fires dsp-patch - Dispatched when gain, delay, polarity, mute, or crossover settings change.
 * @fires eq-band-patch - Dispatched when an existing parametric EQ band changes.
 * @fires eq-band-add - Dispatched when the user clicks to add a parametric EQ band.
 * @fires eq-band-remove - Dispatched when the user clicks to remove a parametric EQ band.
 */
export class SbusDspChainEditor extends LitElement {
  static styles = [sbusTokensCss, sbusControlsCss, sbusPanelsCss];

  @property({ type: String, attribute: 'entity-id' })
  public entityId = '';

  @property({ attribute: false })
  public dsp: SourceDspConfig | null = null;

  @property({ type: Number, attribute: 'max-eq-bands' })
  public maxEqBands = 8;

  @property({ type: Boolean, attribute: 'allow-negative-delay' })
  public allowNegativeDelay = false;

  @property({ type: String, attribute: 'mute-label' })
  public muteLabel = 'Mute';

  @property({ type: String, attribute: 'tip-text' })
  public tipText = '';

  @property({ type: Boolean, attribute: 'can-add-eq-band' })
  public canAddEqBand = true;

  @property({ type: Boolean, attribute: 'can-remove-eq-band' })
  public canRemoveEqBand = true;

  @property({ attribute: false })
  public testIds: DspChainEditorTestIds = {};

  private emitDspPatch(patch: SourceDspConfigPatch, transactionKey?: string): void {
    const detail: DspPatchEventDetail =
      transactionKey !== undefined
        ? { entityId: this.entityId, patch, transactionKey }
        : { entityId: this.entityId, patch };
    this.dispatchEvent(
      new CustomEvent<DspPatchEventDetail>('dsp-patch', {
        detail,
        bubbles: true,
        composed: true,
      }),
    );
  }

  private emitEqBandPatch(
    bandIndex: number,
    bandId: string,
    patch: Partial<ParametricEqBand>,
    transactionKey?: string,
  ): void {
    const detail: EqBandPatchEventDetail =
      transactionKey !== undefined
        ? { entityId: this.entityId, bandIndex, bandId, patch, transactionKey }
        : { entityId: this.entityId, bandIndex, bandId, patch };
    this.dispatchEvent(
      new CustomEvent<EqBandPatchEventDetail>('eq-band-patch', {
        detail,
        bubbles: true,
        composed: true,
      }),
    );
  }

  private emitEqBandAdd(): void {
    this.dispatchEvent(
      new CustomEvent<EqBandAddEventDetail>('eq-band-add', {
        detail: { entityId: this.entityId },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private emitEqBandRemove(bandIndex: number, bandId: string): void {
    this.dispatchEvent(
      new CustomEvent<EqBandRemoveEventDetail>('eq-band-remove', {
        detail: { entityId: this.entityId, bandIndex, bandId },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private renderCrossoverRow(dsp: SourceDspConfig, which: 'highPass' | 'lowPass') {
    const isHpf = which === 'highPass';
    const label = isHpf ? 'HPF' : 'LPF';
    const slug = isHpf ? 'hpf' : 'lpf';
    const minHz = isHpf ? 15 : 20;
    const xover = dsp[which];
    const topologyTestId =
      (isHpf ? this.testIds?.hpfTopology : this.testIds?.lpfTopology) ?? `sbus-${slug}-topology`;
    const freqTestId =
      (isHpf ? this.testIds?.hpfFrequency : this.testIds?.lpfFrequency) ?? `sbus-${slug}-freq`;

    return html`
      <div class="sbus-xy-grid" style=${isHpf ? 'margin-bottom:6px' : nothing}>
        <label class="sbus-mini-field">
          <span>${label} Slope</span>
          <select
            name="dsp-${slug}-topology-${this.entityId}"
            aria-label="${label} Topology"
            data-testid=${topologyTestId}
            .value=${xover.topology}
            @change=${(ev: Event) =>
              this.emitDspPatch({
                [which]: {
                  ...xover,
                  topology: (ev.target as HTMLSelectElement).value as CrossoverTopology,
                },
              })}
          >
            ${CROSSOVER_TOPOLOGY_OPTIONS.map(
              (o) => html`
                <option value=${o.value} ?selected=${o.value === xover.topology}>${o.label}</option>
              `,
            )}
          </select>
        </label>
        <label class="sbus-mini-field">
          <span>${label} Freq (Hz)</span>
          <input
            type="number"
            name="dsp-${slug}-freq-${this.entityId}"
            min=${String(minHz)}
            max="20000"
            step="5"
            aria-label="${label} Frequency (Hz)"
            data-testid=${freqTestId}
            ?disabled=${xover.topology === 'off'}
            .value=${String(xover.frequencyHz)}
            @input=${(ev: Event) =>
              this.emitDspPatch(
                {
                  [which]: {
                    ...xover,
                    frequencyHz: Math.max(minHz, numVal(ev, xover.frequencyHz)),
                  },
                },
                `dsp-${slug}-${this.entityId}`,
              )}
          />
        </label>
      </div>
    `;
  }

  protected render() {
    const dsp = this.dsp;
    if (!dsp) return nothing;

    const entityId = this.entityId;
    const testIds = this.testIds;
    const maxBands = this.maxEqBands;
    const minDelay = this.allowNegativeDelay ? undefined : 0;
    const muteLabel = this.muteLabel || 'Mute';

    return html`
      <div class="sbus-form-section">
        <div class="sbus-form-section-title">Gain, Delay & Polarity</div>
        <div class="sbus-xy-grid">
          <label class="sbus-mini-field">
            <span>Gain (dB)</span>
            <input
              type="number"
              name="dsp-gain-${entityId}"
              step="0.5"
              aria-label="Gain (dB)"
              data-testid=${testIds?.gainDb ?? 'sbus-dsp-gain'}
              .value=${String(dsp.gainDb)}
              @input=${(ev: Event) =>
                this.emitDspPatch({ gainDb: numVal(ev, dsp.gainDb) }, `dsp-gain-${entityId}`)}
            />
          </label>
          <label class="sbus-mini-field">
            <span>Delay (ms)</span>
            <input
              type="number"
              name="dsp-delay-${entityId}"
              step="0.1"
              min=${minDelay !== undefined ? String(minDelay) : nothing}
              aria-label="Delay (ms)"
              data-testid=${testIds?.delayMs ?? 'sbus-dsp-delay'}
              .value=${String(Number(dsp.delayMs.toFixed(2)))}
              @input=${(ev: Event) => {
                const raw = numVal(ev, dsp.delayMs);
                const clamped = minDelay !== undefined ? Math.max(minDelay, raw) : raw;
                this.emitDspPatch({ delayMs: clamped }, `dsp-dly-${entityId}`);
              }}
            />
          </label>
        </div>

        <div class="sbus-check-row">
          <label class="sbus-check-label">
            <input
              type="checkbox"
              name="dsp-polarity-${entityId}"
              aria-label="Invert Polarity"
              data-testid=${testIds?.invertPolarity ?? 'sbus-dsp-polarity'}
              .checked=${dsp.invertPolarity}
              @change=${(ev: Event) =>
                this.emitDspPatch({
                  invertPolarity: (ev.target as HTMLInputElement).checked,
                })}
            />
            Invert Polarity (Ø 180°)
          </label>
          <label class="sbus-check-label">
            <input
              type="checkbox"
              name="dsp-muted-${entityId}"
              aria-label=${muteLabel}
              data-testid=${testIds?.muted ?? 'sbus-dsp-muted'}
              .checked=${dsp.muted}
              @change=${(ev: Event) =>
                this.emitDspPatch({
                  muted: (ev.target as HTMLInputElement).checked,
                })}
            />
            ${muteLabel}
          </label>
        </div>
      </div>

      <div class="sbus-form-section">
        <div class="sbus-form-section-title">High-Pass & Low-Pass Crossovers</div>
        ${this.renderCrossoverRow(dsp, 'highPass')} ${this.renderCrossoverRow(dsp, 'lowPass')}
      </div>

      <div class="sbus-form-section">
        <div class="sbus-form-section-title">
          <span
            >Parametric EQ (${dsp.eqBands.length}${this.canAddEqBand ? `/${maxBands}` : ''})</span
          >
          ${
            this.canAddEqBand
              ? html`
                  <button
                    type="button"
                    class="sbus-btn sbus-btn-xs"
                    data-testid=${testIds?.addEqBand ?? 'btn-add-eq-band'}
                    ?disabled=${dsp.eqBands.length >= maxBands}
                    @click=${() => this.emitEqBandAdd()}
                  >
                    + Add Band
                  </button>
                `
              : nothing
          }
        </div>

        ${this.tipText ? html`<div class="sbus-eq-tip">${this.tipText}</div>` : nothing}
        ${dsp.eqBands.map(
          (band, idx) => html`
            <div
              class="sbus-eq-card"
              data-testid="${testIds?.eqBandCardPrefix ?? 'eq-band-'}${idx}"
            >
              <div class="sbus-eq-card-top">
                <label class="sbus-check-label">
                  <input
                    type="checkbox"
                    name="eq-enabled-${entityId}-${idx}"
                    aria-label="Enable EQ Band ${idx + 1}"
                    .checked=${band.enabled}
                    @change=${(ev: Event) =>
                      this.emitEqBandPatch(idx, band.id, {
                        enabled: (ev.target as HTMLInputElement).checked,
                      })}
                  />
                  #${idx + 1}
                </label>
                <select
                  name="eq-type-${entityId}-${idx}"
                  aria-label="EQ Band ${idx + 1} Type"
                  .value=${band.type}
                  @change=${(ev: Event) =>
                    this.emitEqBandPatch(idx, band.id, {
                      type: (ev.target as HTMLSelectElement).value as BiquadFilterType,
                    })}
                >
                  ${EQ_FILTER_TYPE_OPTIONS.map(
                    (t) => html`
                      <option value=${t.value} ?selected=${t.value === band.type}>
                        ${t.label}
                      </option>
                    `,
                  )}
                </select>
                ${
                  this.canRemoveEqBand
                    ? html`
                        <button
                          type="button"
                          class="sbus-btn sbus-btn-xs sbus-btn-danger"
                          aria-label="Remove EQ Band ${idx + 1}"
                          @click=${() => this.emitEqBandRemove(idx, band.id)}
                        >
                          ×
                        </button>
                      `
                    : nothing
                }
              </div>
              <div class="sbus-xyz-grid">
                <label class="sbus-mini-field">
                  <span>Freq (Hz)</span>
                  <input
                    type="number"
                    name="eq-freq-${entityId}-${idx}"
                    min="20"
                    max="20000"
                    step="10"
                    aria-label="EQ Band ${idx + 1} Frequency (Hz)"
                    .value=${String(band.frequencyHz)}
                    @input=${(ev: Event) =>
                      this.emitEqBandPatch(
                        idx,
                        band.id,
                        { frequencyHz: Math.max(20, numVal(ev, band.frequencyHz)) },
                        `eq-f-${entityId}-${band.id}`,
                      )}
                  />
                </label>
                <label class="sbus-mini-field">
                  <span>Gain (dB)</span>
                  <input
                    type="number"
                    name="eq-gain-${entityId}-${idx}"
                    min="-24"
                    max="18"
                    step="0.5"
                    aria-label="EQ Band ${idx + 1} Gain (dB)"
                    ?disabled=${
                      band.type !== 'peaking' &&
                      band.type !== 'lowshelf' &&
                      band.type !== 'highshelf'
                    }
                    .value=${String(band.gainDb)}
                    @input=${(ev: Event) =>
                      this.emitEqBandPatch(
                        idx,
                        band.id,
                        { gainDb: numVal(ev, band.gainDb) },
                        `eq-g-${entityId}-${band.id}`,
                      )}
                  />
                </label>
                <label class="sbus-mini-field">
                  <span>Q</span>
                  <input
                    type="number"
                    name="eq-q-${entityId}-${idx}"
                    min="0.1"
                    max="30"
                    step="0.1"
                    aria-label="EQ Band ${idx + 1} Q Factor"
                    .value=${String(band.q)}
                    @input=${(ev: Event) =>
                      this.emitEqBandPatch(
                        idx,
                        band.id,
                        { q: Math.max(0.1, numVal(ev, band.q)) },
                        `eq-q-${entityId}-${band.id}`,
                      )}
                  />
                </label>
              </div>
            </div>
          `,
        )}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sbus-dsp-chain-editor': SbusDspChainEditor;
  }
}
