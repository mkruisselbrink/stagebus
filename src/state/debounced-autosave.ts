// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Debounced autosave scheduler (`DebouncedAutosave` / `createDebouncedAutosave`)
 * for coalescing rapid state mutations into periodic persistence writes.
 */

/** Configuration options for {@link DebouncedAutosave}. */
export interface DebouncedAutosaveOptions {
  /** Persistence callback executed when the debounce timer elapses or on {@link DebouncedAutosave.flush}. */
  readonly save: () => void | Promise<void>;
  /** Debounce delay in milliseconds (default `500`). */
  readonly delayMs?: number;
  /** Optional error callback invoked when `save()` throws or returns a rejected Promise. */
  readonly onError?: (error: unknown) => void;
}

/**
 * Coalesces rapid `schedule()` calls into a single delayed `save()` invocation,
 * supporting explicit `flush()` and `cancel()` lifecycle controls.
 */
export class DebouncedAutosave {
  private readonly saveFn: () => void | Promise<void>;
  private readonly delayMs: number;
  private readonly onError?: (error: unknown) => void;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: DebouncedAutosaveOptions) {
    this.saveFn = options.save;
    this.delayMs = Math.max(0, options.delayMs ?? 500);
    this.onError = options.onError;
  }

  /** Whether a debounced save is currently scheduled and awaiting execution. */
  public get pending(): boolean {
    return this.timer !== null;
  }

  /** Schedules (or reschedules) a debounced save after `delayMs`. */
  public schedule(): void {
    this.cancel();
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.executeSave(true);
    }, this.delayMs);
  }

  /**
   * Cancels any pending timer and immediately executes `save()` if a save was pending.
   * Resolves immediately without calling `save()` when nothing is pending.
   */
  public async flush(): Promise<void> {
    if (this.timer === null) {
      return;
    }
    clearTimeout(this.timer);
    this.timer = null;
    await this.executeSave(false);
  }

  /** Cancels any pending scheduled save without executing `save()`. */
  public cancel(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private async executeSave(fromTimer: boolean): Promise<void> {
    try {
      await this.saveFn();
    } catch (error) {
      if (this.onError) {
        this.onError(error);
      } else if (!fromTimer) {
        throw error;
      }
    }
  }
}

/** Factory helper creating a configured {@link DebouncedAutosave} instance. */
export function createDebouncedAutosave(options: DebouncedAutosaveOptions): DebouncedAutosave {
  return new DebouncedAutosave(options);
}
