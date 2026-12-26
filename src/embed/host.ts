// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Browser host controller (`EmbedHost`) managing `<iframe sandbox>` handshake,
 * strict `event.source` + `event.origin` verification, `MessageChannel` port transfer,
 * unknown message tolerance, RPC dispatch with `ArrayBuffer` transferables, and cleanup.
 *
 * Evaluates zero DOM globals at module load time so `stagebus/embed` can be imported safely in Node.
 */

import { isRecord } from '../contracts/validation-types.js';
import { normalizeEmbedOrigin } from './origin.js';
import {
  EMBED_PROTOCOL_VERSION,
  EmbedRpcError,
  type EmbedApplyModelSpecsParams,
  type EmbedApplyModelSpecsResult,
  type EmbedDocumentActionMessage,
  type EmbedDocumentsUpdatedMessage,
  type EmbedHostPortMessage,
  type EmbedInitMessage,
  type EmbedInitPayload,
  type EmbedReadyMessage,
  type EmbedRequestAssetParams,
  type EmbedRequestAssetResult,
  type EmbedRpcMethod,
  type EmbedRpcResponseMessage,
  type EmbedSaveParams,
  type EmbedSaveResult,
  type EmbedTheme,
  type EmbedUpdateSummaryParams,
  type EmbedUpdateSummaryResult,
  type EmbedUploadAssetParams,
  type EmbedUploadAssetResult,
  type HostCatalogContext,
} from './types.js';
import { validateEmbedMessage } from './validate.js';

/** Minimal structural target interface for an embedded `iframe.contentWindow`. */
export interface EmbedWindowPostTarget {
  postMessage(message: unknown, targetOrigin: string, transfer?: Transferable[]): void;
}

/** Minimal structural interface for an `HTMLIFrameElement` managed by {@link EmbedHost}. */
export interface EmbedIframeTarget {
  readonly contentWindow: EmbedWindowPostTarget | null;
}

/** Minimal structural interface for an incoming `MessageEvent` handled by host or guest. */
export interface EmbedIncomingMessageEvent {
  readonly origin: string;
  readonly source: unknown;
  readonly data: unknown;
  readonly ports?: readonly MessagePort[];
}

/** Minimal structural interface for the host `window` event target. */
export interface EmbedHostWindowTarget {
  addEventListener(type: 'message', listener: (event: EmbedIncomingMessageEvent) => void): void;
  removeEventListener(type: 'message', listener: (event: EmbedIncomingMessageEvent) => void): void;
}

/** Handlers implemented by the host application for guest-initiated events and RPCs. */
export interface EmbedHostHandlers {
  readonly getInitPayload: (
    ready: EmbedReadyMessage,
  ) => EmbedInitPayload | Promise<EmbedInitPayload>;
  readonly onRequestAsset?: (params: EmbedRequestAssetParams) => Promise<EmbedRequestAssetResult>;
  readonly onUploadAsset?: (params: EmbedUploadAssetParams) => Promise<EmbedUploadAssetResult>;
  readonly onSave?: (params: EmbedSaveParams) => Promise<EmbedSaveResult>;
  readonly onUpdateSummary?: (
    params: EmbedUpdateSummaryParams,
  ) => Promise<EmbedUpdateSummaryResult>;
  readonly onApplyModelSpecs?: (
    params: EmbedApplyModelSpecsParams,
  ) => Promise<EmbedApplyModelSpecsResult>;
  readonly onDirtyChanged?: (dirty: boolean) => void;
  readonly onToggleFullscreen?: () => void;
  readonly onDocumentAction?: (action: EmbedDocumentActionMessage) => void;
  readonly onConnected?: (ready: EmbedReadyMessage) => void;
  readonly onProtocolMismatch?: (ready: EmbedReadyMessage) => void;
  readonly onOriginRejected?: (origin: string) => void;
  readonly onError?: (error: unknown) => void;
}

/** Configuration options for {@link EmbedHost}. */
export interface EmbedHostOptions extends EmbedHostHandlers {
  /** Expected guest origin (e.g. `'https://stageplot.mkrsound.com'`). */
  readonly expectedOrigin: string;
  /** Target iframe element or lazy accessor returning the current iframe element. */
  readonly iframe?: EmbedIframeTarget | (() => EmbedIframeTarget | null | undefined);
  /** Host `window` target (defaults to global `window` when available). */
  readonly window?: EmbedHostWindowTarget;
  /** Timeout in milliseconds for host RPC handler execution (defaults to `30000`; `0` disables). */
  readonly rpcTimeoutMs?: number;
  /** Optional custom `MessageChannel` factory (defaults to `new MessageChannel()`). */
  readonly createMessageChannel?: () => MessageChannel;
  /** Start listening immediately on construction (defaults to `true`). */
  readonly autoStart?: boolean;
}

const DEFAULT_RPC_TIMEOUT_MS = 30_000;

function isArrayBufferValue(value: unknown): value is ArrayBuffer {
  if (value instanceof ArrayBuffer) return true;
  return Object.prototype.toString.call(value) === '[object ArrayBuffer]';
}

function resolveDefaultWindow(): EmbedHostWindowTarget | undefined {
  return typeof window !== 'undefined' ? (window as unknown as EmbedHostWindowTarget) : undefined;
}

/**
 * Host-side controller managing the `stagebus/embed` `MessageChannel` lifecycle for one
 * sandboxed guest `<iframe>`.
 */
export class EmbedHost {
  private readonly expectedOrigin: string;
  private readonly hostWindow: EmbedHostWindowTarget | undefined;
  private readonly rpcTimeoutMs: number;
  private readonly createMessageChannel: () => MessageChannel;
  private readonly handlers: EmbedHostHandlers;
  private iframeSource:
    EmbedIframeTarget | (() => EmbedIframeTarget | null | undefined) | undefined;
  private port: MessagePort | null = null;
  private disposed = false;
  private started = false;
  private connected = false;
  private sessionEpoch = 0;
  private readonly activeTimers = new Set<ReturnType<typeof setTimeout>>();

  /** Creates a new {@link EmbedHost} controller. */
  constructor(options: EmbedHostOptions) {
    const normalized = normalizeEmbedOrigin(options.expectedOrigin);
    if (!normalized) {
      throw new Error(`Invalid expectedOrigin for EmbedHost: "${options.expectedOrigin}".`);
    }
    this.expectedOrigin = normalized;
    this.iframeSource = options.iframe;
    this.hostWindow = options.window ?? resolveDefaultWindow();
    this.rpcTimeoutMs = options.rpcTimeoutMs ?? DEFAULT_RPC_TIMEOUT_MS;
    this.createMessageChannel = options.createMessageChannel ?? (() => new MessageChannel());
    this.handlers = options;

    if (options.autoStart !== false) {
      this.start();
    }
  }

  /** Whether the `MessagePort` handshake has completed and is active. */
  get isConnected(): boolean {
    return this.connected && !this.disposed && this.port !== null;
  }

  /** Attaches or replaces the target iframe element reference. */
  attachIframe(iframe: EmbedIframeTarget | (() => EmbedIframeTarget | null | undefined)): void {
    this.iframeSource = iframe;
  }

  /** Begins listening for the guest `'ready'` handshake message on the host window. */
  start(): void {
    if (this.disposed || this.started || !this.hostWindow) return;
    this.started = true;
    this.hostWindow.addEventListener('message', this.handleWindowMessage);
  }

  /** Pushes an updated {@link HostCatalogContext} to the connected guest. */
  sendCatalogUpdated(catalogContext: HostCatalogContext): boolean {
    return this.postToGuest({ type: 'catalog-updated', catalogContext });
  }

  /** Pushes a theme change (`'dark'` or `'light'`) to the connected guest. */
  sendThemeChanged(theme: EmbedTheme): boolean {
    return this.postToGuest({ type: 'theme-changed', theme });
  }

  /** Forwards an imported document file (`filename`, `text`) to the connected guest. */
  sendImportDocument(filename: string, text: string): boolean {
    return this.postToGuest({ type: 'import-document', filename, text });
  }

  /** Requests the connected guest to save its current document to the host. */
  requestSave(): boolean {
    return this.postToGuest({ type: 'request-save' });
  }

  /** Requests the connected guest to trigger its print / tech-pack dialog. */
  requestPrint(): boolean {
    return this.postToGuest({ type: 'request-print' });
  }

  /** Pushes an updated sibling document list, active ID, and management permission to the guest. */
  sendDocumentsUpdated(payload: Omit<EmbedDocumentsUpdatedMessage, 'type'>): boolean {
    return this.postToGuest({ type: 'documents-updated', ...payload });
  }

  /** Tears down listeners, closes the active `MessagePort`, and clears pending timers. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.sessionEpoch += 1;
    if (this.started && this.hostWindow) {
      this.hostWindow.removeEventListener('message', this.handleWindowMessage);
      this.started = false;
    }
    this.closePort();
    for (const timer of this.activeTimers) {
      clearTimeout(timer);
    }
    this.activeTimers.clear();
  }

  private getIframeContentWindow(): EmbedWindowPostTarget | null {
    const target =
      typeof this.iframeSource === 'function' ? this.iframeSource() : this.iframeSource;
    return target?.contentWindow ?? null;
  }

  private closePort(): void {
    if (this.port) {
      this.port.onmessage = null;
      this.port.close();
      this.port = null;
    }
    this.connected = false;
  }

  private postToGuest(message: EmbedHostPortMessage, transfer?: Transferable[]): boolean {
    if (this.disposed || !this.port) return false;
    if (transfer && transfer.length > 0) {
      this.port.postMessage(message, transfer);
    } else {
      this.port.postMessage(message);
    }
    return true;
  }

  private readonly handleWindowMessage = (event: EmbedIncomingMessageEvent): void => {
    if (this.disposed) return;
    const iframeWindow = this.getIframeContentWindow();
    if (!iframeWindow || event.source !== iframeWindow) return;

    const eventOrigin = normalizeEmbedOrigin(event.origin);
    if (eventOrigin !== this.expectedOrigin) {
      this.handlers.onOriginRejected?.(event.origin);
      return;
    }

    if (!isRecord(event.data) || event.data.type !== 'ready') {
      return;
    }
    const parsed = validateEmbedMessage(event.data);
    if (!parsed.valid || parsed.value.type !== 'ready') {
      return;
    }
    void this.handleReadyMessage(parsed.value, iframeWindow);
  };

  private async handleReadyMessage(
    readyMsg: EmbedReadyMessage,
    iframeWindow: EmbedWindowPostTarget,
  ): Promise<void> {
    if (!readyMsg.supportedProtocolVersions.includes(EMBED_PROTOCOL_VERSION)) {
      this.closePort();
      this.handlers.onProtocolMismatch?.(readyMsg);
      return;
    }

    const epoch = ++this.sessionEpoch;
    this.closePort();

    let initPayload: EmbedInitPayload;
    try {
      initPayload = await this.handlers.getInitPayload(readyMsg);
    } catch (error) {
      this.handlers.onError?.(error);
      return;
    }

    if (this.disposed || epoch !== this.sessionEpoch) {
      return;
    }
    const currentIframeWindow = this.getIframeContentWindow();
    if (!currentIframeWindow || currentIframeWindow !== iframeWindow) {
      return;
    }

    const channel = this.createMessageChannel();
    this.port = channel.port1;
    this.port.onmessage = (portEvent) => {
      this.handlePortMessage(portEvent.data, epoch);
    };
    this.port.start?.();
    this.connected = true;

    const initMsg: EmbedInitMessage = {
      type: 'init',
      protocolVersion: EMBED_PROTOCOL_VERSION,
      ...initPayload,
    };
    iframeWindow.postMessage(initMsg, this.expectedOrigin, [channel.port2]);
    this.handlers.onConnected?.(readyMsg);
  }

  private handlePortMessage(data: unknown, epoch: number): void {
    if (this.disposed || epoch !== this.sessionEpoch) return;
    if (!isRecord(data) || typeof data.type !== 'string') return;

    switch (data.type) {
      case 'dirty-changed':
        if (typeof data.dirty === 'boolean') {
          this.handlers.onDirtyChanged?.(data.dirty);
        }
        return;
      case 'toggle-fullscreen':
        this.handlers.onToggleFullscreen?.();
        return;
      case 'document-action': {
        const parsed = validateEmbedMessage({ ...data, type: 'document-action' });
        if (parsed.valid && parsed.value.type === 'document-action') {
          this.handlers.onDocumentAction?.(parsed.value);
        } else if (!parsed.valid) {
          this.handlers.onError?.(
            new Error(
              `Invalid document-action payload: ${parsed.issues.map((i) => `${i.path}: ${i.message}`).join('; ')}`,
            ),
          );
        }
        return;
      }
      case 'rpc-request':
        void this.handleRpcRequest(data, epoch);
        return;
      default:
        // Forward-compatible tolerance: ignore unrecognized message types within protocol v1.
        return;
    }
  }

  private async handleRpcRequest(raw: Record<string, unknown>, epoch: number): Promise<void> {
    const requestId = typeof raw.requestId === 'string' ? raw.requestId : '';
    const parsed = validateEmbedMessage(raw);
    if (!parsed.valid || parsed.value.type !== 'rpc-request') {
      if (requestId) {
        this.sendRpcError(
          requestId,
          epoch,
          'INVALID_PAYLOAD',
          parsed.issues.map((i) => `${i.path}: ${i.message}`).join('; ') || 'Invalid RPC request.',
        );
      }
      return;
    }

    const { method, payload } = parsed.value;
    let settled = false;
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;

    if (this.rpcTimeoutMs > 0) {
      timeoutHandle = setTimeout(() => {
        if (settled) return;
        settled = true;
        if (timeoutHandle) this.activeTimers.delete(timeoutHandle);
        this.sendRpcError(
          parsed.value.type === 'rpc-request' ? parsed.value.requestId : requestId,
          epoch,
          'TIMEOUT',
          `Host handler for "${method}" timed out after ${this.rpcTimeoutMs} ms.`,
        );
      }, this.rpcTimeoutMs);
      this.activeTimers.add(timeoutHandle);
    }

    try {
      const result = await this.dispatchRpc(method, payload);
      if (settled) return;
      settled = true;
      if (this.disposed || epoch !== this.sessionEpoch) return;

      const transfer: Transferable[] = [];
      if (method === 'request-asset' && isRecord(result) && isArrayBufferValue(result.bytes)) {
        transfer.push(result.bytes);
      }
      const response: EmbedRpcResponseMessage = {
        type: 'rpc-response',
        requestId: parsed.value.requestId,
        ok: true,
        result,
      };
      this.postToGuest(response, transfer);
    } catch (error) {
      if (settled) return;
      settled = true;
      const code = error instanceof EmbedRpcError ? error.code : 'HOST_ERROR';
      const message = error instanceof Error ? error.message : String(error);
      this.sendRpcError(parsed.value.requestId, epoch, code, message);
    } finally {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
        this.activeTimers.delete(timeoutHandle);
      }
    }
  }

  private async dispatchRpc(method: EmbedRpcMethod, payload: unknown): Promise<unknown> {
    switch (method) {
      case 'request-asset': {
        if (!this.handlers.onRequestAsset) {
          throw new EmbedRpcError('UNSUPPORTED_METHOD', 'Host does not handle request-asset.');
        }
        return this.handlers.onRequestAsset(payload as EmbedRequestAssetParams);
      }
      case 'upload-asset': {
        if (!this.handlers.onUploadAsset) {
          throw new EmbedRpcError('UNSUPPORTED_METHOD', 'Host does not handle upload-asset.');
        }
        return this.handlers.onUploadAsset(payload as EmbedUploadAssetParams);
      }
      case 'save': {
        if (!this.handlers.onSave) {
          throw new EmbedRpcError('UNSUPPORTED_METHOD', 'Host does not handle save.');
        }
        return this.handlers.onSave(payload as EmbedSaveParams);
      }
      case 'update-summary': {
        if (!this.handlers.onUpdateSummary) {
          throw new EmbedRpcError('UNSUPPORTED_METHOD', 'Host does not handle update-summary.');
        }
        return this.handlers.onUpdateSummary(payload as EmbedUpdateSummaryParams);
      }
      case 'apply-model-specs': {
        if (!this.handlers.onApplyModelSpecs) {
          throw new EmbedRpcError('UNSUPPORTED_METHOD', 'Host does not handle apply-model-specs.');
        }
        return this.handlers.onApplyModelSpecs(payload as EmbedApplyModelSpecsParams);
      }
    }
  }

  private sendRpcError(requestId: string, epoch: number, code: string, message: string): void {
    if (this.disposed || epoch !== this.sessionEpoch) return;
    this.postToGuest({
      type: 'rpc-response',
      requestId,
      ok: false,
      error: { code, message },
    });
  }
}
