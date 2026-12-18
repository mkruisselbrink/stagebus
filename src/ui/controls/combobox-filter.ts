// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/** Option interface and multi-token ranked search filter for `SbusComboboxBase`. */

/** Option item displayed by `SbusComboboxBase` subclasses. */
export interface ComboboxOption {
  readonly id: string;
  readonly label: string;
  readonly sublabel?: string;
  readonly group?: string;
  readonly searchText?: string;
}

/**
 * Filters and ranks combobox options using multi-token case-insensitive substring matching.
 * Every whitespace-separated token must match across `label`, `sublabel`, `searchText`, or `id`.
 * Exact, prefix, leaf-segment prefix, and word-prefix matches are ranked ahead of substring matches.
 */
export function filterComboboxOptions(
  options: readonly ComboboxOption[],
  query: string,
): readonly ComboboxOption[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return options;

  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return options;

  const ranked: Array<{
    readonly option: ComboboxOption;
    readonly rank: number;
    readonly index: number;
  }> = [];

  for (let index = 0; index < options.length; index++) {
    const option = options[index]!;
    const label = option.label.toLowerCase();
    const sublabel = option.sublabel?.toLowerCase() ?? '';
    const searchText = option.searchText?.toLowerCase() ?? '';
    const id = option.id.toLowerCase();

    const matchesAll = tokens.every(
      (tok) =>
        label.includes(tok) ||
        sublabel.includes(tok) ||
        searchText.includes(tok) ||
        id.includes(tok),
    );
    if (!matchesAll) continue;

    const leafSegments = label
      .split(/[:/]/)
      .map((seg) => seg.trim())
      .filter(Boolean);
    const leaf = leafSegments.length > 0 ? leafSegments[leafSegments.length - 1]! : label;
    const words = label.split(/[\s:/\-_]+/).filter(Boolean);

    let rank = 6;
    if (label === normalized) {
      rank = 0;
    } else if (leaf === normalized) {
      rank = 1;
    } else if (label.startsWith(normalized)) {
      rank = 2;
    } else if (leaf.startsWith(normalized)) {
      rank = 3;
    } else if (tokens.every((tok) => words.some((word) => word.startsWith(tok)))) {
      rank = 4;
    } else if (tokens.every((tok) => label.includes(tok))) {
      rank = 5;
    }

    ranked.push({ option, rank, index });
  }

  ranked.sort((a, b) => a.rank - b.rank || a.index - b.index);
  return ranked.map((entry) => entry.option);
}
