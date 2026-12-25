// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Browser implementation of `SessionEnvLike` and PWA `launchQueue` consumption using
 * `navigator.locks`, `BroadcastChannel`, `sessionStorage`, and `stagebus/state` URL sync.
 */

import {
  formatQueryString,
  parseSearchParams,
  syncBrowserQueryString,
} from '../../state/url-search-sync.js';
import type { SessionFileMeta } from '../revision-strategy.js';
import type {
  AppFileHandle,
  DocLockLease,
  OpenedSessionFile,
  SessionBroadcastMessage,
  SessionChannelHandle,
  SessionEnvLike,
  SessionPayload,
} from '../session-types.js';

/** Default `sessionStorage` key mirroring the active tab's document ID. */
export const DEFAULT_TAB_STORAGE_KEY = 'sbus.tab.docId' as const;

/** Default prefix applied to Web Lock names for active document tabs. */
export const DEFAULT_DOC_LOCK_PREFIX = 'sbus-doc-' as const;

/** Default URL query parameter name storing the active document ID. */
export const DEFAULT_DOC_QUERY_PARAM = 'doc' as const;

/** Minimal readable file surface provided by `FileSystemFileHandle.getFile()` in `launchQueue`. */
export interface LaunchQueueFileLike {
  readonly name?: string;
  readonly lastModified?: number;
  readonly size?: number;
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** Structural contract for file handles queued by the PWA `launchQueue` API. */
export interface LaunchQueueFileHandleLike {
  readonly name: string;
  getFile(): Promise<{
    readonly name?: string;
    readonly lastModified?: number;
    readonly size?: number;
    text?: () => Promise<string>;
    arrayBuffer?: () => Promise<ArrayBuffer>;
  }>;
}

/** `LaunchParams` object passed to `window.launchQueue.setConsumer(...)`. */
export interface LaunchParamsLike {
  readonly files?: readonly LaunchQueueFileHandleLike[];
}

/** Minimal `window.launchQueue` contract for PWA file-handler launches. */
export interface LaunchQueueLike {
  setConsumer(consumer: (params: LaunchParamsLike) => void | Promise<void>): void;
}

/** Payload reader callback converting a launched browser `File` into `TPayload`. */
export type LaunchPayloadReader<TPayload extends SessionPayload = string> = (
  file: LaunchQueueFileLike,
) => Promise<TPayload>;

/** Options configuring {@link consumeLaunchQueue}. */
export type ConsumeLaunchQueueOptions<TPayload extends SessionPayload = string> = {
  readonly window?: { readonly launchQueue?: LaunchQueueLike };
  readonly fallbackName?: string;
} & ([TPayload] extends [string]
  ? {
      readonly readPayload?: LaunchPayloadReader<TPayload>;
    }
  : {
      readonly readPayload: LaunchPayloadReader<TPayload>;
    });

/** Options configuring {@link BrowserSessionEnv}. */
export interface BrowserSessionEnvOptions<TPayload extends SessionPayload = string> {
  readonly tabStorageKey?: string;
  readonly lockPrefix?: string;
  readonly docQueryParam?: string;
  readonly readLaunchPayload?: LaunchPayloadReader<TPayload>;
}

interface LockManagerWithQuery {
  request(
    name: string,
    options: { readonly ifAvailable?: boolean },
    callback: (lock: unknown | null) => Promise<void>,
  ): Promise<void>;
  query?: () => Promise<{ readonly held?: readonly { readonly name?: string }[] }>;
}

function normalizeLaunchFile(file: {
  readonly name?: string;
  readonly lastModified?: number;
  readonly size?: number;
  text?: () => Promise<string>;
  arrayBuffer?: () => Promise<ArrayBuffer>;
}): LaunchQueueFileLike {
  return {
    name: file.name,
    lastModified: file.lastModified,
    size: file.size,
    text: () => {
      if (typeof file.text !== 'function') {
        return Promise.reject(new Error('Launched file does not implement text().'));
      }
      return file.text();
    },
    arrayBuffer: () => {
      if (typeof file.arrayBuffer !== 'function') {
        return Promise.reject(new Error('Launched file does not implement arrayBuffer().'));
      }
      return file.arrayBuffer();
    },
  };
}

function extractLaunchFileMeta(
  file: {
    readonly name?: string;
    readonly lastModified?: number;
    readonly size?: number;
  },
  handleName: string,
): SessionFileMeta {
  return {
    name: file.name ?? handleName,
    ...(file.lastModified !== undefined ? { lastModified: file.lastModified } : {}),
    ...(file.size !== undefined ? { size: file.size } : {}),
  };
}

/**
 * Registers a PWA `window.launchQueue` consumer for OS file-handler opens.
 *
 * Binary `Uint8Array` consumers must provide `options.readPayload` so binary bytes
 * are never silently coerced via `file.text()`.
 */
export function consumeLaunchQueue<TPayload extends SessionPayload = string>(
  onFiles: (files: readonly OpenedSessionFile<TPayload>[]) => void,
  ...args: [TPayload] extends [string]
    ? [options?: ConsumeLaunchQueueOptions<TPayload>]
    : [options: ConsumeLaunchQueueOptions<TPayload>]
): () => void {
  const options = args[0] as
    | {
        readonly window?: { readonly launchQueue?: LaunchQueueLike };
        readonly fallbackName?: string;
        readonly readPayload?: LaunchPayloadReader<TPayload>;
      }
    | undefined;
  const win =
    options?.window ??
    (typeof window !== 'undefined'
      ? (window as unknown as { readonly launchQueue?: LaunchQueueLike })
      : undefined);
  let active = true;
  if (!win?.launchQueue || typeof win.launchQueue.setConsumer !== 'function') {
    return () => {
      active = false;
    };
  }

  const readPayload = options?.readPayload;
  const fallbackName = options?.fallbackName ?? 'opened-file';

  win.launchQueue.setConsumer(async (params) => {
    if (!active || !params?.files?.length) return;
    const opened: OpenedSessionFile<TPayload>[] = [];
    for (const handle of params.files) {
      if (typeof handle.getFile !== 'function') continue;
      const rawFile = await handle.getFile();
      const normalizedFile = normalizeLaunchFile(rawFile);
      const content = readPayload
        ? await readPayload(normalizedFile)
        : ((await normalizedFile.text()) as TPayload);
      opened.push({
        name: handle.name || rawFile.name || fallbackName,
        content,
        handle: handle as unknown as AppFileHandle<TPayload>,
        fileMeta: extractLaunchFileMeta(rawFile, handle.name),
      });
    }
    if (active && opened.length > 0) {
      onFiles(opened);
    }
  });

  return () => {
    active = false;
  };
}

/**
 * Browser implementation of {@link SessionEnvLike} using `window.location`,
 * `history.replaceState`, `sessionStorage`, `navigator.locks`, `BroadcastChannel`,
 * `visibilitychange`/`pagehide`, and `launchQueue`.
 */
export class BrowserSessionEnv<
  TPayload extends SessionPayload = string,
> implements SessionEnvLike<TPayload> {
  private readonly tabStorageKey: string;
  private readonly lockPrefix: string;
  private readonly docQueryParam: string;
  private readonly readLaunchPayload?: LaunchPayloadReader<TPayload>;

  constructor(
    ...args: [TPayload] extends [string]
      ? [options?: BrowserSessionEnvOptions<TPayload>]
      : [
          options: BrowserSessionEnvOptions<TPayload> & {
            readonly readLaunchPayload: LaunchPayloadReader<TPayload>;
          },
        ]
  ) {
    const options = args[0];
    this.tabStorageKey = options?.tabStorageKey ?? DEFAULT_TAB_STORAGE_KEY;
    this.lockPrefix = options?.lockPrefix ?? DEFAULT_DOC_LOCK_PREFIX;
    this.docQueryParam = options?.docQueryParam ?? DEFAULT_DOC_QUERY_PARAM;
    this.readLaunchPayload = options?.readLaunchPayload;
  }

  /** Reads the configured document query parameter from `window.location.search`. */
  public getDocIdFromUrl(): string | null {
    if (typeof window === 'undefined' || !window.location) return null;
    const params = parseSearchParams(window.location.search);
    const value = params.get(this.docQueryParam)?.trim();
    return value ? value : null;
  }

  /** Replaces the document query parameter (or removes it when `null`) without adding history entries. */
  public replaceDocQueryParam(docId: string | null): void {
    if (typeof window === 'undefined' || !window.location) return;
    const params = parseSearchParams(window.location.search);
    if (docId) {
      params.set(this.docQueryParam, docId);
    } else {
      params.delete(this.docQueryParam);
    }
    syncBrowserQueryString(formatQueryString(params), 'replace');
  }

  /** Reads the tab-scoped document ID from `sessionStorage`. */
  public getTabDocId(): string | null {
    try {
      if (typeof window === 'undefined' || !window.sessionStorage) return null;
      const value = window.sessionStorage.getItem(this.tabStorageKey)?.trim();
      return value ? value : null;
    } catch {
      return null;
    }
  }

  /** Writes the tab-scoped document ID to `sessionStorage`. */
  public setTabDocId(docId: string): void {
    try {
      if (typeof window === 'undefined' || !window.sessionStorage) return;
      window.sessionStorage.setItem(this.tabStorageKey, docId);
    } catch {
      // Ignore storage access errors in restricted frames
    }
  }

  /** Clears the tab-scoped document ID from `sessionStorage`. */
  public clearTabDocId(): void {
    try {
      if (typeof window === 'undefined' || !window.sessionStorage) return;
      window.sessionStorage.removeItem(this.tabStorageKey);
    } catch {
      // Ignore storage access errors in restricted frames
    }
  }

  /**
   * Acquires a non-blocking Web Lock (`<lockPrefix><docId>`) with `{ ifAvailable: true }`.
   * Resolves immediately when unavailable so duplicate tabs trigger conflict UI rather than hanging.
   */
  public async acquireDocLock(docId: string): Promise<DocLockLease> {
    const locks =
      typeof navigator !== 'undefined'
        ? (navigator as unknown as { readonly locks?: LockManagerWithQuery }).locks
        : undefined;
    if (!locks || typeof locks.request !== 'function') {
      return { acquired: true, release: () => {} };
    }

    return new Promise<DocLockLease>((resolveLease) => {
      let settled = false;
      let releaseHold: (() => void) | null = null;
      const lockName = `${this.lockPrefix}${docId}`;

      void locks
        .request(lockName, { ifAvailable: true }, (lock) => {
          if (!lock) {
            if (!settled) {
              settled = true;
              resolveLease({ acquired: false, release: () => {} });
            }
            return Promise.resolve();
          }

          return new Promise<void>((resolveHold) => {
            releaseHold = () => {
              resolveHold();
            };
            if (!settled) {
              settled = true;
              resolveLease({
                acquired: true,
                release: () => {
                  releaseHold?.();
                  releaseHold = null;
                },
              });
            }
          });
        })
        .catch(() => {
          if (!settled) {
            settled = true;
            resolveLease({ acquired: true, release: () => {} });
          }
        });
    });
  }

  /**
   * Returns document IDs currently locked by active tabs via `navigator.locks.query()`
   * with graceful fallback when `locks.query` is unsupported.
   */
  public async queryOpenDocIds(): Promise<ReadonlySet<string>> {
    const openIds = new Set<string>();
    const locks =
      typeof navigator !== 'undefined'
        ? (navigator as unknown as { readonly locks?: LockManagerWithQuery }).locks
        : undefined;

    if (locks && typeof locks.query === 'function') {
      try {
        const snapshot = await locks.query();
        for (const heldLock of snapshot.held ?? []) {
          if (heldLock.name?.startsWith(this.lockPrefix)) {
            openIds.add(heldLock.name.slice(this.lockPrefix.length));
          }
        }
      } catch {
        // Fallback cleanly to BroadcastChannel presence tracking
      }
    }

    return openIds;
  }

  /** Opens a `BroadcastChannel` for cross-tab presence & lock takeover signaling. */
  public openBroadcastChannel(
    channelName: string,
    onMessage: (message: SessionBroadcastMessage) => void,
  ): SessionChannelHandle | null {
    if (typeof BroadcastChannel === 'undefined') {
      return null;
    }
    const channel = new BroadcastChannel(channelName);
    channel.onmessage = (event: MessageEvent<SessionBroadcastMessage>) => {
      if (event?.data && typeof event.data === 'object') {
        onMessage(event.data);
      }
    };
    return {
      postMessage: (message) => channel.postMessage(message),
      close: () => channel.close(),
    };
  }

  /** Registers a `document` `visibilitychange` listener firing when hidden. */
  public onVisibilityHide(callback: () => void): () => void {
    if (typeof document === 'undefined') return () => {};
    const handler = () => {
      if (document.visibilityState === 'hidden') {
        callback();
      }
    };
    document.addEventListener('visibilitychange', handler);
    return () => {
      document.removeEventListener('visibilitychange', handler);
    };
  }

  /** Registers a `window` `pagehide` listener for immediate pre-unload flush. */
  public onPageHide(callback: () => void): () => void {
    if (typeof window === 'undefined') return () => {};
    window.addEventListener('pagehide', callback);
    return () => {
      window.removeEventListener('pagehide', callback);
    };
  }

  /** Registers PWA `launchQueue` file-handler consumption. */
  public consumeLaunchQueue(
    onFiles: (files: readonly OpenedSessionFile<TPayload>[]) => void,
  ): () => void {
    if (this.readLaunchPayload) {
      return consumeLaunchQueue<TPayload>(onFiles, {
        readPayload: this.readLaunchPayload,
      } as ConsumeLaunchQueueOptions<TPayload>);
    }
    return consumeLaunchQueue(
      onFiles as unknown as (files: readonly OpenedSessionFile<string>[]) => void,
    ) as () => void;
  }
}
