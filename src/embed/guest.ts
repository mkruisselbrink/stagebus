// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Browser guest controller (`EmbedGuest`) emitting `'ready'`, verifying host origin via
 * `isEmbedOriginAllowed`, receiving the `MessagePort`, tolerating unknown message types,
 * and correlating typed RPCs with timeouts and `ArrayBuffer` transferables.
 *
 * Evaluates zero DOM globals at module load time so `stagebus/embed` can be imported safely in Node.
 */

import { isRecord } from '../contracts/validation-types.js';
import type { EmbedIncomingMessageEvent, EmbedWindowPostTarget } from './host.js';
import {
  DEFAULT_EMBED_PRODUCTION_ORIGINS,
  isEmbedOriginAllowed,
  normalizeEmbedOrigin,
} from './origin.js';
import {
  EMBED_PROTOCOL_VERSION,
  EmbedRpcError,
  SUPPORTED_EMBED_PROTOCOL_VERSIONS,
  type EmbedAppKind,
  type EmbedApplyModelSpecsParams,
  type EmbedApplyModelSpecsResult,
  type EmbedDocumentActionType,
  type EmbedDocumentsUpdatedMessage,
  type EmbedGuestPortMessage,
  type EmbedInitMessage,
  type EmbedReadyMessage,
  type EmbedRequestAssetResult,
  type EmbedRpcMethod,
  type EmbedRpcMethodMap,
  type EmbedSaveParams,
  type EmbedSaveResult,
  type EmbedTheme,
  type EmbedUpdateSummaryParams,
  type EmbedUpdateSummaryResult,
  type EmbedUploadAssetParams,
  type EmbedUploadAssetResult,
  type HostCatalogContext,
} from './types.js';
import { validateEmbedMessage, validateHostCatalogContext } from './validate.js';

/** Minimal structural interface for the guest `window` object. */
export interface EmbedGuestWindowTarget {
  readonly parent?: EmbedWindowPostTarget | null;
  addEventListener(type: 'message', listener: (event: EmbedIncomingMessageEvent) => void): void;
  removeEventListener(type: 'message', listener: (event: EmbedIncomingMessageEvent) => void): void;
}

/** Handlers and lifecycle callbacks for {@link EmbedGuest}. */
export interface EmbedGuestHandlers {
  readonly onInit?: (init: EmbedInitMessage, hostOrigin: string) => void;
  readonly onCatalogUpdated?: (catalogContext: HostCatalogContext) => void;
  readonly onThemeChanged?: (theme: EmbedTheme) => void;
  readonly onImportDocument?: (payload: {
    readonly filename: string;
    readonly text: string;
  }) => void;
  readonly onRequestSave?: () => void;
  readonly onRequestPrint?: () => void;
  readonly onDocumentsUpdated?: (payload: EmbedDocumentsUpdatedMessage) => void;
  readonly onOriginRejected?: (origin: string) => void;
  readonly onError?: (error: unknown) => void;
}

/** Configuration options for {@link EmbedGuest}. */
export interface EmbedGuestOptions extends EmbedGuestHandlers {
  readonly appKind: EmbedAppKind;
  readonly appVersion?: string;
  /** True when this guest renders an in-embed document switcher and handles `documents-updated`. */
  readonly supportsDocumentSwitching?: boolean;
  /** Explicit allowlist of permitted host origins (defaults to `DEFAULT_EMBED_PRODUCTION_ORIGINS`). */
  readonly allowedHostOrigins?: readonly string[];
  /** Permit `http(s)://localhost:*` and `127.0.0.1:*` host origins (dev only; defaults to `false`). */
  readonly allowLocalhost?: boolean;
  /** Target origin passed to `window.parent.postMessage` for the initial `'ready'` ping (defaults to `'*'`). */
  readonly readyTargetOrigin?: string;
  /** Timeout in milliseconds for guest-to-host RPCs (defaults to `30000`; `0` disables). */
  readonly rpcTimeoutMs?: number;
  /** Guest `window` target (defaults to global `window` when available). */
  readonly window?: EmbedGuestWindowTarget;
  /** Automatically attach listener and announce `'ready'` in constructor (defaults to `true`). */
  readonly autoStart?: boolean;
}

interface PendingRpc {
  readonly resolve: (value: unknown) => void;
  readonly reject: (reason: unknown) => void;
  readonly timer: ReturnType<typeof setTimeout> | null;
}

const DEFAULT_RPC_TIMEOUT_MS = 30_000;

function isArrayBufferValue(value: unknown): value is ArrayBuffer {
  if (value instanceof ArrayBuffer) return true;
  return Object.prototype.toString.call(value) === '[object ArrayBuffer]';
}

function resolveDefaultGuestWindow(): EmbedGuestWindowTarget | undefined {
  return typeof window !== 'undefined' ? (window as unknown as EmbedGuestWindowTarget) : undefined;
}

/**
 * Guest-side controller running inside an embedded SoundTools application `<iframe>`.
 */
export class EmbedGuest {
  private readonly appKind: EmbedAppKind;
  private readonly appVersion: string | undefined;
  private readonly supportsDocumentSwitching: boolean;
  private readonly allowedHostOrigins: readonly string[];
  private readonly allowLocalhost: boolean;
  private readonly readyTargetOrigin: string;
  private readonly rpcTimeoutMs: number;
  private readonly guestWindow: EmbedGuestWindowTarget | undefined;
  private readonly handlers: EmbedGuestHandlers;

  private port: MessagePort | null = null;
  private connectedHostOrigin: string | null = null;
  private started = false;
  private destroyed = false;
  private nextRequestSeq = 0;
  private readonly pendingRpcs = new Map<string, PendingRpc>();

  /** Creates a new {@link EmbedGuest} controller. */
  constructor(options: EmbedGuestOptions) {
    this.appKind = options.appKind;
    this.appVersion = options.appVersion;
    this.supportsDocumentSwitching = options.supportsDocumentSwitching ?? false;
    this.allowedHostOrigins = options.allowedHostOrigins ?? DEFAULT_EMBED_PRODUCTION_ORIGINS;
    this.allowLocalhost = options.allowLocalhost ?? false;
    this.readyTargetOrigin = options.readyTargetOrigin ?? '*';
    this.rpcTimeoutMs = options.rpcTimeoutMs ?? DEFAULT_RPC_TIMEOUT_MS;
    this.guestWindow = options.window ?? resolveDefaultGuestWindow();
    this.handlers = options;

    if (options.autoStart !== false) {
      this.start();
    }
  }

  /** Whether the `MessagePort` channel from the verified host is currently open. */
  get isConnected(): boolean {
    return !this.destroyed && this.port !== null;
  }

  /** Verified origin of the currently connected host, or `null` before handshake. */
  get hostOrigin(): string | null {
    return this.connectedHostOrigin;
  }

  /** Begins listening for host `'init'` and announces `'ready'` to `window.parent`. */
  start(): void {
    if (this.destroyed || this.started || !this.guestWindow) return;
    this.started = true;
    this.guestWindow.addEventListener('message', this.handleWindowMessage);

    const parent = this.guestWindow.parent;
    if (parent && parent !== (this.guestWindow as unknown)) {
      const readyMsg: EmbedReadyMessage = {
        type: 'ready',
        protocolVersion: EMBED_PROTOCOL_VERSION,
        supportedProtocolVersions: [...SUPPORTED_EMBED_PROTOCOL_VERSIONS],
        appKind: this.appKind,
        ...(this.appVersion ? { appVersion: this.appVersion } : {}),
        ...(this.supportsDocumentSwitching ? { supportsDocumentSwitching: true } : {}),
      };
      parent.postMessage(readyMsg, this.readyTargetOrigin);
    }
  }

  /** Notifies the host whether the guest document has unsaved changes. */
  setDirty(dirty: boolean): boolean {
    return this.postToHost({ type: 'dirty-changed', dirty });
  }

  /** Requests the host to toggle fullscreen presentation of the embedded frame. */
  toggleFullscreen(): boolean {
    return this.postToHost({ type: 'toggle-fullscreen' });
  }

  /** Requests the host to select, create, rename, or delete an embedded sibling document. */
  requestDocumentAction(action: EmbedDocumentActionType, documentId?: string): boolean {
    const trimmedId = documentId?.trim();
    if (action === 'select' && !trimmedId) {
      return false;
    }
    if (documentId !== undefined && !trimmedId) {
      return false;
    }
    return this.postToHost({
      type: 'document-action',
      action,
      ...(trimmedId ? { documentId: trimmedId } : {}),
    });
  }

  /** Requests a binary asset (e.g. underlay image or speaker file) from the host. */
  requestAsset(assetId: string): Promise<EmbedRequestAssetResult> {
    return this.callRpc('request-asset', { assetId });
  }

  /** Uploads a binary asset to the host using zero-copy `ArrayBuffer` transfer. */
  uploadAsset(params: EmbedUploadAssetParams): Promise<EmbedUploadAssetResult> {
    const transfer = isArrayBufferValue(params.bytes) ? [params.bytes] : [];
    return this.callRpc('upload-asset', params, transfer);
  }

  /** Saves the document, summary, and optional derived exports to the host. */
  save(params: EmbedSaveParams): Promise<EmbedSaveResult> {
    return this.callRpc('save', params);
  }

  /** Refreshes the host's stored summary and derived exports without modifying document JSON. */
  updateSummary(params: EmbedUpdateSummaryParams): Promise<EmbedUpdateSummaryResult> {
    return this.callRpc('update-summary', params);
  }

  /** Pushes derived acoustic specifications back to a host equipment catalog model. */
  applyModelSpecs(params: EmbedApplyModelSpecsParams): Promise<EmbedApplyModelSpecsResult> {
    return this.callRpc('apply-model-specs', params);
  }

  /** Tears down listeners, closes the `MessagePort`, and rejects pending RPCs. */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.started && this.guestWindow) {
      this.guestWindow.removeEventListener('message', this.handleWindowMessage);
      this.started = false;
    }
    this.rejectAllPending('DISPOSED', 'EmbedGuest destroyed.');
    this.closePort();
  }

  private closePort(): void {
    if (this.port) {
      this.port.onmessage = null;
      this.port.close();
      this.port = null;
    }
    this.connectedHostOrigin = null;
  }

  private rejectAllPending(code: string, message: string): void {
    for (const [requestId, entry] of this.pendingRpcs.entries()) {
      if (entry.timer) clearTimeout(entry.timer);
      this.pendingRpcs.delete(requestId);
      entry.reject(new EmbedRpcError(code, message));
    }
  }

  private postToHost(message: EmbedGuestPortMessage, transfer?: Transferable[]): boolean {
    if (this.destroyed || !this.port) return false;
    if (transfer && transfer.length > 0) {
      this.port.postMessage(message, transfer);
    } else {
      this.port.postMessage(message);
    }
    return true;
  }

  private callRpc<M extends EmbedRpcMethod>(
    method: M,
    payload: EmbedRpcMethodMap[M]['params'],
    transfer?: Transferable[],
  ): Promise<EmbedRpcMethodMap[M]['result']> {
    if (this.destroyed || !this.port) {
      return Promise.reject(
        new EmbedRpcError('NOT_CONNECTED', `Cannot invoke "${method}" before embed handshake.`),
      );
    }
    const requestId = `rpc-${++this.nextRequestSeq}`;
    return new Promise<EmbedRpcMethodMap[M]['result']>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      if (this.rpcTimeoutMs > 0) {
        timer = setTimeout(() => {
          const entry = this.pendingRpcs.get(requestId);
          if (!entry) return;
          this.pendingRpcs.delete(requestId);
          entry.reject(
            new EmbedRpcError(
              'TIMEOUT',
              `RPC "${method}" timed out after ${this.rpcTimeoutMs} ms.`,
            ),
          );
        }, this.rpcTimeoutMs);
      }

      this.pendingRpcs.set(requestId, {
        resolve: resolve as (value: unknown) => void,
        reject,
        timer,
      });

      const ok = this.postToHost(
        {
          type: 'rpc-request',
          requestId,
          method,
          payload,
        },
        transfer,
      );
      if (!ok) {
        const entry = this.pendingRpcs.get(requestId);
        if (entry) {
          if (entry.timer) clearTimeout(entry.timer);
          this.pendingRpcs.delete(requestId);
        }
        reject(new EmbedRpcError('NOT_CONNECTED', `Cannot post RPC "${method}".`));
      }
    });
  }

  private readonly handleWindowMessage = (event: EmbedIncomingMessageEvent): void => {
    if (this.destroyed) return;
    if (!isEmbedOriginAllowed(event.origin, this.allowedHostOrigins, this.allowLocalhost)) {
      this.handlers.onOriginRejected?.(event.origin);
      return;
    }
    const parent = this.guestWindow?.parent;
    if (parent && event.source != null && event.source !== parent) {
      return;
    }
    if (!isRecord(event.data) || event.data.type !== 'init') {
      return;
    }

    const parsed = validateEmbedMessage(event.data);
    if (!parsed.valid || parsed.value.type !== 'init') {
      this.handlers.onError?.(
        new Error(
          `Invalid init payload: ${parsed.issues.map((i) => `${i.path}: ${i.message}`).join('; ')}`,
        ),
      );
      return;
    }
    const port = event.ports?.[0];
    if (!port) {
      this.handlers.onError?.(new Error('Embed init message missing transferred MessagePort.'));
      return;
    }

    this.rejectAllPending('SESSION_RESET', 'Embed channel re-initialized by host.');
    this.closePort();

    this.port = port;
    this.connectedHostOrigin = normalizeEmbedOrigin(event.origin) ?? event.origin;
    this.port.onmessage = (portEvent) => {
      this.handlePortMessage(portEvent.data);
    };
    this.port.start?.();
    this.handlers.onInit?.(parsed.value, this.connectedHostOrigin);
  };

  private handlePortMessage(data: unknown): void {
    if (this.destroyed) return;
    if (!isRecord(data) || typeof data.type !== 'string') return;

    switch (data.type) {
      case 'rpc-response':
        this.handleRpcResponse(data);
        return;
      case 'catalog-updated': {
        const res = validateHostCatalogContext(data.catalogContext);
        if (res.valid) {
          this.handlers.onCatalogUpdated?.(res.value);
        }
        return;
      }
      case 'theme-changed':
        if (data.theme === 'dark' || data.theme === 'light') {
          this.handlers.onThemeChanged?.(data.theme);
        }
        return;
      case 'import-document':
        if (
          typeof data.filename === 'string' &&
          data.filename.trim().length > 0 &&
          typeof data.text === 'string'
        ) {
          this.handlers.onImportDocument?.({ filename: data.filename, text: data.text });
        }
        return;
      case 'request-save':
        this.handlers.onRequestSave?.();
        return;
      case 'request-print':
        this.handlers.onRequestPrint?.();
        return;
      case 'documents-updated': {
        const parsed = validateEmbedMessage(data);
        if (parsed.valid && parsed.value.type === 'documents-updated') {
          this.handlers.onDocumentsUpdated?.(parsed.value);
        }
        return;
      }
      default:
        // Forward-compatible tolerance: ignore unrecognized message types within protocol v1.
        return;
    }
  }

  private handleRpcResponse(data: Record<string, unknown>): void {
    const requestId = typeof data.requestId === 'string' ? data.requestId : '';
    if (!requestId) return;
    const pending = this.pendingRpcs.get(requestId);
    if (!pending) return;

    this.pendingRpcs.delete(requestId);
    if (pending.timer) clearTimeout(pending.timer);

    if (data.ok === true) {
      pending.resolve(data.result);
      return;
    }
    if (isRecord(data.error)) {
      const code = typeof data.error.code === 'string' ? data.error.code : 'HOST_ERROR';
      const msg = typeof data.error.message === 'string' ? data.error.message : 'RPC failed.';
      pending.reject(new EmbedRpcError(code, msg));
      return;
    }
    pending.reject(new EmbedRpcError('INVALID_RESPONSE', 'Malformed RPC error response.'));
  }
}
