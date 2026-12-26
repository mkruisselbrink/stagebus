// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure zero-DOM contract types, protocol constants, readiness capability kinds,
 * host context descriptors, and discriminated RPC messages for `stagebus/embed`.
 */

import type { AcousticProfileSummary } from '../contracts/wss/types.js';
import type { CableRunDemand } from '../interconnect/matcher.js';
import type { ModelPort } from '../interconnect/types.js';

/** Current major protocol version for `stagebus/embed` host-guest communication. */
export const EMBED_PROTOCOL_VERSION = 1 as const;

/** Protocol versions supported by this `stagebus/embed` build. */
export const SUPPORTED_EMBED_PROTOCOL_VERSIONS: readonly number[] = [1];

/** Canonical cross-app reconciliation domain group identifiers for {@link LinkedModelDemand}. */
export const EMBED_DOMAIN_GROUPS = {
  PA_SPEAKERS: 'pa_speakers',
  SUBWOOFERS: 'subwoofers',
  STAGE_MONITORS: 'stage_monitors',
} as const;

/** Cross-app reconciliation domain group identifier. */
export type EmbedDomainGroup = (typeof EMBED_DOMAIN_GROUPS)[keyof typeof EMBED_DOMAIN_GROUPS];

/** Embedded application kind identifier. */
export type EmbedAppKind = 'stageplot' | 'speakersim';

/** Authoritative editability mode granted by the host. */
export type EmbedMode = 'edit' | 'view';

/** Theme propagated from host to embedded guest. */
export type EmbedTheme = 'dark' | 'light';

/** Static readiness capability kinds aligned with StageManifest's vocabulary. */
export type StaticReadinessCapabilityKind =
  | 'xlr-cable'
  | 'trs-cable'
  | 'nl4-speaker-cable'
  | 'adat-toslink'
  | 'cat-box-send'
  | 'cat-box-return'
  | 'shielded-cat6'
  | 'iec-c13-power'
  | 'powercon-power'
  | 'power-outlet'
  | 'mic-stand'
  | 'speaker-stand'
  | 'aa-battery'
  | '9v-battery';

/** Dynamic wireless channel readiness token (`wireless-mic-rx:<family>:<BAND>` or `wireless-iem-tx:<family>:<BAND>`). */
export type WirelessChannelCapabilityKind =
  `wireless-mic-rx:${string}:${string}` | `wireless-iem-tx:${string}:${string}`;

/** Canonical readiness capability kind aligned with StageManifest `vocabulary.ts`. */
export type ReadinessCapabilityKind = StaticReadinessCapabilityKind | WirelessChannelCapabilityKind;

/** Equipment model quantity demand emitted by an embedded document. */
export interface LinkedModelDemand {
  readonly modelId: string;
  readonly modelName?: string;
  readonly quantity: number;
  /** Optional cross-app reconciliation key (e.g. `'pa_speakers'` -> `max()` across stageplot & speakersim). */
  readonly domainGroup?: string;
}

/** Length-aware physical cable run demand emitted by an embedded document. */
export interface EmbeddedCableRunDemand extends CableRunDemand {
  /** Optional canonical readiness kind superseded when length-aware matching succeeds (e.g. `'xlr-cable'`). */
  readonly readinessKind?: ReadinessCapabilityKind | string;
  /** Optional quantity multiplier (defaults to `1`). */
  readonly quantity?: number;
}

/** Generic capability or wireless channel demand emitted by an embedded document. */
export interface CapabilityDemandEntry {
  readonly kind: ReadinessCapabilityKind | (string & {});
  readonly quantity: number;
  readonly label?: string;
  /** True when Stage Plot cable/stand rollup supersedes generic model requirements for this kind. */
  readonly supersedesGenericKind?: boolean;
}

/** Condensed preflight diagnostic highlight surfaced in StageManifest readiness panels. */
export interface EmbeddedPreflightHighlight {
  readonly severity: 'error' | 'warning' | 'info';
  readonly code: string;
  readonly title: string;
  readonly actName?: string;
}

/** Advisory identifying gear placed on a stage plot that is not yet linked to a catalog model. */
export interface UnlinkedGearAdvisory {
  readonly label: string;
  readonly entityKind: 'item' | 'patch_node' | 'route' | 'power_drop';
  readonly actName?: string;
  readonly reason?: string;
}

/** Structured demand & preflight summary persisted alongside an embedded document. */
export interface EventDemandSummary {
  readonly schemaVersion: 1;
  readonly appKind: EmbedAppKind;
  /** Monotonically incremented whenever summary rollup or preflight calculation changes. */
  readonly generatorVersion: number;
  readonly title: string;
  readonly actCount?: number;
  readonly actNames?: readonly string[];
  readonly linkedModelDemands: readonly LinkedModelDemand[];
  readonly cableRunDemands: readonly EmbeddedCableRunDemand[];
  readonly capabilityDemands: readonly CapabilityDemandEntry[];
  readonly preflight: {
    readonly errorCount: number;
    readonly warningCount: number;
    readonly infoCount?: number;
    readonly highlights: readonly EmbeddedPreflightHighlight[];
  };
  readonly unlinkedAdvisories: readonly UnlinkedGearAdvisory[];
}

/** Input patch row in derived patch-sheet exports. */
export interface DerivedPatchInputRow {
  readonly ch: number;
  readonly source: string;
  readonly micType: string;
  readonly stand: string;
  readonly phantom48v: boolean;
  readonly nodeHop: string;
  readonly owner: 'ours' | 'artist' | 'venue';
  readonly spare?: boolean;
  readonly notes?: string;
}

/** Output patch row in derived patch-sheet exports. */
export interface DerivedPatchOutputRow {
  readonly out: string;
  readonly busName: string;
  readonly format: string;
  readonly destination: string;
  readonly nodeHop: string;
  readonly owner: 'ours' | 'artist' | 'venue';
  readonly notes?: string;
}

/** Stagebox / console / subsnake node row in derived patch-sheet exports. */
export interface DerivedPatchNodeRow {
  readonly id: string;
  readonly label: string;
  readonly kind: string;
  readonly owner: 'ours' | 'artist' | 'venue';
  readonly upstreamLabel?: string;
  readonly trunkLabel?: string;
}

/** AC power circuit load summary row in derived patch-sheet exports. */
export interface DerivedPowerCircuitRow {
  readonly label: string;
  readonly role: 'backline' | 'audio_iso' | 'pa';
  readonly voltage: number;
  readonly breakerAmps: number;
  readonly totalWatts: number;
  readonly totalAmps: number;
  readonly loadPercent: number;
  readonly dropCount: number;
  readonly downstreamLabels: readonly string[];
}

/** Per-act derived patch sheet and power summary export. */
export interface DerivedPatchActExport {
  readonly actId: string;
  readonly actName: string;
  readonly actKind: 'festival_base' | 'act' | 'variant';
  readonly inputs: readonly DerivedPatchInputRow[];
  readonly outputs: readonly DerivedPatchOutputRow[];
  readonly nodes: readonly DerivedPatchNodeRow[];
  readonly powerCircuits: readonly DerivedPowerCircuitRow[];
}

/** Derived patch-sheet export across all acts of a stage plot. */
export interface DerivedPatchSheetExport {
  readonly acts: readonly DerivedPatchActExport[];
}

/** Self-contained SVG snapshot exported for advancing packets, share views, and offline previews. */
export interface EmbeddedPlotSvgExport {
  readonly actId: string;
  readonly actName: string;
  readonly colorMode: 'print_bw' | 'print_color';
  readonly svg: string;
}

/** Derived read-only exports persisted alongside an embedded document for server/share/offline rendering. */
export interface EmbeddedDerivedExports {
  readonly schemaVersion: 1;
  readonly patchSheet?: DerivedPatchSheetExport;
  readonly plotSvgs?: readonly EmbeddedPlotSvgExport[];
}

/** Binary attachment descriptor provided by the host to the embedded guest. */
export interface HostAssetDescriptor {
  readonly assetId: string;
  readonly kind: string;
  readonly filename: string;
  readonly mimeType: string;
  readonly byteLength: number;
  readonly sha256?: string;
}

/** Packed event gear model entry in {@link HostCatalogContext}. */
export interface HostPackedCatalogItem {
  readonly modelId: string;
  readonly modelName: string;
  readonly categoryName: string;
  readonly packedQuantity: number;
  readonly availableQuantity: number;
  readonly powerDrawWatts?: number | null;
  readonly acMaxAmps?: number | null;
  readonly wssBuiltinSpeakerId?: string | null;
  readonly ports?: readonly ModelPort[];
  readonly attachments?: readonly HostAssetDescriptor[];
}

/** Warehouse catalog model entry in {@link HostCatalogContext}. */
export interface HostCatalogModel {
  readonly modelId: string;
  readonly modelName: string;
  readonly categoryName: string;
  readonly availableQuantity: number;
  readonly powerDrawWatts?: number | null;
  readonly acMaxAmps?: number | null;
  readonly wssBuiltinSpeakerId?: string | null;
  readonly ports?: readonly ModelPort[];
  readonly attachments?: readonly HostAssetDescriptor[];
}

/** Host inventory and catalog snapshot pushed to the embedded guest. */
export interface HostCatalogContext {
  readonly packedItems: readonly HostPackedCatalogItem[];
  readonly catalogModels: readonly HostCatalogModel[];
}

/** Host event metadata pushed to the embedded guest during initialization. */
export interface HostEventContext {
  readonly id: string;
  readonly name: string;
  readonly venue?: string;
  readonly startDate?: string;
  readonly endDate?: string;
  readonly notes?: string;
  readonly documentLabel?: string;
}

/** Host equipment model metadata pushed to the embedded guest when `scope` is `'model'`. */
export interface EmbedModelContext {
  readonly modelId: string;
  readonly modelName: string;
  readonly manufacturer?: string;
  readonly wssBuiltinSpeakerId?: string | null;
  readonly canApplySpecs: boolean;
  readonly attachments: readonly HostAssetDescriptor[];
}

/** Companion embedded document descriptor for cross-app read-only context (e.g. speakersim alongside stageplot). */
export interface CompanionDocumentDescriptor {
  readonly appKind: EmbedAppKind;
  readonly documentId: string;
  readonly label: string;
  readonly documentJson: string;
}

/** Metadata of the currently stored summary used by the guest to detect stale summaries on open. */
export interface StoredSummaryMeta {
  readonly generatorVersion: number;
  readonly summarySha256: string;
}

/** Lightweight sibling document summary pushed from host to embedded guest. */
export interface HostDocumentDescriptor {
  readonly id: string;
  readonly label: string;
  readonly revision: number;
}

/** Guest-to-host document management intent action. */
export type EmbedDocumentActionType = 'select' | 'create' | 'rename' | 'delete';

/** Event readiness summary returned by the host after persistence RPCs. */
export interface EmbedReadinessStatus {
  readonly isReady: boolean;
  readonly shortfallCount: number;
}

/** Initial bootstrap message sent by the guest to `window.parent` before `MessageChannel` transfer. */
export interface EmbedReadyMessage {
  readonly type: 'ready';
  readonly protocolVersion: number;
  readonly supportedProtocolVersions: readonly number[];
  readonly appKind: EmbedAppKind;
  readonly appVersion?: string;
  /** True when this guest renders an in-embed document switcher and handles `documents-updated`. */
  readonly supportsDocumentSwitching?: boolean;
}

/** Host initialization payload sent alongside the transferred `MessagePort`. */
export interface EmbedInitPayload {
  readonly documentId: string;
  readonly revision: number;
  readonly mode: EmbedMode;
  readonly theme: EmbedTheme;
  readonly documentJson: string;
  readonly storedSummaryMeta: StoredSummaryMeta | null;
  readonly eventContext: HostEventContext;
  readonly catalogContext: HostCatalogContext;
  readonly eventAssets: readonly HostAssetDescriptor[];
  readonly companionDocuments?: readonly CompanionDocumentDescriptor[];
  readonly scope?: 'event' | 'model';
  readonly modelContext?: EmbedModelContext;
  readonly siblingDocuments?: readonly HostDocumentDescriptor[];
  readonly canManageDocuments?: boolean;
}

/** Initialization message sent by the host to establish the `MessagePort` channel. */
export interface EmbedInitMessage extends EmbedInitPayload {
  readonly type: 'init';
  readonly protocolVersion: typeof EMBED_PROTOCOL_VERSION;
}

/** Structured RPC error payload returned over `MessagePort`. */
export interface EmbedRpcErrorPayload {
  readonly code: string;
  readonly message: string;
}

/** Error class carrying a machine-readable `code` across `stagebus/embed` RPC boundaries. */
export class EmbedRpcError extends Error {
  readonly code: string;

  /** Creates an {@link EmbedRpcError} with a protocol error code and human-readable message. */
  constructor(code: string, message: string) {
    super(message);
    this.name = 'EmbedRpcError';
    this.code = code;
  }
}

/** Supported guest-to-host RPC method names. */
export type EmbedRpcMethod =
  'request-asset' | 'upload-asset' | 'save' | 'update-summary' | 'apply-model-specs';

/** Request parameters for `'request-asset'`. */
export interface EmbedRequestAssetParams {
  readonly assetId: string;
}

/** Response result for `'request-asset'` (with zero-copy `ArrayBuffer` transfer). */
export interface EmbedRequestAssetResult {
  readonly assetId: string;
  readonly filename: string;
  readonly mimeType: string;
  readonly bytes: ArrayBuffer;
  readonly sha256?: string;
}

/** Request parameters for `'upload-asset'` (with zero-copy `ArrayBuffer` transfer). */
export interface EmbedUploadAssetParams {
  readonly kind: string;
  readonly filename: string;
  readonly mimeType: string;
  readonly bytes: ArrayBuffer;
}

/** Response result for `'upload-asset'`. */
export interface EmbedUploadAssetResult {
  readonly asset: HostAssetDescriptor;
}

/** Request parameters for `'save'`. */
export interface EmbedSaveParams {
  readonly baseRevision: number | null;
  readonly documentJson: string;
  readonly removedAssetIds?: readonly string[];
  readonly summary: EventDemandSummary;
  readonly derivedExports?: EmbeddedDerivedExports;
}

/** Response result for `'save'`. */
export interface EmbedSaveResult {
  readonly revision: number;
  readonly updatedAt: string;
  readonly summarySha256: string;
  readonly readiness: EmbedReadinessStatus;
}

/** Request parameters for `'update-summary'`. */
export interface EmbedUpdateSummaryParams {
  readonly baseRevision: number;
  readonly summary: EventDemandSummary;
  readonly derivedExports?: EmbeddedDerivedExports;
}

/** Response result for `'update-summary'`. */
export interface EmbedUpdateSummaryResult {
  readonly revision: number;
  readonly summarySha256: string;
  readonly readiness: EmbedReadinessStatus;
}

/** Request parameters for `'apply-model-specs'`. */
export interface EmbedApplyModelSpecsParams {
  readonly modelId: string;
  readonly attachmentId?: string;
  readonly summary: AcousticProfileSummary;
}

/** Response result for `'apply-model-specs'`. */
export interface EmbedApplyModelSpecsResult {
  readonly applied: boolean;
  readonly cachedOnAttachment: boolean;
}

/** Mapping from {@link EmbedRpcMethod} to request/result payload types. */
export interface EmbedRpcMethodMap {
  'request-asset': {
    readonly params: EmbedRequestAssetParams;
    readonly result: EmbedRequestAssetResult;
  };
  'upload-asset': {
    readonly params: EmbedUploadAssetParams;
    readonly result: EmbedUploadAssetResult;
  };
  save: {
    readonly params: EmbedSaveParams;
    readonly result: EmbedSaveResult;
  };
  'update-summary': {
    readonly params: EmbedUpdateSummaryParams;
    readonly result: EmbedUpdateSummaryResult;
  };
  'apply-model-specs': {
    readonly params: EmbedApplyModelSpecsParams;
    readonly result: EmbedApplyModelSpecsResult;
  };
}

/** Host-to-guest `catalog-updated` notification message. */
export interface EmbedCatalogUpdatedMessage {
  readonly type: 'catalog-updated';
  readonly catalogContext: HostCatalogContext;
}

/** Host-to-guest `theme-changed` notification message. */
export interface EmbedThemeChangedMessage {
  readonly type: 'theme-changed';
  readonly theme: EmbedTheme;
}

/** Host-to-guest `import-document` command message. */
export interface EmbedImportDocumentMessage {
  readonly type: 'import-document';
  readonly filename: string;
  readonly text: string;
}

/** Host-to-guest `request-save` command message. */
export interface EmbedRequestSaveMessage {
  readonly type: 'request-save';
}

/** Host-to-guest `request-print` command message. */
export interface EmbedRequestPrintMessage {
  readonly type: 'request-print';
}

/** Host-to-guest live document list / active selection / permission update. */
export interface EmbedDocumentsUpdatedMessage {
  readonly type: 'documents-updated';
  readonly activeDocumentId: string;
  readonly documents: readonly HostDocumentDescriptor[];
  readonly canManageDocuments: boolean;
}

/** Guest-to-host `dirty-changed` notification message. */
export interface EmbedDirtyChangedMessage {
  readonly type: 'dirty-changed';
  readonly dirty: boolean;
}

/** Guest-to-host `toggle-fullscreen` command message. */
export interface EmbedToggleFullscreenMessage {
  readonly type: 'toggle-fullscreen';
}

/** Guest-to-host intent requesting StageManifest to select, create, rename, or delete a document. */
export interface EmbedDocumentActionMessage {
  readonly type: 'document-action';
  readonly action: EmbedDocumentActionType;
  readonly documentId?: string;
}

/** Guest-to-host RPC request envelope over `MessagePort`. */
export interface EmbedRpcRequestMessage<M extends EmbedRpcMethod = EmbedRpcMethod> {
  readonly type: 'rpc-request';
  readonly requestId: string;
  readonly method: M;
  readonly payload: EmbedRpcMethodMap[M]['params'];
}

/** Host-to-guest RPC response envelope over `MessagePort`. */
export type EmbedRpcResponseMessage =
  | {
      readonly type: 'rpc-response';
      readonly requestId: string;
      readonly ok: true;
      readonly result: unknown;
    }
  | {
      readonly type: 'rpc-response';
      readonly requestId: string;
      readonly ok: false;
      readonly error: EmbedRpcErrorPayload;
    };

/** Union of all messages sent from host to guest over the `MessagePort`. */
export type EmbedHostPortMessage =
  | EmbedCatalogUpdatedMessage
  | EmbedThemeChangedMessage
  | EmbedImportDocumentMessage
  | EmbedRequestSaveMessage
  | EmbedRequestPrintMessage
  | EmbedDocumentsUpdatedMessage
  | EmbedRpcResponseMessage;

/** Union of all messages sent from guest to host over the `MessagePort`. */
export type EmbedGuestPortMessage =
  | EmbedDirtyChangedMessage
  | EmbedToggleFullscreenMessage
  | EmbedDocumentActionMessage
  | EmbedRpcRequestMessage;

/** Union of all defined `stagebus/embed` protocol messages. */
export type EmbedProtocolMessage =
  EmbedReadyMessage | EmbedInitMessage | EmbedHostPortMessage | EmbedGuestPortMessage;
