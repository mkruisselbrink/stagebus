// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Side-effect registration module for the `<sbus-dsp-chain-editor>` custom element.
 */

import { SbusDspChainEditor } from '../audio-ui/sbus-dsp-chain-editor.js';

/** Idempotently registers the `<sbus-dsp-chain-editor>` custom element when running in a browser DOM. */
export function defineSbusDspChainEditor(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('sbus-dsp-chain-editor')) {
    customElements.define('sbus-dsp-chain-editor', SbusDspChainEditor);
  }
}

defineSbusDspChainEditor();
