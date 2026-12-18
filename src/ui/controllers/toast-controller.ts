// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Lit `ReactiveController` managing transient notification state, single-source auto-dismiss
 * timers with hover/focus pause-resume, and `document.ariaNotify` / live-region announcements.
 */

import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { announce, type SbusToastVariant } from './announce.js';

/** Configuration options for {@link ToastController}. */
export interface ToastControllerOptions {
  /** Auto-dismiss delay in ms for info/success (`0` = manual dismissal; default `0`). */
  readonly defaultDurationMs?: number;
  /** Auto-dismiss delay in ms for `'error'` (`0` = manual dismissal; defaults to `defaultDurationMs`). */
  readonly errorDurationMs?: number;
  /** Optional callback invoked synchronously after the auto-dismiss timer clears the toast. */
  readonly onAutoDismiss?: () => void;
}

/**
 * Reusable Lit `ReactiveController` driving `<sbus-toast>` bindings or inline notifications
 * inside `<sbus-modal>` with single-timer auto-dismiss, hover/focus pause, and screen-reader
 * announcements.
 */
export class ToastController implements ReactiveController {
  public message = '';
  public variant: SbusToastVariant = 'info';
  public seq = 0;
  public durationMs = 0;
  public announcedMessage = '';

  private readonly host: ReactiveControllerHost;
  private readonly defaultDurationMs: number;
  private readonly errorDurationMs: number;
  private readonly onAutoDismiss?: () => void;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private announceRaf: number | null = null;
  private _paused = false;

  /** Whether auto-dismiss is currently paused (e.g. while hovered or focused). */
  public get paused(): boolean {
    return this._paused;
  }

  constructor(host: ReactiveControllerHost, options: ToastControllerOptions = {}) {
    this.host = host;
    this.defaultDurationMs = options.defaultDurationMs ?? 0;
    this.errorDurationMs = options.errorDurationMs ?? this.defaultDurationMs;
    this.onAutoDismiss = options.onAutoDismiss;
    host.addController(this);
  }

  /** Displays a notification, announces it to assistive technology, and schedules auto-dismiss. */
  public show(message: string, variant: SbusToastVariant = 'info', durationMs?: number): void {
    this.clearTimers();
    this._paused = false;
    this.message = message;
    this.variant = variant;
    this.seq += 1;

    if (!message) {
      this.durationMs = 0;
      this.announcedMessage = '';
      this.host.requestUpdate();
      return;
    }

    const resolvedDuration =
      durationMs === undefined
        ? variant === 'error'
          ? this.errorDurationMs
          : this.defaultDurationMs
        : durationMs;
    this.durationMs = resolvedDuration > 0 ? resolvedDuration : 0;

    const priority = variant === 'error' ? 'high' : 'normal';
    if (announce(message, priority)) {
      this.announcedMessage = message;
    } else if (typeof requestAnimationFrame === 'function') {
      this.announcedMessage = '';
      this.announceRaf = requestAnimationFrame(() => {
        this.announceRaf = null;
        if (this.message === message) {
          this.announcedMessage = message;
          this.host.requestUpdate();
        }
      });
    } else {
      this.announcedMessage = message;
    }

    this.scheduleDismiss();
    this.host.requestUpdate();
  }

  /** Clears the active notification and cancels any pending timers or announcements. */
  public clear(): void {
    this.clearTimers();
    const hadState =
      this.message !== '' || this.announcedMessage !== '' || this._paused || this.durationMs !== 0;
    this.message = '';
    this.announcedMessage = '';
    this._paused = false;
    this.durationMs = 0;
    if (hadState) {
      this.host.requestUpdate();
    }
  }

  /** Pauses the auto-dismiss timer while the user hovers or focuses the notification. */
  public pause(): void {
    if (this._paused) return;
    this._paused = true;
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  /** Resumes the auto-dismiss timer when hover or focus leaves the notification. */
  public resume(): void {
    if (!this._paused) return;
    this._paused = false;
    this.scheduleDismiss();
  }

  public hostConnected(): void {
    // No external listeners needed until show() is called.
  }

  public hostDisconnected(): void {
    this.clearTimers();
    this._paused = false;
  }

  private clearTimers(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.announceRaf !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.announceRaf);
      this.announceRaf = null;
    }
  }

  private scheduleDismiss(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.message || this._paused || this.durationMs <= 0) return;
    this.timer = setTimeout(() => {
      this.clear();
      this.onAutoDismiss?.();
    }, this.durationMs);
  }
}
