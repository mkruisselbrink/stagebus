// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Browser text download and filename slugification helpers (`stagebus/ui`).
 */

import { slugify } from '../../utils/slug.js';

export { downloadTextFile } from '../../utils/download.js';

/**
 * Normalizes a user-authored trace or project title into a clean kebab-case file slug.
 * Delegates to {@link slugify} with a default fallback of `'export'`.
 */
export function slugifyFilename(name: string, fallback: string = 'export'): string {
  return slugify(name, fallback);
}
