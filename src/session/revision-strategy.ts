// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Pluggable disk revision strategies (`content_hash` and `opaque_etag`) for
 * external file change detection in `DocumentSessionManager`.
 */

import { computePayloadHash } from './hash.js';
import type { SessionPayload } from './session-types.js';

/** File metadata stats used by revision strategies (primarily `opaque_etag`). */
export interface SessionFileMeta {
  readonly name?: string;
  readonly lastModified?: number;
  readonly size?: number;
}

/**
 * Pluggable strategy computing and comparing file revisions to detect external disk changes.
 */
export interface SessionRevisionStrategy<TPayload extends SessionPayload = SessionPayload> {
  readonly kind: 'content_hash' | 'opaque_etag';
  computeRevision(
    payload: TPayload | undefined,
    fileMeta?: SessionFileMeta,
  ): Promise<string> | string;
  revisionsMatch(a: string | null | undefined, b: string | null | undefined): boolean;
}

function revisionsMatchStrict(a: string | null | undefined, b: string | null | undefined): boolean {
  return Boolean(a && b && a === b);
}

/**
 * Creates a content-hash revision strategy using `computePayloadHash` by default.
 * Throws if `computeRevision` is invoked with `payload === undefined`.
 */
export function createContentHashRevisionStrategy<TPayload extends SessionPayload = SessionPayload>(
  hashFn?: (payload: TPayload) => Promise<string> | string,
): SessionRevisionStrategy<TPayload> {
  return {
    kind: 'content_hash',
    computeRevision(payload: TPayload | undefined): Promise<string> | string {
      if (payload === undefined) {
        throw new Error('Content-hash revision strategy requires a defined payload.');
      }
      return hashFn ? hashFn(payload) : computePayloadHash(payload);
    },
    revisionsMatch: revisionsMatchStrict,
  };
}

/**
 * Creates an opaque-etag revision strategy using file metadata (`lastModified`, `size`)
 * when available, falling back to `computePayloadHash(payload)` or `'etag:unknown'`.
 */
export function createOpaqueEtagRevisionStrategy<TPayload extends SessionPayload = SessionPayload>(
  getEtag?: (
    fileMeta: SessionFileMeta | undefined,
    payload: TPayload | undefined,
  ) => Promise<string> | string,
): SessionRevisionStrategy<TPayload> {
  return {
    kind: 'opaque_etag',
    computeRevision(
      payload: TPayload | undefined,
      fileMeta?: SessionFileMeta,
    ): Promise<string> | string {
      if (getEtag) {
        return getEtag(fileMeta, payload);
      }
      if (fileMeta?.lastModified !== undefined || fileMeta?.size !== undefined) {
        return `etag:${fileMeta.lastModified ?? 0}:${fileMeta.size ?? 0}`;
      }
      if (payload !== undefined) {
        return computePayloadHash(payload);
      }
      return 'etag:unknown';
    },
    revisionsMatch: revisionsMatchStrict,
  };
}
