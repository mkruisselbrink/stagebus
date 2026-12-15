// Copyright (C) 2026 WebSoundTools Contributors
// SPDX-License-Identifier: MIT

/**
 * Shadow-DOM-aware global keyboard shortcut router supporting Escape, Undo/Redo,
 * and single-key application bindings while ignoring active form inputs.
 */

export interface ShortcutEventLike {
  readonly key?: string;
  readonly code?: string;
  readonly metaKey?: boolean;
  readonly ctrlKey?: boolean;
  readonly shiftKey?: boolean;
  readonly altKey?: boolean;
  readonly defaultPrevented?: boolean;
  readonly target?: unknown;
  readonly composedPath?: () => unknown[];
  readonly preventDefault?: () => void;
}

/** Configuration mapping global keyboard actions and key bindings for `dispatchKeyboardShortcut`. */
export interface ShortcutRouterConfig {
  readonly onEscape?: () => void;
  readonly onUndo?: () => void;
  readonly onRedo?: () => void;
  readonly onSave?: () => void;
  readonly bindings?: Readonly<Record<string, (() => void) | undefined>>;
}

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/** Returns `true` when the keyboard event originates from an editable control or Space-activatable button. */
export function isEditableShortcutTarget(ev: ShortcutEventLike): boolean {
  const path = typeof ev.composedPath === 'function' ? ev.composedPath() : [];
  const candidates = path.length > 0 ? path : ev.target ? [ev.target] : [];

  for (const node of candidates) {
    if (node && typeof node === 'object') {
      const el = node as { tagName?: string; isContentEditable?: boolean };
      const tag = (el.tagName ?? '').toUpperCase();
      if (EDITABLE_TAGS.has(tag) || el.isContentEditable) {
        return true;
      }
      if (tag === 'BUTTON' && !ev.shiftKey && (ev.code === 'Space' || ev.key === ' ')) {
        return true;
      }
    }
  }
  return false;
}

/** Dispatches a keyboard event against `config` handlers and returns `true` when handled. */
export function dispatchKeyboardShortcut(
  ev: ShortcutEventLike,
  config: ShortcutRouterConfig,
): boolean {
  if (ev.defaultPrevented) {
    return false;
  }

  const key = ev.key ?? '';
  const lower = key.toLowerCase();
  const mod = Boolean(ev.metaKey || ev.ctrlKey);
  const alt = Boolean(ev.altKey);
  const shift = Boolean(ev.shiftKey);

  if (key === 'Escape' && config.onEscape) {
    ev.preventDefault?.();
    config.onEscape();
    return true;
  }

  if (mod && !alt && !shift && lower === 's' && config.onSave) {
    ev.preventDefault?.();
    config.onSave();
    return true;
  }

  const inInput = isEditableShortcutTarget(ev);

  if (mod && !alt && !inInput) {
    if (lower === 'z' && shift && config.onRedo) {
      ev.preventDefault?.();
      config.onRedo();
      return true;
    }
    if (lower === 'z' && !shift && config.onUndo) {
      ev.preventDefault?.();
      config.onUndo();
      return true;
    }
    if (lower === 'y' && !shift && config.onRedo) {
      ev.preventDefault?.();
      config.onRedo();
      return true;
    }
  }

  if (mod || alt || inInput || !config.bindings) {
    return false;
  }

  if (ev.code === 'Space' || key === ' ') {
    const spaceHandler =
      shift && config.bindings['shift+space']
        ? config.bindings['shift+space']
        : config.bindings.space;
    if (spaceHandler) {
      ev.preventDefault?.();
      spaceHandler();
      return true;
    }
  }

  const handler = config.bindings[lower];
  if (handler) {
    ev.preventDefault?.();
    handler();
    return true;
  }

  return false;
}

/** Configuration for WAI-ARIA tablist keyboard navigation (`handleTablistKeydown`). */
export interface TablistKeydownOptions<T extends string = string> {
  readonly tabs: readonly T[];
  readonly activeTab: T;
  readonly onSelect: (tab: T, index: number) => void;
  readonly orientation?: 'horizontal' | 'vertical';
  readonly focusTab?: (tab: T, index: number) => void;
}

/**
 * Handles WAI-ARIA tablist roving keyboard navigation (`ArrowRight`/`ArrowLeft` for horizontal
 * tablists, `ArrowDown`/`ArrowUp` for vertical tablists, plus `Home`/`End` with wrap-around).
 * Returns `true` when the key event was handled.
 */
export function handleTablistKeydown<T extends string>(
  ev: ShortcutEventLike,
  options: TablistKeydownOptions<T>,
): boolean {
  const { tabs, activeTab, onSelect, orientation = 'horizontal', focusTab } = options;
  if (ev.defaultPrevented || tabs.length === 0) return false;

  const currentIdx = tabs.indexOf(activeTab);
  const startIdx = currentIdx >= 0 ? currentIdx : 0;
  const nextKey = orientation === 'vertical' ? 'ArrowDown' : 'ArrowRight';
  const prevKey = orientation === 'vertical' ? 'ArrowUp' : 'ArrowLeft';

  let nextIdx = -1;
  if (ev.key === nextKey) {
    nextIdx = (startIdx + 1) % tabs.length;
  } else if (ev.key === prevKey) {
    nextIdx = (startIdx - 1 + tabs.length) % tabs.length;
  } else if (ev.key === 'Home') {
    nextIdx = 0;
  } else if (ev.key === 'End') {
    nextIdx = tabs.length - 1;
  } else {
    return false;
  }

  const nextTab = tabs[nextIdx];
  if (nextTab === undefined) return false;
  ev.preventDefault?.();
  onSelect(nextTab, nextIdx);
  focusTab?.(nextTab, nextIdx);
  return true;
}
