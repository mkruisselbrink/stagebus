// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Full `stagebus/embed` entrypoint exporting zero-DOM contracts, validators,
 * origin helpers, and browser `EmbedHost` / `EmbedGuest` `MessageChannel` controllers.
 */

export * from './contracts.js';

export {
  EmbedHost,
  type EmbedHostHandlers,
  type EmbedHostOptions,
  type EmbedHostWindowTarget,
  type EmbedIframeTarget,
  type EmbedIncomingMessageEvent,
  type EmbedWindowPostTarget,
} from './host.js';

export {
  EmbedGuest,
  type EmbedGuestHandlers,
  type EmbedGuestOptions,
  type EmbedGuestWindowTarget,
} from './guest.js';
