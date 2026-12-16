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
  /**
   * Handler for `Escape` outside open `<dialog>` modals.
   * Return `false` to indicate the key was not handled (leaving default behavior intact).
   */
  readonly onEscape?: () => boolean | void;
  readonly onUndo?: () => void;
  readonly onRedo?: () => void;
  readonly onSave?: () => void;
  readonly bindings?: Readonly<Record<string, (() => void) | undefined>>;
  /**
   * Optional Cmd/Ctrl chord bindings outside editable controls and open `<dialog>` modals
   * (e.g. `'k'` for `Cmd/Ctrl+K`, `'shift+f'` for `Cmd/Ctrl+Shift+F`).
   */
  readonly modBindings?: Readonly<Record<string, (() => void) | undefined>>;
}

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

function getEventPathCandidates(ev: ShortcutEventLike): readonly unknown[] {
  const path = typeof ev.composedPath === 'function' ? ev.composedPath() : [];
  return path.length > 0 ? path : ev.target ? [ev.target] : [];
}

/** Returns `true` when the keyboard event originates inside an open native `<dialog>` element. */
export function isOpenModalDialogTarget(ev: ShortcutEventLike): boolean {
  for (const node of getEventPathCandidates(ev)) {
    if (node && typeof node === 'object') {
      const el = node as { tagName?: string; open?: boolean };
      if ((el.tagName ?? '').toUpperCase() === 'DIALOG' && Boolean(el.open)) {
        return true;
      }
    }
  }
  return false;
}

/** Returns `true` when the keyboard event originates from an editable control or Space-activatable button. */
export function isEditableShortcutTarget(ev: ShortcutEventLike): boolean {
  for (const node of getEventPathCandidates(ev)) {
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
  const inModalDialog = isOpenModalDialogTarget(ev);

  if (key === 'Escape' && config.onEscape) {
    if (inModalDialog) {
      return false;
    }
    const handled = config.onEscape();
    if (handled === false) {
      return false;
    }
    ev.preventDefault?.();
    return true;
  }

  if (mod && !alt && !shift && lower === 's' && config.onSave) {
    ev.preventDefault?.();
    config.onSave();
    return true;
  }

  const inInput = isEditableShortcutTarget(ev);

  if (mod && !alt && !inInput && !inModalDialog) {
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
    if (config.modBindings) {
      const baseKey = ev.code === 'Space' || key === ' ' ? 'space' : lower;
      const chordKey = shift ? `shift+${baseKey}` : baseKey;
      const modHandler = config.modBindings[chordKey];
      if (modHandler) {
        ev.preventDefault?.();
        modHandler();
        return true;
      }
    }
  }

  if (mod || alt || inInput || inModalDialog || !config.bindings) {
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
