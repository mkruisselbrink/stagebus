// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { computePayloadHash } from './hash.js';

describe('computePayloadHash', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('computes deterministic sha256:-prefixed digests for strings and Uint8Array payloads', async () => {
    const textHash1 = await computePayloadHash('hello stagebus');
    const textHash2 = await computePayloadHash('hello stagebus');
    const byteHash = await computePayloadHash(new TextEncoder().encode('hello stagebus'));

    expect(textHash1).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(textHash1).toBe(textHash2);
    expect(byteHash).toBe(textHash1);

    const otherHash = await computePayloadHash(new Uint8Array([1, 2, 3, 4]));
    expect(otherHash).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(otherHash).not.toBe(textHash1);
  });

  it('hashes only the slice of a Uint8Array subarray view', async () => {
    const backing = new Uint8Array([10, 20, 30, 40, 50, 60]);
    const slice = backing.subarray(2, 5); // [30, 40, 50]
    const standalone = new Uint8Array([30, 40, 50]);

    const sliceHash = await computePayloadHash(slice);
    const standaloneHash = await computePayloadHash(standalone);
    const fullHash = await computePayloadHash(backing);

    expect(sliceHash).toBe(standaloneHash);
    expect(sliceHash).not.toBe(fullHash);
  });

  it('falls back to fnv1a:-prefixed 64-bit split hash when crypto.subtle is unavailable', async () => {
    const shaHash = await computePayloadHash('fallback-payload');

    vi.stubGlobal('crypto', undefined);
    const fnvHash1 = await computePayloadHash('fallback-payload');
    const fnvHash2 = await computePayloadHash(new TextEncoder().encode('fallback-payload'));
    const fnvOther = await computePayloadHash(new Uint8Array([9, 8, 7, 6]).subarray(1, 3));
    const fnvStandalone = await computePayloadHash(new Uint8Array([8, 7]));

    expect(fnvHash1).toMatch(/^fnv1a:[0-9a-f]{16}$/);
    expect(fnvHash1).toBe(fnvHash2);
    expect(fnvHash1).not.toBe(shaHash);
    expect(fnvOther).toBe(fnvStandalone);
  });
});
