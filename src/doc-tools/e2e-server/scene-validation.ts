// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Bidirectional Markdown screenshot scene validation helper ensuring every
 * `scene:` entry in Markdown docs has a registered generator and vice versa.
 */

/**
 * Validates a strict bidirectional match between `scene:` entries declared in Markdown
 * screenshot specs and `registeredSceneIds` implemented by a screenshot generator script.
 * Throws if any Markdown scene is unregistered or any registered scene has no Markdown spec.
 */
export function validateRegisteredScenes(
  specs: readonly { readonly scene?: string }[],
  registeredSceneIds: Iterable<string>,
): void {
  const registered =
    registeredSceneIds instanceof Set ? registeredSceneIds : new Set(registeredSceneIds);
  const specScenes = new Set(specs.map((s) => s.scene).filter((s): s is string => Boolean(s)));

  for (const scene of specScenes) {
    if (!registered.has(scene)) {
      throw new Error(`Unknown scene "${scene}" in Markdown <!-- screenshot --> spec`);
    }
  }
  for (const reg of registered) {
    if (!specScenes.has(reg)) {
      throw new Error(`Registered scene "${reg}" has no Markdown <!-- screenshot --> spec`);
    }
  }
}
