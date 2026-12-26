// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-DOM runtime validators for `stagebus/embed` multi-document capability flags,
 * `HostDocumentDescriptor` arrays, `documents-updated`, and `document-action` messages.
 */

import { isNonEmptyString, isRecord, type ValidationIssue } from '../contracts/validation-types.js';

const VALID_DOCUMENT_ACTIONS = new Set<string>(['select', 'create', 'rename', 'delete']);
const VALID_APP_KINDS = new Set<string>(['stageplot', 'speakersim']);

/** Validates optional `companionDocuments` array on an `'init'` protocol message. */
export function checkCompanionDocuments(
  msg: Record<string, unknown>,
  issues: ValidationIssue[],
): void {
  if (msg.companionDocuments === undefined) return;
  if (!Array.isArray(msg.companionDocuments)) {
    issues.push({ path: 'init.companionDocuments', message: 'Expected an array.' });
    return;
  }
  msg.companionDocuments.forEach((doc, idx) => {
    const dp = `init.companionDocuments[${idx}]`;
    if (!isRecord(doc)) {
      issues.push({ path: dp, message: 'Expected object.' });
      return;
    }
    if (typeof doc.appKind !== 'string' || !VALID_APP_KINDS.has(doc.appKind)) {
      issues.push({ path: `${dp}.appKind`, message: 'Expected one of: stageplot, speakersim.' });
    }
    if (!isNonEmptyString(doc.documentId)) {
      issues.push({ path: `${dp}.documentId`, message: 'Expected non-empty string.' });
    }
    if (!isNonEmptyString(doc.label)) {
      issues.push({ path: `${dp}.label`, message: 'Expected non-empty string.' });
    }
    if (typeof doc.documentJson !== 'string') {
      issues.push({ path: `${dp}.documentJson`, message: 'Expected string.' });
    }
  });
}

function isNonNegInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function checkDocumentDescriptor(item: unknown, path: string, issues: ValidationIssue[]): void {
  if (!isRecord(item)) {
    issues.push({ path, message: 'Expected object.' });
    return;
  }
  if (!isNonEmptyString(item.id)) {
    issues.push({ path: `${path}.id`, message: 'Expected non-empty string.' });
  }
  if (!isNonEmptyString(item.label)) {
    issues.push({ path: `${path}.label`, message: 'Expected non-empty string.' });
  }
  if (!isNonNegInt(item.revision)) {
    issues.push({ path: `${path}.revision`, message: 'Expected non-negative integer.' });
  }
}

/** Validates optional document-switching capabilities on a guest `'ready'` message. */
export function checkReadyCapabilities(
  input: Record<string, unknown>,
  issues: ValidationIssue[],
): void {
  if (
    input.supportsDocumentSwitching !== undefined &&
    typeof input.supportsDocumentSwitching !== 'boolean'
  ) {
    issues.push({ path: 'ready.supportsDocumentSwitching', message: 'Expected boolean.' });
  }
}

/** Validates optional `siblingDocuments` and `canManageDocuments` fields on an `'init'` message. */
export function checkInitDocumentSwitching(
  msg: Record<string, unknown>,
  issues: ValidationIssue[],
): void {
  if (msg.canManageDocuments !== undefined && typeof msg.canManageDocuments !== 'boolean') {
    issues.push({ path: 'init.canManageDocuments', message: 'Expected boolean.' });
  }
  if (msg.siblingDocuments === undefined) {
    return;
  }
  if (!Array.isArray(msg.siblingDocuments)) {
    issues.push({ path: 'init.siblingDocuments', message: 'Expected an array.' });
    return;
  }
  msg.siblingDocuments.forEach((doc, idx) =>
    checkDocumentDescriptor(doc, `init.siblingDocuments[${idx}]`, issues),
  );
}

/** Validates a host-to-guest `'documents-updated'` port message. */
export function checkDocumentsUpdatedMessage(
  input: Record<string, unknown>,
  issues: ValidationIssue[],
): void {
  if (!isNonEmptyString(input.activeDocumentId)) {
    issues.push({
      path: 'documents-updated.activeDocumentId',
      message: 'Expected non-empty string.',
    });
  }
  if (typeof input.canManageDocuments !== 'boolean') {
    issues.push({ path: 'documents-updated.canManageDocuments', message: 'Expected boolean.' });
  }
  if (!Array.isArray(input.documents)) {
    issues.push({ path: 'documents-updated.documents', message: 'Expected an array.' });
    return;
  }
  input.documents.forEach((doc, idx) =>
    checkDocumentDescriptor(doc, `documents-updated.documents[${idx}]`, issues),
  );
}

/** Validates a guest-to-host `'document-action'` port message. */
export function checkDocumentActionMessage(
  input: Record<string, unknown>,
  issues: ValidationIssue[],
): void {
  if (typeof input.action !== 'string' || !VALID_DOCUMENT_ACTIONS.has(input.action)) {
    issues.push({
      path: 'document-action.action',
      message: `Expected one of: ${Array.from(VALID_DOCUMENT_ACTIONS).join(', ')}.`,
    });
  }
  if (input.action === 'select') {
    if (!isNonEmptyString(input.documentId)) {
      issues.push({ path: 'document-action.documentId', message: 'Expected non-empty string.' });
    }
  } else if (input.documentId !== undefined && !isNonEmptyString(input.documentId)) {
    issues.push({ path: 'document-action.documentId', message: 'Expected non-empty string.' });
  }
}
