// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Browser-safe text file download helper (`downloadTextFile`).
 */

interface AnchorElementLike {
  href: string;
  download: string;
  style?: { display: string };
  click: () => void;
  remove?: () => void;
}

interface DocumentLike {
  readonly body?: {
    appendChild?: (node: AnchorElementLike) => void;
    removeChild?: (node: AnchorElementLike) => void;
  } | null;
  readonly createElement?: (tagName: string) => AnchorElementLike;
}

interface UrlStaticsLike {
  readonly createObjectURL?: (blob: unknown) => string;
  readonly revokeObjectURL?: (url: string) => void;
}

type BlobCtorLike = new (parts: readonly string[], options?: { readonly type?: string }) => unknown;

interface BrowserDownloadGlobals {
  readonly document?: DocumentLike;
  readonly URL?: UrlStaticsLike;
  readonly Blob?: BlobCtorLike;
}

/**
 * Triggers a browser file download for a UTF-8 text payload.
 * Safely no-ops when invoked in non-browser runtimes (e.g., Node.js or SSR)
 * where `document`, `Blob`, or `URL.createObjectURL` are unavailable.
 */
export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8',
): void {
  const env = globalThis as unknown as BrowserDownloadGlobals;
  if (
    !env.document ||
    typeof env.document.createElement !== 'function' ||
    typeof env.Blob !== 'function' ||
    typeof env.URL?.createObjectURL !== 'function'
  ) {
    return;
  }

  const blob = new env.Blob([content], { type: mimeType });
  const objectUrl = env.URL.createObjectURL(blob);
  const anchor = env.document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  if (anchor.style) {
    anchor.style.display = 'none';
  }

  const body = env.document.body;
  body?.appendChild?.(anchor);
  try {
    anchor.click();
  } finally {
    if (typeof anchor.remove === 'function') {
      anchor.remove();
    } else {
      body?.removeChild?.(anchor);
    }
    env.URL.revokeObjectURL?.(objectUrl);
  }
}
