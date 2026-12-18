// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Shared toast severity types and `document.ariaNotify` screen-reader announcement helpers. */

/** Visual severity variant shared by `<sbus-toast>` and `<sbus-modal>` inline toasts. */
export type SbusToastVariant = 'info' | 'success' | 'error';

type AriaNotifyDocument = Document & {
  ariaNotify?: (text: string, opts?: { priority?: 'high' | 'normal' }) => void;
};

/** Returns `true` when the host document supports the native `document.ariaNotify` API. */
export function supportsAriaNotify(): boolean {
  if (typeof document === 'undefined') return false;
  return typeof (document as AriaNotifyDocument).ariaNotify === 'function';
}

/**
 * Announces `message` via `document.ariaNotify` when supported, returning `true` if
 * announced natively or `false` when callers should fall back to a DOM live region.
 */
export function announce(message: string, priority: 'high' | 'normal' = 'normal'): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as AriaNotifyDocument;
  if (typeof doc.ariaNotify !== 'function') return false;
  doc.ariaNotify(message, { priority });
  return true;
}
