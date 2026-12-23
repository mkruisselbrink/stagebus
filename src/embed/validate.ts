// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-dependency runtime validators for `EventDemandSummary`, `EmbeddedDerivedExports`
 * (including SVG snapshot safety and byte bounds), `HostCatalogContext`, and
 * `stagebus/embed` protocol messages.
 */

import {
  isFiniteNumber,
  isNonEmptyString,
  isPositiveInteger,
  isRecord,
  type ValidationIssue,
  type ValidationResult,
} from '../contracts/validation-types.js';
import {
  EMBED_PROTOCOL_VERSION,
  type EmbedAppKind,
  type EmbeddedDerivedExports,
  type EmbedProtocolMessage,
  type EventDemandSummary,
  type HostCatalogContext,
  type HostCatalogModel,
} from './types.js';

/** Maximum serialized UTF-8 byte size allowed for {@link EmbeddedDerivedExports} (8 MiB). */
export const MAX_DERIVED_EXPORTS_BYTES = 8 * 1024 * 1024;

/** Maximum UTF-8 byte size allowed for a single exported SVG snapshot (2 MiB). */
export const MAX_PLOT_SVG_BYTES = 2 * 1024 * 1024;

const VALID_APP_KINDS = new Set<string>(['stageplot', 'speakersim']);
const VALID_MODES = new Set<string>(['edit', 'view']);
const VALID_THEMES = new Set<string>(['dark', 'light']);
const VALID_SEVERITIES = new Set<string>(['error', 'warning', 'info']);
const VALID_ENTITY_KINDS = new Set<string>(['item', 'patch_node', 'route', 'power_drop']);
const VALID_OWNERS = new Set<string>(['ours', 'artist', 'venue']);
const VALID_ACT_KINDS = new Set<string>(['festival_base', 'act', 'variant']);
const VALID_CIRCUIT_ROLES = new Set<string>(['backline', 'audio_iso', 'pa']);
const VALID_SVG_COLOR_MODES = new Set<string>(['print_bw', 'print_color']);
const VALID_PORT_DIRS = new Set<string>(['in', 'out', 'bidirectional']);
const VALID_RPC_METHODS = new Set<string>([
  'request-asset',
  'upload-asset',
  'save',
  'update-summary',
]);

const textEncoder = new TextEncoder();

function utf8ByteLength(value: string): number {
  return textEncoder.encode(value).byteLength;
}

function isNonNegInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isArrayBufferValue(value: unknown): value is ArrayBuffer {
  return (
    value instanceof ArrayBuffer || Object.prototype.toString.call(value) === '[object ArrayBuffer]'
  );
}

function pushIssue(issues: ValidationIssue[], path: string, message: string): void {
  issues.push({ path, message });
}

function reqStr(
  obj: Record<string, unknown>,
  keys: readonly string[],
  path: string,
  issues: ValidationIssue[],
): void {
  for (const k of keys)
    if (!isNonEmptyString(obj[k])) pushIssue(issues, `${path}.${k}`, 'Expected non-empty string.');
}

function reqRawStr(
  obj: Record<string, unknown>,
  keys: readonly string[],
  path: string,
  issues: ValidationIssue[],
): void {
  for (const k of keys)
    if (typeof obj[k] !== 'string') pushIssue(issues, `${path}.${k}`, 'Expected string.');
}

function optStr(
  obj: Record<string, unknown>,
  keys: readonly string[],
  path: string,
  issues: ValidationIssue[],
): void {
  for (const k of keys)
    if (obj[k] !== undefined && !isNonEmptyString(obj[k]))
      pushIssue(issues, `${path}.${k}`, 'Expected non-empty string.');
}

function reqInt0(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  issues: ValidationIssue[],
): void {
  if (!isNonNegInt(obj[key])) pushIssue(issues, `${path}.${key}`, 'Expected non-negative integer.');
}

function reqInt1(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  issues: ValidationIssue[],
): void {
  if (!isPositiveInteger(obj[key]))
    pushIssue(issues, `${path}.${key}`, 'Expected positive integer.');
}

function reqBool(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  issues: ValidationIssue[],
): void {
  if (typeof obj[key] !== 'boolean') pushIssue(issues, `${path}.${key}`, 'Expected boolean.');
}

function checkStringArray(
  val: unknown,
  path: string,
  issues: ValidationIssue[],
  nonEmpty: boolean,
): void {
  checkArray(val, path, issues, (item, ip) => {
    if (nonEmpty ? !isNonEmptyString(item) : typeof item !== 'string') {
      pushIssue(issues, ip, nonEmpty ? 'Expected non-empty string.' : 'Expected string.');
    }
  });
}

function reqEnum(
  obj: Record<string, unknown>,
  key: string,
  allowed: ReadonlySet<string>,
  path: string,
  issues: ValidationIssue[],
): void {
  const val = obj[key];
  if (typeof val !== 'string' || !allowed.has(val)) {
    pushIssue(issues, `${path}.${key}`, `Expected one of: ${Array.from(allowed).join(', ')}.`);
  }
}

function checkRecord(
  value: unknown,
  path: string,
  issues: ValidationIssue[],
  fn: (obj: Record<string, unknown>) => void,
): void {
  if (!isRecord(value)) {
    pushIssue(issues, path, 'Expected object.');
    return;
  }
  fn(value);
}

function checkArray(
  value: unknown,
  path: string,
  issues: ValidationIssue[],
  checkItem: (item: unknown, itemPath: string) => void,
): void {
  if (!Array.isArray(value)) {
    pushIssue(issues, path, 'Expected an array.');
    return;
  }
  value.forEach((item, idx) => checkItem(item, `${path}[${idx}]`));
}

function checkRecordArray(
  value: unknown,
  path: string,
  issues: ValidationIssue[],
  fn: (obj: Record<string, unknown>, itemPath: string) => void,
): void {
  checkArray(value, path, issues, (item, itemPath) =>
    checkRecord(item, itemPath, issues, (obj) => fn(obj, itemPath)),
  );
}

function checkDemandSummary(input: unknown, prefix: string, issues: ValidationIssue[]): void {
  checkRecord(input, prefix || '$', issues, (obj) => {
    const p = prefix || 'summary';
    if (obj.schemaVersion !== 1)
      pushIssue(issues, `${p}.schemaVersion`, 'Expected schemaVersion 1.');
    reqEnum(obj, 'appKind', VALID_APP_KINDS, p, issues);
    reqInt0(obj, 'generatorVersion', p, issues);
    reqStr(obj, ['title'], p, issues);
    if (obj.actCount !== undefined && !isNonNegInt(obj.actCount))
      pushIssue(issues, `${p}.actCount`, 'Expected non-negative integer.');
    if (obj.actNames !== undefined) checkStringArray(obj.actNames, `${p}.actNames`, issues, true);
    checkRecordArray(obj.linkedModelDemands, `${p}.linkedModelDemands`, issues, (d, ip) => {
      reqStr(d, ['modelId'], ip, issues);
      optStr(d, ['modelName', 'domainGroup'], ip, issues);
      reqInt1(d, 'quantity', ip, issues);
    });
    checkRecordArray(obj.cableRunDemands, `${p}.cableRunDemands`, issues, (c, ip) => {
      reqStr(
        c,
        ['id', 'label', 'signalType', 'sourceConnectorType', 'destinationConnectorType'],
        ip,
        issues,
      );
      if (!isFiniteNumber(c.requiredLengthFt) || c.requiredLengthFt < 0)
        pushIssue(issues, `${ip}.requiredLengthFt`, 'Expected finite number >= 0.');
      if (c.preferredModelId != null) optStr(c, ['preferredModelId'], ip, issues);
      optStr(c, ['readinessKind'], ip, issues);
      if (c.quantity !== undefined && !isPositiveInteger(c.quantity))
        pushIssue(issues, `${ip}.quantity`, 'Expected positive integer.');
    });
    checkRecordArray(obj.capabilityDemands, `${p}.capabilityDemands`, issues, (c, ip) => {
      reqStr(c, ['kind'], ip, issues);
      reqInt1(c, 'quantity', ip, issues);
      optStr(c, ['label'], ip, issues);
      if (c.supersedesGenericKind !== undefined && typeof c.supersedesGenericKind !== 'boolean')
        pushIssue(issues, `${ip}.supersedesGenericKind`, 'Expected boolean.');
    });
    checkRecord(obj.preflight, `${p}.preflight`, issues, (pf) => {
      reqInt0(pf, 'errorCount', `${p}.preflight`, issues);
      reqInt0(pf, 'warningCount', `${p}.preflight`, issues);
      if (pf.infoCount !== undefined && !isNonNegInt(pf.infoCount))
        pushIssue(issues, `${p}.preflight.infoCount`, 'Expected non-negative integer.');
      checkRecordArray(pf.highlights, `${p}.preflight.highlights`, issues, (h, hp) => {
        reqEnum(h, 'severity', VALID_SEVERITIES, hp, issues);
        reqStr(h, ['code', 'title'], hp, issues);
        optStr(h, ['actName'], hp, issues);
      });
    });
    checkRecordArray(obj.unlinkedAdvisories, `${p}.unlinkedAdvisories`, issues, (a, ap) => {
      reqStr(a, ['label'], ap, issues);
      reqEnum(a, 'entityKind', VALID_ENTITY_KINDS, ap, issues);
      optStr(a, ['actName', 'reason'], ap, issues);
    });
  });
}

function toResult<T>(
  input: unknown,
  check: (val: unknown, prefix: string, issues: ValidationIssue[]) => void,
): ValidationResult<T> {
  const issues: ValidationIssue[] = [];
  check(input, '', issues);
  return issues.length === 0
    ? { valid: true, value: input as T, issues: [] }
    : { valid: false, issues };
}

/** Validates an unknown payload against {@link EventDemandSummary}. */
export function validateEventDemandSummary(input: unknown): ValidationResult<EventDemandSummary> {
  return toResult(input, checkDemandSummary);
}

function checkPlotSvgSafety(svg: unknown, path: string, issues: ValidationIssue[]): void {
  if (!isNonEmptyString(svg)) return pushIssue(issues, path, 'Expected non-empty SVG string.');
  if (utf8ByteLength(svg) > MAX_PLOT_SVG_BYTES) {
    return pushIssue(issues, path, `SVG exceeds maximum size of ${MAX_PLOT_SVG_BYTES} bytes.`);
  }
  const trimmed = svg.trimStart();
  if (!/^<svg(?:\s|>)/i.test(trimmed)) pushIssue(issues, path, 'SVG must start with <svg.');
  if (!/xmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/i.test(trimmed)) {
    pushIssue(issues, path, 'SVG must declare xmlns="http://www.w3.org/2000/svg".');
  }
  if (/<script\b/i.test(trimmed) || /<foreignobject\b/i.test(trimmed)) {
    pushIssue(issues, path, 'SVG must not contain <script> or <foreignObject> elements.');
  }
  if (/\son[a-z]+\s*=/i.test(trimmed) || /javascript\s*:/i.test(trimmed)) {
    pushIssue(issues, path, 'SVG must not contain event handlers or javascript: URIs.');
  }
  if (/<image\b[^>]*\b(?:xlink:)?href\s*=\s*["']\s*(?:https?:|blob:|\/\/)/i.test(trimmed)) {
    pushIssue(issues, path, 'SVG must not reference external http(s): or blob: <image> links.');
  }
}

function checkPatchSheetAct(
  a: Record<string, unknown>,
  ap: string,
  issues: ValidationIssue[],
): void {
  reqStr(a, ['actId', 'actName'], ap, issues);
  reqEnum(a, 'actKind', VALID_ACT_KINDS, ap, issues);
  checkRecordArray(a.inputs, `${ap}.inputs`, issues, (row, rp) => {
    reqInt1(row, 'ch', rp, issues);
    reqRawStr(row, ['source', 'micType', 'stand', 'nodeHop'], rp, issues);
    reqBool(row, 'phantom48v', rp, issues);
    reqEnum(row, 'owner', VALID_OWNERS, rp, issues);
  });
  checkRecordArray(a.outputs, `${ap}.outputs`, issues, (row, rp) => {
    reqStr(row, ['out'], rp, issues);
    reqRawStr(row, ['busName', 'format', 'destination', 'nodeHop'], rp, issues);
    reqEnum(row, 'owner', VALID_OWNERS, rp, issues);
  });
  checkRecordArray(a.nodes, `${ap}.nodes`, issues, (row, rp) => {
    reqStr(row, ['id', 'label', 'kind'], rp, issues);
    reqEnum(row, 'owner', VALID_OWNERS, rp, issues);
  });
  checkRecordArray(a.powerCircuits, `${ap}.powerCircuits`, issues, (row, rp) => {
    reqStr(row, ['label'], rp, issues);
    reqEnum(row, 'role', VALID_CIRCUIT_ROLES, rp, issues);
    for (const k of ['voltage', 'breakerAmps', 'totalWatts', 'totalAmps', 'loadPercent']) {
      if (!isFiniteNumber(row[k])) pushIssue(issues, `${rp}.${k}`, 'Expected finite number.');
    }
    reqInt0(row, 'dropCount', rp, issues);
    checkStringArray(row.downstreamLabels, `${rp}.downstreamLabels`, issues, false);
  });
}

function checkDerivedExports(input: unknown, prefix: string, issues: ValidationIssue[]): void {
  checkRecord(input, prefix || '$', issues, (obj) => {
    const p = prefix || 'derivedExports';
    if (obj.schemaVersion !== 1)
      pushIssue(issues, `${p}.schemaVersion`, 'Expected schemaVersion 1.');
    if (obj.patchSheet !== undefined) {
      checkRecord(obj.patchSheet, `${p}.patchSheet`, issues, (ps) =>
        checkRecordArray(ps.acts, `${p}.patchSheet.acts`, issues, (act, ap) =>
          checkPatchSheetAct(act, ap, issues),
        ),
      );
    }
    if (obj.plotSvgs !== undefined) {
      checkRecordArray(obj.plotSvgs, `${p}.plotSvgs`, issues, (e, ep) => {
        reqStr(e, ['actId', 'actName'], ep, issues);
        reqEnum(e, 'colorMode', VALID_SVG_COLOR_MODES, ep, issues);
        checkPlotSvgSafety(e.svg, `${ep}.svg`, issues);
      });
    }
    try {
      if (utf8ByteLength(JSON.stringify(obj)) > MAX_DERIVED_EXPORTS_BYTES) {
        pushIssue(
          issues,
          p,
          `Derived exports exceed maximum size of ${MAX_DERIVED_EXPORTS_BYTES} bytes.`,
        );
      }
    } catch {
      pushIssue(issues, p, 'Derived exports must be JSON-serializable.');
    }
  });
}

/** Validates an unknown payload against {@link EmbeddedDerivedExports} including SVG safety and byte caps. */
export function validateEmbeddedDerivedExports(
  input: unknown,
): ValidationResult<EmbeddedDerivedExports> {
  return toResult(input, checkDerivedExports);
}

function checkAssetDescriptor(item: unknown, path: string, issues: ValidationIssue[]): void {
  checkRecord(item, path, issues, (a) => {
    reqStr(a, ['assetId', 'kind', 'filename', 'mimeType'], path, issues);
    reqInt0(a, 'byteLength', path, issues);
  });
}

function checkCatalogModelEntry(
  item: unknown,
  path: string,
  requirePackedQty: boolean,
  issues: ValidationIssue[],
): void {
  checkRecord(item, path, issues, (m) => {
    reqStr(m, ['modelId', 'modelName', 'categoryName'], path, issues);
    if (requirePackedQty) reqInt0(m, 'packedQuantity', path, issues);
    reqInt0(m, 'availableQuantity', path, issues);
    for (const k of ['powerDrawWatts', 'acMaxAmps'] as const) {
      if (m[k] != null && !isFiniteNumber(m[k]))
        pushIssue(issues, `${path}.${k}`, 'Expected finite number or null.');
    }
    if (m.wssBuiltinSpeakerId != null && !isNonEmptyString(m.wssBuiltinSpeakerId)) {
      pushIssue(issues, `${path}.wssBuiltinSpeakerId`, 'Expected non-empty string or null.');
    }
    if (m.ports !== undefined) {
      checkRecordArray(m.ports, `${path}.ports`, issues, (p, pp) => {
        reqEnum(p, 'direction', VALID_PORT_DIRS, pp, issues);
        reqStr(p, ['connector', 'signal'], pp, issues);
        reqInt1(p, 'count', pp, issues);
      });
    }
    if (m.attachments !== undefined)
      checkArray(m.attachments, `${path}.attachments`, issues, (att, ap) =>
        checkAssetDescriptor(att, ap, issues),
      );
  });
}

function checkCatalogContext(input: unknown, prefix: string, issues: ValidationIssue[]): void {
  checkRecord(input, prefix || '$', issues, (obj) => {
    const p = prefix || 'catalogContext';
    checkArray(obj.packedItems, `${p}.packedItems`, issues, (item, ip) =>
      checkCatalogModelEntry(item, ip, true, issues),
    );
    checkArray(obj.catalogModels, `${p}.catalogModels`, issues, (item, ip) =>
      checkCatalogModelEntry(item, ip, false, issues),
    );
  });
}

/** Validates an unknown payload against {@link HostCatalogContext}. */
export function validateHostCatalogContext(input: unknown): ValidationResult<HostCatalogContext> {
  return toResult(input, checkCatalogContext);
}

function checkInitMessage(msg: Record<string, unknown>, issues: ValidationIssue[]): void {
  if (msg.protocolVersion !== EMBED_PROTOCOL_VERSION)
    pushIssue(issues, 'protocolVersion', `Expected ${EMBED_PROTOCOL_VERSION}.`);
  reqStr(msg, ['documentId'], 'init', issues);
  reqInt0(msg, 'revision', 'init', issues);
  reqEnum(msg, 'mode', VALID_MODES, 'init', issues);
  reqEnum(msg, 'theme', VALID_THEMES, 'init', issues);
  reqRawStr(msg, ['documentJson'], 'init', issues);
  if (msg.storedSummaryMeta !== null) {
    checkRecord(msg.storedSummaryMeta, 'init.storedSummaryMeta', issues, (meta) => {
      reqInt0(meta, 'generatorVersion', 'init.storedSummaryMeta', issues);
      reqRawStr(meta, ['summarySha256'], 'init.storedSummaryMeta', issues);
    });
  }
  checkRecord(msg.eventContext, 'init.eventContext', issues, (evt) =>
    reqStr(evt, ['id', 'name'], 'init.eventContext', issues),
  );
  checkCatalogContext(msg.catalogContext, 'init.catalogContext', issues);
  checkArray(msg.eventAssets, 'init.eventAssets', issues, (a, ap) =>
    checkAssetDescriptor(a, ap, issues),
  );
  if (msg.companionDocuments !== undefined) {
    checkRecordArray(msg.companionDocuments, 'init.companionDocuments', issues, (d, dp) => {
      reqEnum(d, 'appKind', VALID_APP_KINDS, dp, issues);
      reqStr(d, ['documentId', 'label'], dp, issues);
      reqRawStr(d, ['documentJson'], dp, issues);
    });
  }
}

function checkRpcRequestMessage(msg: Record<string, unknown>, issues: ValidationIssue[]): void {
  reqStr(msg, ['requestId'], 'rpc-request', issues);
  reqEnum(msg, 'method', VALID_RPC_METHODS, 'rpc-request', issues);
  checkRecord(msg.payload, 'rpc-request.payload', issues, (payload) => {
    const pp = 'rpc-request.payload';
    if (msg.method === 'request-asset') {
      reqStr(payload, ['assetId'], pp, issues);
    } else if (msg.method === 'upload-asset') {
      reqStr(payload, ['kind', 'filename', 'mimeType'], pp, issues);
      if (!isArrayBufferValue(payload.bytes))
        pushIssue(issues, `${pp}.bytes`, 'Expected ArrayBuffer.');
    } else if (msg.method === 'save' || msg.method === 'update-summary') {
      if (msg.method === 'save') {
        if (payload.baseRevision !== null && !isNonNegInt(payload.baseRevision))
          pushIssue(issues, `${pp}.baseRevision`, 'Expected non-negative integer or null.');
        reqRawStr(payload, ['documentJson'], pp, issues);
        if (payload.removedAssetIds !== undefined)
          checkStringArray(payload.removedAssetIds, `${pp}.removedAssetIds`, issues, true);
      } else {
        reqInt0(payload, 'baseRevision', pp, issues);
      }
      checkDemandSummary(payload.summary, `${pp}.summary`, issues);
      if (payload.derivedExports !== undefined)
        checkDerivedExports(payload.derivedExports, `${pp}.derivedExports`, issues);
    }
  });
}

function checkReadyMessage(input: Record<string, unknown>, issues: ValidationIssue[]): void {
  reqInt1(input, 'protocolVersion', 'ready', issues);
  checkArray(input.supportedProtocolVersions, 'ready.supportedProtocolVersions', issues, (v, p) => {
    if (!isPositiveInteger(v)) pushIssue(issues, p, 'Expected positive integer.');
  });
  if (
    Array.isArray(input.supportedProtocolVersions) &&
    input.supportedProtocolVersions.length === 0
  ) {
    pushIssue(issues, 'ready.supportedProtocolVersions', 'Expected non-empty array.');
  }
  reqEnum(input, 'appKind', VALID_APP_KINDS, 'ready', issues);
  optStr(input, ['appVersion'], 'ready', issues);
}

/** Validates an unknown payload against the {@link EmbedProtocolMessage} union. */
export function validateEmbedMessage(input: unknown): ValidationResult<EmbedProtocolMessage> {
  const issues: ValidationIssue[] = [];
  if (!isRecord(input))
    return { valid: false, issues: [{ path: '$', message: 'Expected a message object.' }] };
  if (!isNonEmptyString(input.type))
    return {
      valid: false,
      issues: [{ path: 'type', message: 'Expected non-empty message type.' }],
    };
  switch (input.type) {
    case 'ready':
      checkReadyMessage(input, issues);
      break;
    case 'init':
      checkInitMessage(input, issues);
      break;
    case 'catalog-updated':
      checkCatalogContext(input.catalogContext, 'catalog-updated.catalogContext', issues);
      break;
    case 'theme-changed':
      reqEnum(input, 'theme', VALID_THEMES, 'theme-changed', issues);
      break;
    case 'import-document':
      reqStr(input, ['filename'], 'import-document', issues);
      reqRawStr(input, ['text'], 'import-document', issues);
      break;
    case 'request-save':
    case 'request-print':
    case 'toggle-fullscreen':
      break;
    case 'dirty-changed':
      reqBool(input, 'dirty', 'dirty-changed', issues);
      break;
    case 'rpc-request':
      checkRpcRequestMessage(input, issues);
      break;
    case 'rpc-response':
      reqStr(input, ['requestId'], 'rpc-response', issues);
      reqBool(input, 'ok', 'rpc-response', issues);
      if (input.ok === false)
        checkRecord(input.error, 'rpc-response.error', issues, (err) =>
          reqStr(err, ['code', 'message'], 'rpc-response.error', issues),
        );
      break;
    default:
      pushIssue(issues, 'type', `Unknown embed message type: "${input.type}".`);
      break;
  }
  return issues.length === 0
    ? { valid: true, value: input as unknown as EmbedProtocolMessage, issues: [] }
    : { valid: false, issues };
}

/** Type guard returning `true` when `kind` is a valid {@link EmbedAppKind}. */
export function isEmbedAppKind(kind: unknown): kind is EmbedAppKind {
  return typeof kind === 'string' && VALID_APP_KINDS.has(kind);
}

/** Type guard returning `true` when `entry` is a valid {@link HostCatalogModel}. */
export function isHostCatalogModel(entry: unknown): entry is HostCatalogModel {
  const issues: ValidationIssue[] = [];
  checkCatalogModelEntry(entry, '$', false, issues);
  return issues.length === 0;
}
