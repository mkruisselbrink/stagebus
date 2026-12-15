// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DebouncedAutosave, createDebouncedAutosave } from './debounced-autosave.js';

describe('DebouncedAutosave', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('coalesces rapid schedule() calls into a single save after delayMs', async () => {
    const save = vi.fn();
    const autosave = new DebouncedAutosave({ save, delayMs: 250 });

    expect(autosave.pending).toBe(false);
    autosave.schedule();
    expect(autosave.pending).toBe(true);

    await vi.advanceTimersByTimeAsync(150);
    autosave.schedule();
    await vi.advanceTimersByTimeAsync(150);
    expect(save).not.toHaveBeenCalled();
    expect(autosave.pending).toBe(true);

    await vi.advanceTimersByTimeAsync(100);
    expect(save).toHaveBeenCalledTimes(1);
    expect(autosave.pending).toBe(false);
  });

  it('supports flush() when pending and no-ops when idle', async () => {
    const save = vi.fn(async () => {});
    const autosave = createDebouncedAutosave({ save, delayMs: 500 });

    await autosave.flush();
    expect(save).not.toHaveBeenCalled();

    autosave.schedule();
    expect(autosave.pending).toBe(true);
    await autosave.flush();
    expect(autosave.pending).toBe(false);
    expect(save).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('cancels scheduled saves cleanly', async () => {
    const save = vi.fn();
    const autosave = createDebouncedAutosave({ save, delayMs: 200 });

    autosave.schedule();
    expect(autosave.pending).toBe(true);
    autosave.cancel();
    expect(autosave.pending).toBe(false);

    await vi.advanceTimersByTimeAsync(500);
    expect(save).not.toHaveBeenCalled();
  });

  it('routes synchronous throws and async rejections to onError', async () => {
    const onError = vi.fn();
    const boom = new Error('quota exceeded');
    const autosave = createDebouncedAutosave({
      save: async () => {
        throw boom;
      },
      delayMs: 100,
      onError,
    });

    autosave.schedule();
    await vi.advanceTimersByTimeAsync(100);
    expect(onError).toHaveBeenCalledWith(boom);

    autosave.schedule();
    await expect(autosave.flush()).resolves.toBeUndefined();
    expect(onError).toHaveBeenCalledTimes(2);
  });

  it('rethrows errors from flush() when no onError handler is provided', async () => {
    const autosave = createDebouncedAutosave({
      save: () => {
        throw new Error('disk full');
      },
      delayMs: 100,
    });

    autosave.schedule();
    await expect(autosave.flush()).rejects.toThrow('disk full');
  });
});
