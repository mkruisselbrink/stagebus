// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Storage persistence error type and quota-exceeded detection helpers for IndexedDB repositories.
 */

/** Options for {@link StoragePersistenceError}. */
export interface StoragePersistenceErrorOptions {
  readonly cause?: unknown;
  readonly isQuotaExceeded?: boolean;
}

function detectQuotaExceeded(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return typeof err === 'string' && /quota/i.test(err);
  }
  const obj = err as {
    readonly name?: unknown;
    readonly message?: unknown;
    readonly cause?: unknown;
  };
  const name = typeof obj.name === 'string' ? obj.name : '';
  const message = typeof obj.message === 'string' ? obj.message : '';
  if (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    /quota/i.test(name) ||
    /quota/i.test(message)
  ) {
    return true;
  }
  if (obj.cause !== undefined && obj.cause !== err) {
    return detectQuotaExceeded(obj.cause);
  }
  return false;
}

/**
 * Error thrown or reported when persistent IndexedDB storage fails to open,
 * is blocked, aborts a transaction, or exhausts browser storage quota.
 */
export class StoragePersistenceError extends Error {
  /** `true` when the underlying failure indicates browser storage quota exhaustion. */
  public readonly isQuotaExceeded: boolean;

  constructor(message: string, options?: StoragePersistenceErrorOptions) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'StoragePersistenceError';
    this.isQuotaExceeded =
      options?.isQuotaExceeded ?? detectQuotaExceeded(options?.cause ?? message);
  }
}

/**
 * Normalizes an arbitrary caught failure into a {@link StoragePersistenceError}
 * while preserving existing `StoragePersistenceError` instances and original causes.
 */
export function toStoragePersistenceError(
  cause: unknown,
  fallbackMessage: string,
): StoragePersistenceError {
  if (cause instanceof StoragePersistenceError) {
    return cause;
  }
  const detail =
    cause instanceof Error && cause.message
      ? cause.message
      : cause &&
          typeof cause === 'object' &&
          typeof (cause as { message?: unknown }).message === 'string'
        ? (cause as { message: string }).message
        : '';
  const message = detail ? `${fallbackMessage}: ${detail}` : fallbackMessage;
  return new StoragePersistenceError(message, { cause });
}
