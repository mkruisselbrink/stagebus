// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Runtime-safe unique identifier generator (`createId`).
 */

interface CryptoLike {
  readonly randomUUID?: () => string;
  readonly getRandomValues?: (array: Uint8Array) => Uint8Array;
}

function getCrypto(): CryptoLike | undefined {
  return (globalThis as { readonly crypto?: CryptoLike }).crypto;
}

function fallbackUuidV4(): string {
  const bytes = new Uint8Array(16);
  const cryptoObj = getCrypto();
  if (typeof cryptoObj?.getRandomValues === 'function') {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  // RFC 4122 version 4 and variant bits
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;

  const hex: string[] = [];
  for (let i = 0; i < bytes.length; i += 1) {
    hex.push(bytes[i]!.toString(16).padStart(2, '0'));
  }

  return (
    `${hex[0]}${hex[1]}${hex[2]}${hex[3]}-` +
    `${hex[4]}${hex[5]}-` +
    `${hex[6]}${hex[7]}-` +
    `${hex[8]}${hex[9]}-` +
    `${hex[10]}${hex[11]}${hex[12]}${hex[13]}${hex[14]}${hex[15]}`
  );
}

/**
 * Generates a unique identifier using `crypto.randomUUID()` when available,
 * falling back to an RFC 4122 v4 UUID generated from `crypto.getRandomValues()`
 * or `Math.random()`. Optionally prepends `<prefix>-`.
 */
export function createId(prefix?: string): string {
  const cryptoObj = getCrypto();
  const uuid =
    typeof cryptoObj?.randomUUID === 'function' ? cryptoObj.randomUUID() : fallbackUuidV4();
  const normalizedPrefix = prefix?.trim();
  return normalizedPrefix ? `${normalizedPrefix}-${uuid}` : uuid;
}
