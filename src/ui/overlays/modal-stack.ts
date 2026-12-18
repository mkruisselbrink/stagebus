// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Shared open-modal stack registry so `<sbus-toast>` can route into the topmost open modal without importing `SbusModal`. */

import type { SbusToastVariant } from '../controllers/announce.js';

/** Minimal modal contract needed to route inline toasts into the topmost open modal. */
export interface ModalToastHost {
  readonly isConnected: boolean;
  readonly open: boolean;
  showInlineToast(message: string, variant?: SbusToastVariant, durationMs?: number): void;
}

const openModalStack: ModalToastHost[] = [];

/** Registers `modal` as the topmost open modal host. */
export function registerOpenModal(modal: ModalToastHost): void {
  unregisterOpenModal(modal);
  openModalStack.push(modal);
}

/** Removes `modal` from the open modal stack. */
export function unregisterOpenModal(modal: ModalToastHost): void {
  const idx = openModalStack.indexOf(modal);
  if (idx !== -1) openModalStack.splice(idx, 1);
}

/** Returns the topmost currently connected and open modal host, if any. */
export function getTopOpenModal(): ModalToastHost | null {
  for (let i = openModalStack.length - 1; i >= 0; i--) {
    const modal = openModalStack[i];
    if (modal?.isConnected && modal.open) return modal;
  }
  return null;
}
