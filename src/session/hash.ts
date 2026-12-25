// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Deterministic payload hashing (`computePayloadHash`) for UTF-8 text and binary
 * `Uint8Array` payloads with WebCrypto SHA-256 and 64-bit split FNV-1a fallback.
 */

interface SubtleCryptoLike {
  digest(algorithm: string, data: BufferSource): Promise<ArrayBuffer>;
}

interface CryptoHostLike {
  readonly crypto?: {
    readonly subtle?: SubtleCryptoLike;
  };
}

function toArrayBufferUint8Array(payload: string | Uint8Array): Uint8Array<ArrayBuffer> {
  if (typeof payload === 'string') {
    return new TextEncoder().encode(payload);
  }
  // Copy into a fresh ArrayBuffer-backed Uint8Array for TS 5.8 BufferSource typing
  // and subarray safety (hashing only [byteOffset, byteOffset + byteLength)).
  return new Uint8Array(payload);
}

/**
 * Computes an algorithm-prefixed deterministic digest of UTF-8 text or binary bytes:
 * - `'sha256:<lowercase-hex>'` when `globalThis.crypto?.subtle?.digest` is available
 * - `'fnv1a:<16-char-hex>'` 64-bit split FNV-1a fallback only when `crypto.subtle` is absent
 */
export async function computePayloadHash(payload: string | Uint8Array): Promise<string> {
  const bytes = toArrayBufferUint8Array(payload);
  const subtle = (globalThis as CryptoHostLike).crypto?.subtle;
  if (subtle && typeof subtle.digest === 'function') {
    const digest = await subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    return `sha256:${hex}`;
  }

  // Deterministic 64-bit split FNV-1a fallback when WebCrypto subtle is unavailable
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += 1) {
    h1 ^= bytes[i]!;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= bytes[bytes.length - 1 - i]!;
    h2 = Math.imul(h2, 0x01000193);
  }
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `fnv1a:${hex1}${hex2}`;
}
