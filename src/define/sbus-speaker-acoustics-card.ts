// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Side-effect registration module for the `<sbus-speaker-acoustics-card>` custom element.
 */

import { SbusSpeakerAcousticsCard } from '../audio-ui/sbus-speaker-acoustics-card.js';

/** Idempotently registers the `<sbus-speaker-acoustics-card>` custom element when running in a browser DOM. */
export function defineSbusSpeakerAcousticsCard(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sbus-speaker-acoustics-card')) {
    customElements.define('sbus-speaker-acoustics-card', SbusSpeakerAcousticsCard);
  }
}

defineSbusSpeakerAcousticsCard();
