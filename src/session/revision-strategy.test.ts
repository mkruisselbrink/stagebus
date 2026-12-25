// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
  createContentHashRevisionStrategy,
  createOpaqueEtagRevisionStrategy,
} from './revision-strategy.js';

describe('session revision strategies', () => {
  it('createContentHashRevisionStrategy hashes string and binary payloads and enforces strict match', async () => {
    const strategy = createContentHashRevisionStrategy();
    expect(strategy.kind).toBe('content_hash');

    const revA = await strategy.computeRevision('abc');
    const revB = await strategy.computeRevision('abc');
    const revC = await strategy.computeRevision('abd');

    expect(revA).toMatch(/^sha256:/);
    expect(strategy.revisionsMatch(revA, revB)).toBe(true);
    expect(strategy.revisionsMatch(revA, revC)).toBe(false);
    expect(strategy.revisionsMatch(revA, null)).toBe(false);
    expect(strategy.revisionsMatch('', '')).toBe(false);

    expect(() => strategy.computeRevision(undefined)).toThrow(/requires a defined payload/i);

    const custom = createContentHashRevisionStrategy<Uint8Array>(
      async (bytes) => `len:${bytes.byteLength}`,
    );
    expect(await custom.computeRevision(new Uint8Array([1, 2, 3]))).toBe('len:3');
  });

  it('createOpaqueEtagRevisionStrategy uses fileMeta stats first, then payload hash, then etag:unknown', async () => {
    const strategy = createOpaqueEtagRevisionStrategy<Uint8Array>();
    expect(strategy.kind).toBe('opaque_etag');

    const etagFromMeta = await strategy.computeRevision(undefined, {
      name: 'deck.bin',
      lastModified: 1700000000,
      size: 4096,
    });
    expect(etagFromMeta).toBe('etag:1700000000:4096');
    expect(strategy.revisionsMatch(etagFromMeta, 'etag:1700000000:4096')).toBe(true);
    expect(strategy.revisionsMatch(etagFromMeta, 'etag:1700000001:4096')).toBe(false);

    const etagFromPayload = await strategy.computeRevision(new Uint8Array([4, 5, 6]), {
      name: 'no-stats.bin',
    });
    expect(etagFromPayload).toMatch(/^sha256:/);

    expect(await strategy.computeRevision(undefined)).toBe('etag:unknown');

    const custom = createOpaqueEtagRevisionStrategy<string>(
      (meta, payload) => `custom:${meta?.name ?? 'anon'}:${payload?.length ?? 0}`,
    );
    expect(await custom.computeRevision('hi', { name: 'doc.txt' })).toBe('custom:doc.txt:2');
  });
});
