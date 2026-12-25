// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Cross-tab `BroadcastChannel` presence and takeover coordinator for `DocumentSessionManager`.
 */

import { createId } from '../utils/id.js';
import type {
  DocumentCodec,
  DraftRecord,
  DraftScope,
  DraftSummary,
  SessionChannelHandle,
  SessionEnvLike,
  SessionPayload,
} from './session-types.js';

/** Default `BroadcastChannel` name coordinating open document presence across browser tabs. */
export const DEFAULT_SESSION_CHANNEL = 'sbus-doc-sessions';

/** Callbacks invoked by {@link SessionPresenceTracker} when a peer tab acts on this tab's doc. */
export interface SessionPresenceCallbacks {
  readonly getActiveDocId: () => string | null;
  readonly isReadOnly: () => boolean;
  readonly onTakeoverRequested: () => void;
  readonly onPresenceChanged?: () => void;
}

/**
 * Tracks open document IDs across live browser tabs via `BroadcastChannel`
 * (`ping`/`pong`/`doc_opened`/`doc_closed`) and coordinates lock takeover requests.
 */
export class SessionPresenceTracker {
  private readonly tabId = createId('tab');
  private readonly channelName: string;
  private readonly peerDocs = new Map<string, string>();
  private channel: SessionChannelHandle | null = null;

  constructor(channelName: string = DEFAULT_SESSION_CHANNEL) {
    this.channelName = channelName;
  }

  /** Opens the `BroadcastChannel` and announces presence to sibling tabs. */
  public start<TPayload extends SessionPayload = string>(
    env: SessionEnvLike<TPayload>,
    callbacks: SessionPresenceCallbacks,
  ): void {
    this.channel = env.openBroadcastChannel(this.channelName, (msg) => {
      if (msg.senderId === this.tabId) return;
      if (msg.kind === 'ping') {
        this.channel?.postMessage({
          kind: 'pong',
          senderId: this.tabId,
          docId: callbacks.isReadOnly() ? null : callbacks.getActiveDocId(),
        });
      } else if (msg.kind === 'pong') {
        if (msg.docId) this.peerDocs.set(msg.senderId, msg.docId);
        else this.peerDocs.delete(msg.senderId);
        callbacks.onPresenceChanged?.();
      } else if (msg.kind === 'doc_opened') {
        this.peerDocs.set(msg.senderId, msg.docId);
        callbacks.onPresenceChanged?.();
      } else if (msg.kind === 'doc_closed') {
        this.peerDocs.delete(msg.senderId);
        callbacks.onPresenceChanged?.();
      } else if (msg.kind === 'takeover_request' && msg.docId === callbacks.getActiveDocId()) {
        callbacks.onTakeoverRequested();
      }
    });
    this.channel?.postMessage({ kind: 'ping', senderId: this.tabId });
  }

  /** Announces that this tab has acquired the edit lock for `docId`. */
  public announceOpened(docId: string): void {
    this.channel?.postMessage({ kind: 'doc_opened', senderId: this.tabId, docId });
  }

  /** Announces that this tab has released the edit lock for `docId`. */
  public announceClosed(docId: string): void {
    this.channel?.postMessage({ kind: 'doc_closed', senderId: this.tabId, docId });
  }

  /** Broadcasts a request for the current owner of `docId` to yield its lock. */
  public requestTakeover(docId: string): void {
    this.channel?.postMessage({ kind: 'takeover_request', senderId: this.tabId, docId });
  }

  /** Combines Web Lock query results and `BroadcastChannel` peer presence into a live docId set. */
  public async collectOpenDocIds<TPayload extends SessionPayload = string>(
    env: SessionEnvLike<TPayload>,
  ): Promise<Set<string>> {
    const lockIds = await env.queryOpenDocIds();
    return new Set<string>([...lockIds, ...this.peerDocs.values()]);
  }

  /** Projects IDB drafts matching `scope` into Start Picker summaries with live `openInOtherTab` badges. */
  public buildDraftSummaries<
    TDoc,
    TMeta = Record<string, unknown>,
    TPayload extends SessionPayload = string,
  >(
    drafts: readonly DraftRecord<TDoc, unknown, TPayload>[],
    openDocIds: ReadonlySet<string>,
    currentDocId: string | null,
    codec?: Pick<DocumentCodec<TDoc, TMeta, TPayload>, 'extractMetadata'>,
    scope: DraftScope = 'standalone',
  ): DraftSummary<TMeta>[] {
    return drafts
      .filter((draft) => (draft.scope ?? 'standalone') === scope)
      .map((draft) => {
        const metadata = codec?.extractMetadata?.(draft.document);
        return {
          docId: draft.docId,
          title: draft.title,
          dirty: draft.dirty,
          fileName: draft.fileName,
          updatedAt: draft.updatedAt,
          source: draft.source,
          scope: draft.scope ?? 'standalone',
          openInOtherTab: openDocIds.has(draft.docId) && draft.docId !== currentDocId,
          ...(metadata !== undefined ? { metadata } : {}),
        };
      });
  }

  /** Closes the underlying `BroadcastChannel` and clears peer tracking state. */
  public close(): void {
    this.channel?.close();
    this.channel = null;
    this.peerDocs.clear();
  }
}
