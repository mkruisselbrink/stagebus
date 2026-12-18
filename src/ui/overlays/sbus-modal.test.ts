// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../define/sbus-modal.js';
import '../../define/sbus-toast.js';
import { SbusModal, getTopOpenModal } from './sbus-modal.js';
import { SbusToast } from './sbus-toast.js';

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('sbus-modal & sbus-toast', () => {
  it('defines SbusModal and SbusToast with dark color-scheme and native <dialog> / popover styles', () => {
    const modalCss = SbusModal.styles.map((s) => s.toString()).join('\n');
    expect(modalCss).toContain('color-scheme: dark');
    expect(modalCss).toContain('color-scheme: var(--sbus-color-scheme, dark)');
    expect(modalCss).toContain('dialog[open]');
    expect(modalCss).toContain('overscroll-behavior: contain');
    expect(modalCss).toContain('dialog::backdrop');
    expect(modalCss).toContain('.modal-toast');

    const toastCss = SbusToast.styles.map((s) => s.toString()).join('\n');
    expect(toastCss).toContain(':popover-open');
    expect(toastCss).toContain('focus-visible');
    expect(toastCss).toContain('var(--sbus-toast-right, 16px)');
    expect(toastCss).toContain('@media (max-width: 720px)');
    expect(toastCss).toContain('safe-area-inset-bottom');
    expect(toastCss).toContain('@media print');
  });

  it('tracks openModalStack, respects lightDismiss, renders footer slot, and routes inline toasts', async () => {
    const modal = document.createElement('sbus-modal') as SbusModal;
    modal.modalTitle = 'Settings';
    modal.lightDismiss = false;
    const footerBtn = document.createElement('button');
    footerBtn.slot = 'footer';
    footerBtn.textContent = 'Save';
    modal.appendChild(footerBtn);
    document.body.appendChild(modal);
    await modal.updateComplete;

    expect(getTopOpenModal()).toBeNull();
    const dialog = modal.shadowRoot?.querySelector('dialog');
    expect(dialog?.getAttribute('closedby')).toBe('closerequest');

    modal.open = true;
    await modal.updateComplete;
    expect(getTopOpenModal()).toBe(modal);
    expect(modal.shadowRoot?.querySelector('slot[name="footer"]')).not.toBeNull();

    modal.showInlineToast('Saved inside modal', 'success', 4000);
    await modal.updateComplete;
    expect(modal.shadowRoot?.querySelector('.modal-toast.success')).not.toBeNull();

    modal.open = false;
    await modal.updateComplete;
    expect(getTopOpenModal()).toBeNull();
  });

  it('supports explicit closedBy="none", unique per-instance heading IDs, and focusFirstField', async () => {
    const modalA = document.createElement('sbus-modal') as SbusModal;
    modalA.modalTitle = 'First Modal';
    modalA.closedBy = 'none';
    modalA.focusFirstField = true;

    const form = document.createElement('form');
    const hiddenInput = document.createElement('input');
    hiddenInput.type = 'hidden';
    const disabledInput = document.createElement('input');
    disabledInput.disabled = true;
    const targetInput = document.createElement('input');
    targetInput.type = 'text';
    targetInput.name = 'payee';
    form.append(hiddenInput, disabledInput, targetInput);
    modalA.appendChild(form);

    const modalB = document.createElement('sbus-modal') as SbusModal;
    modalB.modalTitle = 'Second Modal';

    document.body.append(modalA, modalB);
    await modalA.updateComplete;
    await modalB.updateComplete;

    const dialogA = modalA.shadowRoot?.querySelector('dialog');
    const dialogB = modalB.shadowRoot?.querySelector('dialog');
    expect(dialogA?.getAttribute('closedby')).toBe('none');
    expect(dialogA?.getAttribute('aria-labelledby')).toBeTruthy();
    expect(dialogA?.getAttribute('aria-labelledby')).not.toBe(
      dialogB?.getAttribute('aria-labelledby'),
    );

    const focusSpy = vi.spyOn(targetInput, 'focus');
    modalA.open = true;
    await modalA.updateComplete;

    const headingA = modalA.shadowRoot?.querySelector('h2.head-title');
    expect(headingA?.id).toBe(dialogA?.getAttribute('aria-labelledby'));
    const closeBtnA = modalA.shadowRoot?.querySelector<HTMLButtonElement>('.head .sbus-btn');
    expect(closeBtnA?.hasAttribute('autofocus')).toBe(false);
    expect(focusSpy).toHaveBeenCalledTimes(1);

    // Default modal (focusFirstField = false) keeps autofocus on Close button.
    modalB.open = true;
    await modalB.updateComplete;
    const closeBtnB = modalB.shadowRoot?.querySelector<HTMLButtonElement>('.head .sbus-btn');
    expect(closeBtnB?.hasAttribute('autofocus')).toBe(true);
  });

  it('supports toast variants, role="alert" for errors, durationMs auto-dismiss with hover pause, and ariaNotify', async () => {
    vi.useFakeTimers();
    const toast = document.createElement('sbus-toast') as SbusToast;
    document.body.appendChild(toast);

    toast.variant = 'error';
    toast.durationMs = 2000;
    toast.message = 'Connection lost';
    await toast.updateComplete;

    const banner = toast.shadowRoot?.querySelector('.banner.error');
    expect(banner).not.toBeNull();
    const liveSpan = banner?.querySelector('span');
    expect(liveSpan?.getAttribute('role')).toBe('alert');
    expect(liveSpan?.getAttribute('aria-live')).toBe('assertive');

    // Hover pauses auto-dismiss
    banner?.dispatchEvent(new Event('mouseenter'));
    vi.advanceTimersByTime(3000);
    expect(toast.message).toBe('Connection lost');

    // Mouseleave resumes auto-dismiss
    banner?.dispatchEvent(new Event('mouseleave'));
    vi.advanceTimersByTime(2000);
    expect(toast.message).toBe('');

    // document.ariaNotify integration
    const ariaNotify = vi.fn();
    (document as Document & { ariaNotify?: typeof ariaNotify }).ariaNotify = ariaNotify;
    try {
      toast.variant = 'info';
      toast.durationMs = 0;
      toast.message = 'Synced';
      await toast.updateComplete;
      expect(ariaNotify).toHaveBeenCalledWith('Synced', { priority: 'normal' });
    } finally {
      delete (document as Document & { ariaNotify?: typeof ariaNotify }).ariaNotify;
    }
  });
});
