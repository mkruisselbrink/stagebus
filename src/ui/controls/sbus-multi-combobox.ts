// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Abstract base class (`SbusMultiComboboxBase`) for multi-select searchable comboboxes
 * sharing top-layer `popover="manual"` listbox positioning, grouped candidate helpers,
 * keyboard navigation, and change event emission.
 */

import { LitElement } from 'lit';
import { property, state } from 'lit/decorators.js';
import { sbusControlsCss } from '../styles/controls.css.js';
import { sbusTokensCss } from '../styles/tokens.css.js';
import { ComboboxListboxController } from './combobox-listbox-controller.js';
import { sbusComboboxCss } from './sbus-combobox.css.js';

/** Grouped candidate section produced by {@link SbusMultiComboboxBase.getGroupedCandidates}. */
export interface MultiComboboxGroup<T> {
  readonly group: string;
  readonly items: readonly T[];
}

/** Keyboard handler callbacks for {@link SbusMultiComboboxBase.handleComboboxKeyDown}. */
export interface MultiComboboxKeyDownHandlers {
  readonly onAdd: (activeIndex: number) => void;
  readonly onBackspaceRemove?: () => void;
}

/**
 * Abstract Lit base class for multi-value searchable comboboxes / chip pickers.
 *
 * @fires sbus-change - Dispatched when selected IDs change (`{ value: readonly string[] }`).
 */
export abstract class SbusMultiComboboxBase<
  TRec extends { readonly id: string },
> extends LitElement {
  static styles = [sbusTokensCss, sbusControlsCss, sbusComboboxCss];

  @property({ attribute: false })
  public value: readonly string[] = [];

  @property({ type: Boolean })
  public disabled = false;

  @state()
  protected searchQuery = '';

  protected anchorSelector = '.sbus-combo-control';
  protected listboxSelector = '.sbus-combo-listbox';
  protected optionIdPrefix = 'sbus-combo-opt-';

  private readonly listbox = new ComboboxListboxController(this, {
    getAnchorSelector: () => this.anchorSelector,
    getListboxSelector: () => this.listboxSelector,
    getOptionIdPrefix: () => this.optionIdPrefix,
    onOutsidePointerDown: () => this.closeDropdown(),
  });

  protected get open(): boolean {
    return this.listbox.open;
  }

  protected set open(next: boolean) {
    if (next) this.openDropdown();
    else this.closeDropdown();
  }

  protected get activeIndex(): number {
    return this.listbox.activeIndex;
  }

  protected set activeIndex(index: number) {
    this.listbox.setActiveIndex(index);
  }

  /** Subclasses implement this to return the currently selectable candidate items. */
  protected abstract getCandidates(): readonly TRec[];

  /** Returns the group heading label for `item` (empty string for ungrouped items). */
  protected getGroupName(_item: TRec): string {
    return '';
  }

  /** Groups {@link getCandidates} by {@link getGroupName} preserving first-seen group order. */
  protected getGroupedCandidates(): readonly MultiComboboxGroup<TRec>[] {
    const candidates = this.getCandidates();
    const byGroup = new Map<string, TRec[]>();
    for (const item of candidates) {
      const group = this.getGroupName(item);
      let bucket = byGroup.get(group);
      if (!bucket) {
        bucket = [];
        byGroup.set(group, bucket);
      }
      bucket.push(item);
    }
    const groups: MultiComboboxGroup<TRec>[] = [];
    for (const [group, items] of byGroup) {
      groups.push({ group, items });
    }
    return groups;
  }

  /** Opens the top-layer popover listbox if the control is enabled. */
  protected openDropdown(): void {
    if (this.disabled) return;
    this.listbox.openDropdown();
  }

  /** Closes the top-layer popover listbox and clears `searchQuery`. */
  protected closeDropdown(): void {
    this.searchQuery = '';
    this.listbox.closeDropdown();
  }

  /** Positions the listbox popover relative to `anchorSelector` within viewport bounds. */
  protected positionListbox(): void {
    this.listbox.positionListbox();
  }

  /** Schedules a listbox reposition after the next render frame when open. */
  protected scheduleReposition(): void {
    this.listbox.scheduleReposition();
  }

  /** Scrolls the currently active option element into view. */
  protected scrollActiveIntoView(): void {
    this.listbox.scrollActiveIntoView();
  }

  /** Updates `value`, schedules a reposition, and dispatches `eventName` with `{ value: next }`. */
  protected emitValue(next: readonly string[], eventName = 'sbus-change'): void {
    this.value = next;
    this.scheduleReposition();
    this.dispatchEvent(
      new CustomEvent(eventName, {
        detail: { value: next },
        bubbles: true,
        composed: true,
      }),
    );
  }

  /** Handles Arrow/Enter/Escape/Tab/Backspace navigation for multi-select combobox inputs. */
  protected handleComboboxKeyDown(e: KeyboardEvent, handlers: MultiComboboxKeyDownHandlers): void {
    const total = this.getCandidates().length;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!this.open) this.openDropdown();
      else this.listbox.moveActive(1, total);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!this.open) this.openDropdown();
      else this.listbox.moveActive(-1, total);
    } else if (e.key === 'Enter' && this.open) {
      if (e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      if (total > 0 && this.activeIndex >= 0 && this.activeIndex < total) {
        handlers.onAdd(this.activeIndex);
      }
    } else if (e.key === 'Escape' && this.open) {
      e.preventDefault();
      e.stopPropagation();
      this.closeDropdown();
    } else if (e.key === 'Tab') {
      this.closeDropdown();
    } else if (
      e.key === 'Backspace' &&
      !this.searchQuery &&
      this.value.length > 0 &&
      handlers.onBackspaceRemove
    ) {
      e.preventDefault();
      handlers.onBackspaceRemove();
    }
  }
}
