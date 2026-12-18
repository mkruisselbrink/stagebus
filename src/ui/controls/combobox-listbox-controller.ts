// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Lit `ReactiveController` managing top-layer `popover="manual"` listbox state,
 * viewport-aware positioning/flipping, outside-click dismissal, and active option scrolling.
 */

import type { ReactiveController, ReactiveControllerHost } from 'lit';

/** Host element contract required by {@link ComboboxListboxController}. */
export type ComboboxListboxHost = ReactiveControllerHost &
  HTMLElement & {
    readonly renderRoot: HTMLElement | DocumentFragment;
  };

/** Configuration options for {@link ComboboxListboxController}. */
export interface ComboboxListboxControllerOptions {
  /** Returns the CSS selector for the anchor element inside `host.renderRoot`. */
  readonly getAnchorSelector: () => string;
  /** Returns the CSS selector for the popover listbox element inside `host.renderRoot`. */
  readonly getListboxSelector: () => string;
  /** Returns the DOM ID prefix used for option elements (e.g. `'sbus-combo-opt-'`). */
  readonly getOptionIdPrefix: () => string;
  /** Optional minimum width calculator given the anchor element's bounding rect. */
  readonly getMinWidth?: (anchorRect: DOMRect) => number;
  /** Optional callback invoked when a pointerdown lands outside the host while open. */
  readonly onOutsidePointerDown?: () => void;
}

/**
 * Reusable Lit `ReactiveController` encapsulating combobox popover listbox open state,
 * keyboard navigation index, outside-click dismissal, resize/scroll repositioning, and
 * `scrollIntoView` for the active option.
 */
export class ComboboxListboxController implements ReactiveController {
  public open = false;
  public activeIndex = 0;
  public hasNavigated = false;

  private readonly host: ComboboxListboxHost;
  private readonly options: ComboboxListboxControllerOptions;
  private repositionPending = false;

  private readonly handleDocPointerDown = (e: PointerEvent): void => {
    if (!this.open) return;
    const path = e.composedPath();
    if (!path.includes(this.host)) {
      if (this.options.onOutsidePointerDown) {
        this.options.onOutsidePointerDown();
      } else {
        this.closeDropdown();
      }
    }
  };

  private readonly handleWindowReposition = (): void => {
    if (this.open) this.positionListbox();
  };

  constructor(host: ComboboxListboxHost, options: ComboboxListboxControllerOptions) {
    this.host = host;
    this.options = options;
    host.addController(this);
  }

  public hostConnected(): void {
    if (typeof document !== 'undefined') {
      document.addEventListener('pointerdown', this.handleDocPointerDown);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this.handleWindowReposition);
      window.addEventListener('scroll', this.handleWindowReposition, true);
    }
  }

  public hostDisconnected(): void {
    this.repositionPending = false;
    if (typeof document !== 'undefined') {
      document.removeEventListener('pointerdown', this.handleDocPointerDown);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.handleWindowReposition);
      window.removeEventListener('scroll', this.handleWindowReposition, true);
    }
  }

  /** Updates `activeIndex` and schedules a host render. */
  public setActiveIndex(index: number): void {
    if (this.activeIndex === index) return;
    this.activeIndex = index;
    this.host.requestUpdate();
  }

  /** Advances `activeIndex` cyclically across `total` options and scrolls it into view. */
  public moveActive(delta: number, total: number): void {
    if (total <= 0) return;
    this.hasNavigated = true;
    this.activeIndex = (this.activeIndex + delta + total) % total;
    this.host.requestUpdate();
    this.scrollActiveIntoView();
  }

  /** Opens the popover listbox, resets `activeIndex`, and positions it relative to the anchor. */
  public openDropdown(): void {
    this.open = true;
    this.activeIndex = 0;
    this.hasNavigated = false;
    this.host.requestUpdate();
    void this.host.updateComplete.then(() => {
      if (!this.open) return;
      const box = this.host.renderRoot.querySelector<HTMLElement>(
        this.options.getListboxSelector(),
      );
      if (!box) return;
      if (typeof box.showPopover === 'function') {
        try {
          if (!box.matches(':popover-open')) box.showPopover();
        } catch {
          // Fallback to class-based visibility if popover API throws
        }
      }
      this.positionListbox();
    });
  }

  /** Closes the popover listbox and resets navigation state. */
  public closeDropdown(): void {
    const changed = this.open || this.hasNavigated;
    this.open = false;
    this.hasNavigated = false;
    this.repositionPending = false;
    const box = this.host.renderRoot.querySelector<HTMLElement>(this.options.getListboxSelector());
    if (box && typeof box.hidePopover === 'function') {
      try {
        if (box.matches(':popover-open')) box.hidePopover();
      } catch {
        // Ignore InvalidStateError if already hidden
      }
    }
    if (changed) {
      this.host.requestUpdate();
    }
  }

  /** Schedules a listbox reposition after the next Lit render completes. */
  public scheduleReposition(): void {
    if (!this.open || this.repositionPending) return;
    this.repositionPending = true;
    void this.host.updateComplete.then(() => {
      this.repositionPending = false;
      if (this.open) this.positionListbox();
    });
  }

  /** Positions the fixed/popover listbox below or above the anchor within viewport bounds. */
  public positionListbox(): void {
    if (typeof window === 'undefined') return;
    const anchor = this.host.renderRoot.querySelector<HTMLElement>(
      this.options.getAnchorSelector(),
    );
    const box = this.host.renderRoot.querySelector<HTMLElement>(this.options.getListboxSelector());
    if (!anchor || !box) return;
    const rect = anchor.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const maxHeight = Math.min(300, Math.max(120, spaceBelow));
    const maxW = Math.min(560, window.innerWidth - 16);
    const desiredMin = this.options.getMinWidth
      ? this.options.getMinWidth(rect)
      : Math.max(rect.width, 200);
    const minW = Math.min(maxW, desiredMin);
    box.style.minWidth = `${minW}px`;
    box.style.maxWidth = `${maxW}px`;
    box.style.width = 'max-content';
    const boxW = Math.min(maxW, Math.max(minW, Math.ceil(box.getBoundingClientRect().width)));
    box.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - boxW - 8))}px`;
    if (spaceBelow < 160 && rect.top > spaceBelow) {
      const flipHeight = Math.min(300, rect.top - 12);
      box.style.maxHeight = `${flipHeight}px`;
      box.style.top = 'auto';
      box.style.bottom = `${window.innerHeight - rect.top + 4}px`;
    } else {
      box.style.maxHeight = `${maxHeight}px`;
      box.style.bottom = 'auto';
      box.style.top = `${rect.bottom + 4}px`;
    }
  }

  /** Scrolls the currently active option element into view inside the listbox. */
  public scrollActiveIntoView(): void {
    void this.host.updateComplete.then(() => {
      const prefix = this.options.getOptionIdPrefix();
      const opt = this.host.renderRoot.querySelector<HTMLElement>(`#${prefix}${this.activeIndex}`);
      opt?.scrollIntoView?.({ block: 'nearest' });
    });
  }
}
