// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Cross-origin URL/API handoff helpers for the three-tier integration transport:
 * - Tier 1: Signed deep-link URLs (`?importUrl=...&returnUrl=...`) with explicit origin allowlists
 * - Tier 2: Offline URL fragment payloads (`#payload=<base64url-utf8-json>`)
 */

/** Supported interchange contract format identifiers for deep-link hints. */
export type ContractFormatId = 'wss-speaker-v1' | 'wss-project-v1' | 'patch-manifest-v1';

/** Options for constructing a cross-origin import deep-link URL. */
export interface BuildImportDeepLinkOptions {
  /** Base URL of the receiving application (must match `allowedTargetOrigins`). */
  readonly targetAppUrl: string;
  /** Explicit allowlist of permitted target application origins (e.g. `['https://wss.example.com']`). */
  readonly allowedTargetOrigins: readonly string[];
  /** Optional signed API URL from which the receiving app fetches the contract payload. */
  readonly importUrl?: string;
  /** Optional signed API URL to which the receiving app can write back updated data. */
  readonly returnUrl?: string;
  /** Explicit allowlist of permitted API origins for `importUrl` and `returnUrl`. */
  readonly allowedApiOrigins?: readonly string[];
  /** Optional contract format hint appended as `?format=...`. */
  readonly format?: ContractFormatId;
  /** Optional offline fallback payload encoded into `#payload=...`. */
  readonly fragmentPayload?: unknown;
  /** Maximum encoded fragment payload length in characters (default `65536`). */
  readonly maxFragmentLength?: number;
}

/** Options for parsing and validating an incoming cross-origin import deep-link URL. */
export interface ParseImportDeepLinkOptions {
  /** Explicit allowlist of permitted API origins for `importUrl` and `returnUrl`. */
  readonly allowedApiOrigins: readonly string[];
  /** Maximum encoded fragment payload length in characters (default `65536`). */
  readonly maxFragmentLength?: number;
}

/** Parsed and origin-validated result extracted from an import deep-link URL. */
export interface ParsedImportDeepLink {
  readonly importUrl: string | null;
  readonly returnUrl: string | null;
  readonly format: string | null;
  readonly fragmentPayload: unknown | null;
  readonly hasPayload: boolean;
}

const DEFAULT_MAX_FRAGMENT_LENGTH = 65_536;
const BASE64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const BASE64URL_LOOKUP = new Int16Array(128).fill(-1);
for (let i = 0; i < BASE64URL_ALPHABET.length; i += 1) {
  BASE64URL_LOOKUP[BASE64URL_ALPHABET.charCodeAt(i)] = i;
}

function encodeBase64Url(bytes: Uint8Array): string {
  let out = '';
  const len = bytes.length;
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i]!;
    const b1 = i + 1 < len ? bytes[i + 1]! : 0;
    const b2 = i + 2 < len ? bytes[i + 2]! : 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += BASE64URL_ALPHABET[(triple >>> 18) & 0x3f];
    out += BASE64URL_ALPHABET[(triple >>> 12) & 0x3f];
    if (i + 1 < len) {
      out += BASE64URL_ALPHABET[(triple >>> 6) & 0x3f];
    }
    if (i + 2 < len) {
      out += BASE64URL_ALPHABET[triple & 0x3f];
    }
  }
  return out;
}

function decodeBase64Url(encoded: string): Uint8Array {
  if (encoded.length === 0 || encoded.length % 4 === 1) {
    throw new Error('Invalid base64url payload length.');
  }
  const outLen = Math.floor((encoded.length * 3) / 4);
  const out = new Uint8Array(outLen);
  let outIdx = 0;

  for (let i = 0; i < encoded.length; i += 4) {
    const c0 = encoded.charCodeAt(i);
    const c1 = encoded.charCodeAt(i + 1);
    const c2 = i + 2 < encoded.length ? encoded.charCodeAt(i + 2) : -1;
    const c3 = i + 3 < encoded.length ? encoded.charCodeAt(i + 3) : -1;

    const v0 = c0 < 128 ? BASE64URL_LOOKUP[c0]! : -1;
    const v1 = c1 < 128 ? BASE64URL_LOOKUP[c1]! : -1;
    const v2 = c2 === -1 ? 0 : c2 < 128 ? BASE64URL_LOOKUP[c2]! : -1;
    const v3 = c3 === -1 ? 0 : c3 < 128 ? BASE64URL_LOOKUP[c3]! : -1;

    if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) {
      throw new Error('Invalid character in base64url payload.');
    }

    const triple = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;
    out[outIdx++] = (triple >>> 16) & 0xff;
    if (c2 !== -1 && outIdx < outLen) {
      out[outIdx++] = (triple >>> 8) & 0xff;
    }
    if (c3 !== -1 && outIdx < outLen) {
      out[outIdx++] = triple & 0xff;
    }
  }

  return out;
}

function parseHttpUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Checks whether `urlOrOrigin` is a valid `http:` or `https:` URL whose normalized origin
 * appears in `allowedOrigins`. Always returns `false` for non-HTTP(S) schemes or empty allowlists.
 */
export function isOriginAllowed(urlOrOrigin: string, allowedOrigins: readonly string[]): boolean {
  if (allowedOrigins.length === 0) return false;
  const parsed = parseHttpUrl(urlOrOrigin);
  if (!parsed) return false;

  for (const allowed of allowedOrigins) {
    const allowedParsed = parseHttpUrl(allowed);
    if (allowedParsed && allowedParsed.origin === parsed.origin) {
      return true;
    }
  }
  return false;
}

/**
 * Encodes an arbitrary JSON-serializable payload into a URL-safe Base64url UTF-8 string
 * suitable for `#payload=...` cross-origin offline fragment handoffs.
 */
export function encodeFragmentPayload(
  payload: unknown,
  maxLength = DEFAULT_MAX_FRAGMENT_LENGTH,
): string {
  const json = JSON.stringify(payload);
  if (typeof json !== 'string') {
    throw new Error('Fragment payload is not JSON-serializable.');
  }
  const bytes = new TextEncoder().encode(json);
  const encoded = encodeBase64Url(bytes);
  if (encoded.length > maxLength) {
    throw new Error(
      `Encoded fragment payload length (${encoded.length}) exceeds limit (${maxLength}).`,
    );
  }
  return encoded;
}

/**
 * Decodes a Base64url UTF-8 JSON fragment payload previously produced by `encodeFragmentPayload`.
 */
export function decodeFragmentPayload<T = unknown>(
  encoded: string,
  maxLength = DEFAULT_MAX_FRAGMENT_LENGTH,
): T {
  const trimmed = encoded.trim();
  if (trimmed.length === 0) {
    throw new Error('Fragment payload is empty.');
  }
  if (trimmed.length > maxLength) {
    throw new Error(`Fragment payload length (${trimmed.length}) exceeds limit (${maxLength}).`);
  }
  const bytes = decodeBase64Url(trimmed);
  const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  return JSON.parse(json) as T;
}

/**
 * Builds an origin-validated cross-origin import deep-link URL carrying optional
 * `?importUrl=...`, `?returnUrl=...`, `?format=...`, and `#payload=...` parameters.
 */
export function buildImportDeepLink(options: BuildImportDeepLinkOptions): string {
  if (!isOriginAllowed(options.targetAppUrl, options.allowedTargetOrigins)) {
    throw new Error(`Target app origin is not in allowedTargetOrigins: "${options.targetAppUrl}"`);
  }
  const targetUrl = new URL(options.targetAppUrl);
  const apiAllowlist = options.allowedApiOrigins ?? [];

  if (options.importUrl !== undefined) {
    if (!isOriginAllowed(options.importUrl, apiAllowlist)) {
      throw new Error(`importUrl origin is not in allowedApiOrigins: "${options.importUrl}"`);
    }
    targetUrl.searchParams.set('importUrl', new URL(options.importUrl).toString());
  }

  if (options.returnUrl !== undefined) {
    if (!isOriginAllowed(options.returnUrl, apiAllowlist)) {
      throw new Error(`returnUrl origin is not in allowedApiOrigins: "${options.returnUrl}"`);
    }
    targetUrl.searchParams.set('returnUrl', new URL(options.returnUrl).toString());
  }

  if (options.format !== undefined) {
    targetUrl.searchParams.set('format', options.format);
  }

  if (options.fragmentPayload !== undefined) {
    const encoded = encodeFragmentPayload(options.fragmentPayload, options.maxFragmentLength);
    targetUrl.hash = `payload=${encoded}`;
  }

  return targetUrl.toString();
}

/**
 * Parses an incoming cross-origin import deep-link URL and enforces `allowedApiOrigins`
 * on any `importUrl` or `returnUrl` query parameters before returning them.
 */
export function parseImportDeepLink(
  urlString: string,
  options: ParseImportDeepLinkOptions,
): ParsedImportDeepLink {
  const parsed = new URL(urlString);

  const rawImportUrl = parsed.searchParams.get('importUrl');
  let importUrl: string | null = null;
  if (rawImportUrl !== null && rawImportUrl.trim().length > 0) {
    if (!isOriginAllowed(rawImportUrl, options.allowedApiOrigins)) {
      throw new Error(`Disallowed importUrl origin: "${rawImportUrl}"`);
    }
    importUrl = new URL(rawImportUrl).toString();
  }

  const rawReturnUrl = parsed.searchParams.get('returnUrl');
  let returnUrl: string | null = null;
  if (rawReturnUrl !== null && rawReturnUrl.trim().length > 0) {
    if (!isOriginAllowed(rawReturnUrl, options.allowedApiOrigins)) {
      throw new Error(`Disallowed returnUrl origin: "${rawReturnUrl}"`);
    }
    returnUrl = new URL(rawReturnUrl).toString();
  }

  const format = parsed.searchParams.get('format');

  let fragmentPayload: unknown | null = null;
  let hasPayload = false;
  const rawHash = parsed.hash.startsWith('#') ? parsed.hash.slice(1) : parsed.hash;
  if (rawHash.length > 0) {
    const hashParams = new URLSearchParams(rawHash);
    const encodedPayload = hashParams.get('payload');
    if (encodedPayload !== null && encodedPayload.length > 0) {
      fragmentPayload = decodeFragmentPayload(encodedPayload, options.maxFragmentLength);
      hasPayload = true;
    }
  }

  return {
    importUrl,
    returnUrl,
    format,
    fragmentPayload,
    hasPayload,
  };
}
