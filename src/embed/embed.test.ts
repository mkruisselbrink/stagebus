// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_EMBED_PRODUCTION_ORIGINS,
  EMBED_DOMAIN_GROUPS,
  EMBED_PROTOCOL_VERSION,
  EmbedGuest,
  EmbedHost,
  EmbedRpcError,
  MAX_DERIVED_EXPORTS_BYTES,
  MAX_PLOT_SVG_BYTES,
  MAX_UPLOAD_ASSET_BYTES,
  READINESS_CAPABILITY_KINDS,
  SUPPORTED_EMBED_PROTOCOL_VERSIONS,
  getReadinessCapabilityLabel,
  isEmbedOriginAllowed,
  isKnownReadinessCapabilityKind,
  isLocalhostOrigin,
  isStaticReadinessCapabilityKind,
  normalizeEmbedOrigin,
  validateEmbedMessage,
  validateEmbeddedDerivedExports,
  validateEventDemandSummary,
  validateHostCatalogContext,
  wirelessIemTxKind,
  wirelessMicRxKind,
  type EmbedApplyModelSpecsParams,
  type EmbedDocumentActionMessage,
  type EmbedDocumentsUpdatedMessage,
  type EmbedDomainGroup,
  type EmbedIncomingMessageEvent,
  type EmbedInitPayload,
  type EmbedModelContext,
  type EmbedReadyMessage,
  type EmbedWindowPostTarget,
  type EmbeddedDerivedExports,
  type EventDemandSummary,
  type HostCatalogContext,
  type HostDocumentDescriptor,
} from './index.js';
import type { AcousticProfileSummary } from '../contracts/wss/types.js';
import * as contractsOnly from './contracts.js';

type MessageHandler = (event: EmbedIncomingMessageEvent) => void;

class MockWindowTarget implements EmbedWindowPostTarget {
  readonly listeners = new Set<MessageHandler>();
  readonly origin: string;
  parent: EmbedWindowPostTarget | null = null;

  constructor(origin: string) {
    this.origin = origin;
  }

  addEventListener(_type: 'message', listener: MessageHandler): void {
    this.listeners.add(listener);
  }

  removeEventListener(_type: 'message', listener: MessageHandler): void {
    this.listeners.delete(listener);
  }

  postMessage(message: unknown, targetOrigin: string, transfer?: Transferable[]): void {
    // Allow explicit dispatch via helper; mimic browser targetOrigin check when not '*'.
    if (targetOrigin !== '*' && targetOrigin !== this.origin) {
      return;
    }
    const ports = (transfer ?? []).filter(
      (item): item is MessagePort =>
        typeof MessagePort !== 'undefined' && item instanceof MessagePort,
    );
    const event: EmbedIncomingMessageEvent = {
      origin: this.lastSenderOrigin,
      source: this.lastSenderWindow,
      data: message,
      ports,
    };
    queueMicrotask(() => {
      for (const listener of this.listeners) {
        listener(event);
      }
    });
  }

  private lastSenderOrigin = '';
  private lastSenderWindow: unknown = null;

  dispatchFrom(
    sender: MockWindowTarget,
    message: unknown,
    targetOrigin = '*',
    transfer?: Transferable[],
  ): void {
    this.lastSenderOrigin = sender.origin;
    this.lastSenderWindow = sender;
    this.postMessage(message, targetOrigin, transfer);
  }
}

function createWindowBridge(hostOrigin: string, guestOrigin: string) {
  const hostWin = new MockWindowTarget(hostOrigin);
  const guestWin = new MockWindowTarget(guestOrigin);

  const guestParentProxy: EmbedWindowPostTarget = {
    postMessage(message, targetOrigin, transfer) {
      hostWin.dispatchFrom(guestWin, message, targetOrigin, transfer);
    },
  };
  guestWin.parent = guestParentProxy;

  const iframeContentProxy: EmbedWindowPostTarget = {
    postMessage(message, targetOrigin, transfer) {
      guestWin.dispatchFrom(hostWin, message, targetOrigin, transfer);
    },
  };

  // Match event.source === iframe.contentWindow by wrapping guestWin's apparent source
  const origGuestDispatch = hostWin.dispatchFrom.bind(hostWin);
  hostWin.dispatchFrom = (sender, message, targetOrigin, transfer) => {
    if (sender === guestWin) {
      const event: EmbedIncomingMessageEvent = {
        origin: guestWin.origin,
        source: iframeContentProxy,
        data: message,
        ports: [],
      };
      if (targetOrigin !== '*' && targetOrigin !== hostWin.origin) return;
      queueMicrotask(() => {
        for (const listener of hostWin.listeners) {
          listener(event);
        }
      });
      return;
    }
    origGuestDispatch(sender, message, targetOrigin, transfer);
  };

  guestWin.parent = {
    postMessage(message, targetOrigin, transfer) {
      hostWin.dispatchFrom(guestWin, message, targetOrigin, transfer);
    },
  };

  // Ensure event.source === guestWin.parent on guest messages from host
  const origHostToGuest = guestWin.dispatchFrom.bind(guestWin);
  guestWin.dispatchFrom = (sender, message, targetOrigin, transfer) => {
    if (sender === hostWin) {
      if (targetOrigin !== '*' && targetOrigin !== guestWin.origin) return;
      const ports = (transfer ?? []).filter(
        (item): item is MessagePort =>
          typeof MessagePort !== 'undefined' && item instanceof MessagePort,
      );
      const event: EmbedIncomingMessageEvent = {
        origin: hostWin.origin,
        source: guestWin.parent,
        data: message,
        ports,
      };
      queueMicrotask(() => {
        for (const listener of guestWin.listeners) {
          listener(event);
        }
      });
      return;
    }
    origHostToGuest(sender, message, targetOrigin, transfer);
  };

  return {
    hostWin,
    guestWin,
    iframe: { contentWindow: iframeContentProxy },
  };
}

function makeSampleSummary(overrides: Partial<EventDemandSummary> = {}): EventDemandSummary {
  return {
    schemaVersion: 1,
    appKind: 'stageplot',
    generatorVersion: 1,
    title: 'Main Stage',
    actCount: 2,
    actNames: ['Festival Base', 'Headliner'],
    linkedModelDemands: [
      { modelId: 'mod-sm58', modelName: 'Shure SM58', quantity: 4 },
      { modelId: 'mod-k12', modelName: 'QSC K12.2', quantity: 2, domainGroup: 'pa_speakers' },
    ],
    cableRunDemands: [
      {
        id: 'run-1',
        label: 'Vox 1 -> SB1',
        signalType: 'audio-analog-mic-line',
        requiredLengthFt: 25,
        sourceConnectorType: 'xlr-3m',
        destinationConnectorType: 'xlr-3f',
        readinessKind: 'xlr-cable',
        quantity: 2,
      },
    ],
    capabilityDemands: [
      { kind: 'xlr-cable', quantity: 2, supersedesGenericKind: true },
      { kind: 'mic-stand', quantity: 4, supersedesGenericKind: true },
      { kind: 'wireless-mic-rx:sennheiser-ew-d:Q1-6', quantity: 2 },
    ],
    preflight: {
      errorCount: 0,
      warningCount: 1,
      infoCount: 0,
      highlights: [
        { severity: 'warning', code: 'UNLINKED_DI', title: 'DI Box 2 has no linked model' },
      ],
    },
    unlinkedAdvisories: [
      { label: 'DI Box 2', entityKind: 'item', actName: 'Headliner', reason: 'No catalog model' },
    ],
    ...overrides,
  };
}

function makeSampleCatalogContext(): HostCatalogContext {
  return {
    packedItems: [
      {
        modelId: 'mod-sm58',
        modelName: 'Shure SM58',
        categoryName: 'Microphones',
        packedQuantity: 6,
        availableQuantity: 8,
        ports: [
          { direction: 'out', connector: 'xlr-3m', signal: 'audio-analog-mic-line', count: 1 },
        ],
      },
    ],
    catalogModels: [
      {
        modelId: 'mod-sm58',
        modelName: 'Shure SM58',
        categoryName: 'Microphones',
        availableQuantity: 8,
        powerDrawWatts: null,
        acMaxAmps: null,
        wssBuiltinSpeakerId: null,
      },
    ],
  };
}

function makeSampleDerivedExports(): EmbeddedDerivedExports {
  return {
    schemaVersion: 1,
    patchSheet: {
      acts: [
        {
          actId: 'act-1',
          actName: 'Headliner',
          actKind: 'act',
          inputs: [
            {
              ch: 1,
              source: 'Lead Vox',
              micType: 'SM58',
              stand: 'Tall Boom',
              phantom48v: false,
              nodeHop: 'SB1 Ch 1',
              owner: 'ours',
            },
          ],
          outputs: [
            {
              out: 'Mix 1',
              busName: 'Wedge 1',
              format: 'Mono',
              destination: 'Stage Right Wedge',
              nodeHop: 'SB1 Out 1',
              owner: 'ours',
            },
          ],
          nodes: [{ id: 'sb1', label: 'Stagebox 1', kind: 'stagebox', owner: 'ours' }],
          powerCircuits: [
            {
              label: 'Stage Left 20A',
              role: 'backline',
              voltage: 120,
              breakerAmps: 20,
              totalWatts: 600,
              totalAmps: 5,
              loadPercent: 25,
              dropCount: 2,
              downstreamLabels: ['Guitar Amp'],
            },
          ],
        },
      ],
    },
    plotSvgs: [
      {
        actId: 'act-1',
        actName: 'Headliner',
        colorMode: 'print_bw',
        svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="10" height="10" fill="#000000"/></svg>',
      },
    ],
  };
}

function makeSampleInitPayload(): EmbedInitPayload {
  return {
    documentId: 'doc-1',
    revision: 3,
    mode: 'edit',
    theme: 'dark',
    documentJson: '{"format":"webstageplot-v1","schemaVersion":1}',
    storedSummaryMeta: { generatorVersion: 1, summarySha256: 'abc123' },
    eventContext: { id: 'evt-1', name: 'Summer Fest', documentLabel: 'Main Stage' },
    catalogContext: makeSampleCatalogContext(),
    eventAssets: [
      {
        assetId: 'asset-1',
        kind: 'stage_underlay',
        filename: 'stage.png',
        mimeType: 'image/png',
        byteLength: 1024,
      },
    ],
  };
}

describe('stagebus/embed contracts & Node safety', () => {
  it('exposes protocol constants and zero-DOM contracts export cleanly in Node', () => {
    expect(EMBED_PROTOCOL_VERSION).toBe(1);
    expect(SUPPORTED_EMBED_PROTOCOL_VERSIONS).toEqual([1]);
    expect(contractsOnly.EMBED_PROTOCOL_VERSION).toBe(1);
    expect(READINESS_CAPABILITY_KINDS).toHaveLength(14);
  });

  it('aligns capability vocabulary and wireless channel tokens with StageManifest', () => {
    for (const kind of READINESS_CAPABILITY_KINDS) {
      expect(isStaticReadinessCapabilityKind(kind)).toBe(true);
      expect(isKnownReadinessCapabilityKind(kind)).toBe(true);
    }

    expect(wirelessMicRxKind('Sennheiser EW-D', 'Q1-6 (470–526 MHz)')).toBe(
      'wireless-mic-rx:sennheiser-ew-d:Q1-6',
    );
    expect(wirelessMicRxKind('sennheiser-ew-d+sennheiser-ew-dx', 'Band R1-6')).toBe(
      'wireless-mic-rx:sennheiser-ew-d+sennheiser-ew-dx:R1-6',
    );
    expect(wirelessIemTxKind('Shure PSM 1000', 'G10')).toBe('wireless-iem-tx:shure-psm-1000:G10');
    expect(wirelessMicRxKind('Shure ULX-D', '   ')).toBeNull();

    expect(isKnownReadinessCapabilityKind('wireless-mic-rx:sennheiser-ew-d:Q1-6')).toBe(true);
    expect(isKnownReadinessCapabilityKind('wireless-iem-tx:any:G10')).toBe(true);
    expect(isKnownReadinessCapabilityKind('wireless-mic-rx:bad:lowercase')).toBe(false);
    expect(isKnownReadinessCapabilityKind('unknown-capability')).toBe(false);

    expect(getReadinessCapabilityLabel('xlr-cable')).toBe('XLR Cable');
    expect(getReadinessCapabilityLabel('wireless-mic-rx:sennheiser-ew-d:Q1-6')).toBe(
      'Wireless Mic Receiver (sennheiser-ew-d) — Band Q1-6',
    );
    expect(getReadinessCapabilityLabel('xlr-cable', 'Custom Label')).toBe('Custom Label');
  });

  it('validates and normalizes embed origins strictly', () => {
    expect(DEFAULT_EMBED_PRODUCTION_ORIGINS).toEqual(['https://manifest.mkrsound.com']);
    expect(normalizeEmbedOrigin('https://manifest.mkrsound.com/events/1')).toBe(
      'https://manifest.mkrsound.com',
    );
    expect(normalizeEmbedOrigin('null')).toBeNull();
    expect(normalizeEmbedOrigin('javascript:alert(1)')).toBeNull();
    expect(normalizeEmbedOrigin('file:///tmp/test.html')).toBeNull();

    expect(isLocalhostOrigin('http://localhost:5173')).toBe(true);
    expect(isLocalhostOrigin('http://127.0.0.1:3100')).toBe(true);
    expect(isLocalhostOrigin('https://manifest.mkrsound.com')).toBe(false);

    expect(isEmbedOriginAllowed('https://manifest.mkrsound.com')).toBe(true);
    expect(isEmbedOriginAllowed('http://localhost:3100')).toBe(false);
    expect(
      isEmbedOriginAllowed('http://localhost:3100', DEFAULT_EMBED_PRODUCTION_ORIGINS, true),
    ).toBe(true);
    expect(
      isEmbedOriginAllowed('https://evil.example.com', DEFAULT_EMBED_PRODUCTION_ORIGINS, true),
    ).toBe(false);
  });

  it('validates EventDemandSummary, HostCatalogContext, and EmbeddedDerivedExports with SVG safety', () => {
    expect(validateEventDemandSummary(makeSampleSummary()).valid).toBe(true);
    expect(
      validateEventDemandSummary(
        makeSampleSummary({
          capabilityDemands: [{ kind: 'future-custom-kind', quantity: 1 }],
        }),
      ).valid,
    ).toBe(true);
    expect(validateEventDemandSummary({ ...makeSampleSummary(), schemaVersion: 2 }).valid).toBe(
      false,
    );
    expect(
      validateEventDemandSummary(
        makeSampleSummary({
          linkedModelDemands: [{ modelId: 'm1', quantity: 0 }],
        }),
      ).valid,
    ).toBe(false);

    expect(validateHostCatalogContext(makeSampleCatalogContext()).valid).toBe(true);
    expect(
      validateHostCatalogContext({ packedItems: [{ modelId: '' }], catalogModels: [] }).valid,
    ).toBe(false);

    const validExports = makeSampleDerivedExports();
    expect(validateEmbeddedDerivedExports(validExports).valid).toBe(true);

    const unsafeScriptSvg: EmbeddedDerivedExports = {
      schemaVersion: 1,
      plotSvgs: [
        {
          actId: 'a1',
          actName: 'Act',
          colorMode: 'print_bw',
          svg: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
        },
      ],
    };
    expect(validateEmbeddedDerivedExports(unsafeScriptSvg).valid).toBe(false);

    const unsafeHandlerSvg: EmbeddedDerivedExports = {
      schemaVersion: 1,
      plotSvgs: [
        {
          actId: 'a1',
          actName: 'Act',
          colorMode: 'print_color',
          svg: '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>',
        },
      ],
    };
    expect(validateEmbeddedDerivedExports(unsafeHandlerSvg).valid).toBe(false);

    const unsafeExternalImageSvg: EmbeddedDerivedExports = {
      schemaVersion: 1,
      plotSvgs: [
        {
          actId: 'a1',
          actName: 'Act',
          colorMode: 'print_color',
          svg: '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.example/x.png"/></svg>',
        },
      ],
    };
    expect(validateEmbeddedDerivedExports(unsafeExternalImageSvg).valid).toBe(false);

    const missingXmlnsSvg: EmbeddedDerivedExports = {
      schemaVersion: 1,
      plotSvgs: [{ actId: 'a1', actName: 'Act', colorMode: 'print_bw', svg: '<svg></svg>' }],
    };
    expect(validateEmbeddedDerivedExports(missingXmlnsSvg).valid).toBe(false);

    const oversizedSvg: EmbeddedDerivedExports = {
      schemaVersion: 1,
      plotSvgs: [
        {
          actId: 'a1',
          actName: 'Act',
          colorMode: 'print_bw',
          svg: `<svg xmlns="http://www.w3.org/2000/svg">${'a'.repeat(MAX_PLOT_SVG_BYTES + 10)}</svg>`,
        },
      ],
    };
    expect(validateEmbeddedDerivedExports(oversizedSvg).valid).toBe(false);

    const hugeExport: EmbeddedDerivedExports = {
      schemaVersion: 1,
      plotSvgs: Array.from({ length: 6 }, (_, idx) => ({
        actId: `act-${idx}`,
        actName: `Act ${idx}`,
        colorMode: 'print_bw' as const,
        svg: `<svg xmlns="http://www.w3.org/2000/svg">${'x'.repeat(1_500_000)}</svg>`,
      })),
    };
    expect(JSON.stringify(hugeExport).length).toBeGreaterThan(MAX_DERIVED_EXPORTS_BYTES);
    expect(validateEmbeddedDerivedExports(hugeExport).valid).toBe(false);

    // Regression tests for SVG XSS & external-URI bypasses
    const svgBypasses: readonly string[] = [
      '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10"onload="alert(1)"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"/onload="alert(1)"></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><a href="&#x6a;avascript:alert(1)"><text>x</text></a></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><a href="java&#x09;script:alert(1)"><text>x</text></a></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><use href="https://evil.com/evil.svg#x"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><feImage href="https://evil.com/x.png"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><style>@import url("https://evil.com/leak.css");</style></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><rect style="fill:url(https://evil.com/p.svg#g)"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><iframe src="https://evil.com"></iframe></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><animate attributeName="href" to="javascript:alert(1)"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml;base64,PHN2Zz4="/></svg>',
    ];
    for (const bypassSvg of svgBypasses) {
      expect(
        validateEmbeddedDerivedExports({
          schemaVersion: 1,
          plotSvgs: [{ actId: 'a1', actName: 'Act', colorMode: 'print_color', svg: bypassSvg }],
        }).valid,
        `expected rejection for ${bypassSvg}`,
      ).toBe(false);
    }

    // Valid WebStagePlot-style SVG with defs, fragment <use>, CSS classes, and common attributes
    const validStagePlotSvg = [
      '<svg xmlns="http://www.w3.org/2000/svg" version="1.1" viewBox="0 0 800 600">',
      '<defs><g id="sym"><circle cx="5" cy="5" r="4" fill="none" stroke="#111111"/></g>',
      '<linearGradient id="grad1"><stop offset="0%" stop-color="#ffffff"/></linearGradient>',
      '<style>.lbl{fill:#111111;stroke:none;font-size:12px}</style></defs>',
      '<rect width="800" height="600" fill="url(#grad1)"/>',
      '<use href="#sym" x="20" y="20"/>',
      '<text x="40" y="40" class="lbl" text-anchor="middle" direction="ltr">Lead Vox</text>',
      '</svg>',
    ].join('');
    expect(
      validateEmbeddedDerivedExports({
        schemaVersion: 1,
        plotSvgs: [{ actId: 'a1', actName: 'Act', colorMode: 'print_bw', svg: validStagePlotSvg }],
      }).valid,
    ).toBe(true);
  });

  it('validates protocol messages and rejects unknown message types in strict validator', () => {
    expect(
      validateEmbedMessage({
        type: 'ready',
        protocolVersion: 1,
        supportedProtocolVersions: [1],
        appKind: 'stageplot',
      }).valid,
    ).toBe(true);
    expect(
      validateEmbedMessage({
        type: 'init',
        protocolVersion: 1,
        ...makeSampleInitPayload(),
      }).valid,
    ).toBe(true);
    expect(validateEmbedMessage({ type: 'request-save' }).valid).toBe(true);
    expect(validateEmbedMessage({ type: 'dirty-changed', dirty: true }).valid).toBe(true);
    expect(validateEmbedMessage({ type: 'future-unknown-message' }).valid).toBe(false);

    expect(
      validateEmbedMessage({
        type: 'rpc-request',
        requestId: 'r1',
        method: 'upload-asset',
        payload: {
          kind: 'stage_underlay',
          filename: 'empty.png',
          mimeType: 'image/png',
          bytes: new ArrayBuffer(0),
        },
      }).valid,
    ).toBe(false);

    expect(
      validateEmbedMessage({
        type: 'rpc-request',
        requestId: 'r2',
        method: 'upload-asset',
        payload: {
          kind: 'stage_underlay',
          filename: 'huge.png',
          mimeType: 'image/png',
          bytes: new ArrayBuffer(MAX_UPLOAD_ASSET_BYTES + 1),
        },
      }).valid,
    ).toBe(false);
  });
});

describe('EmbedHost & EmbedGuest MessageChannel protocol', () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
    vi.useRealTimers();
  });

  it('completes handshake, forwards commands/events, transfers ArrayBuffers, and correlates RPCs', async () => {
    const { hostWin, guestWin, iframe } = createWindowBridge(
      'https://manifest.mkrsound.com',
      'https://stageplot.mkrsound.com',
    );

    const dirtyEvents: boolean[] = [];
    let fullscreenCount = 0;
    const savedCalls: Array<{ baseRevision: number | null; title: string }> = [];
    const host = new EmbedHost({
      expectedOrigin: 'https://stageplot.mkrsound.com',
      iframe,
      window: hostWin,
      getInitPayload: () => makeSampleInitPayload(),
      onDirtyChanged: (dirty) => dirtyEvents.push(dirty),
      onToggleFullscreen: () => {
        fullscreenCount += 1;
      },
      onRequestAsset: async ({ assetId }) => {
        const bytes = new Uint8Array([10, 20, 30, 40]).buffer;
        return { assetId, filename: 'stage.png', mimeType: 'image/png', bytes };
      },
      onUploadAsset: async ({ kind, filename, mimeType, bytes }) => {
        expect(new Uint8Array(bytes)).toEqual(new Uint8Array([1, 2, 3]));
        return {
          asset: {
            assetId: 'uploaded-1',
            kind,
            filename,
            mimeType,
            byteLength: bytes.byteLength,
          },
        };
      },
      onSave: async (params) => {
        savedCalls.push({ baseRevision: params.baseRevision, title: params.summary.title });
        return {
          revision: 4,
          updatedAt: '2026-12-23T20:00:00.000Z',
          summarySha256: 'deadbeef',
          readiness: { isReady: true, shortfallCount: 0 },
        };
      },
      onUpdateSummary: async ({ baseRevision }) => ({
        revision: baseRevision,
        summarySha256: 'feedface',
        readiness: { isReady: false, shortfallCount: 2 },
      }),
    });
    cleanups.push(() => host.dispose());

    let receivedInitRevision: number | null = null;
    const catalogUpdates: HostCatalogContext[] = [];
    const themeChanges: string[] = [];
    const importedDocs: Array<{ filename: string; text: string }> = [];
    let saveRequested = 0;
    let printRequested = 0;

    let resolveReady!: () => void;
    const readyPromise = new Promise<void>((resolve) => {
      resolveReady = resolve;
    });

    const guest = new EmbedGuest({
      appKind: 'stageplot',
      appVersion: '1.2.3',
      window: guestWin,
      onInit: (init, hostOrigin) => {
        receivedInitRevision = init.revision;
        expect(hostOrigin).toBe('https://manifest.mkrsound.com');
        resolveReady();
      },
      onCatalogUpdated: (ctx) => catalogUpdates.push(ctx),
      onThemeChanged: (theme) => themeChanges.push(theme),
      onImportDocument: (doc) => importedDocs.push(doc),
      onRequestSave: () => {
        saveRequested += 1;
      },
      onRequestPrint: () => {
        printRequested += 1;
      },
    });
    cleanups.push(() => guest.destroy());

    await readyPromise;
    expect(host.isConnected).toBe(true);
    expect(guest.isConnected).toBe(true);
    expect(receivedInitRevision).toBe(3);

    // Guest -> Host fire-and-forget messages
    expect(guest.setDirty(true)).toBe(true);
    expect(guest.toggleFullscreen()).toBe(true);

    // Host -> Guest commands
    expect(host.sendCatalogUpdated(makeSampleCatalogContext())).toBe(true);
    expect(host.sendThemeChanged('light')).toBe(true);
    expect(host.sendImportDocument('show.stageplot', '{"ok":true}')).toBe(true);
    expect(host.requestSave()).toBe(true);
    expect(host.requestPrint()).toBe(true);

    // RPC: request-asset (binary ArrayBuffer transfer)
    const asset = await guest.requestAsset('asset-1');
    expect(asset.filename).toBe('stage.png');
    expect(new Uint8Array(asset.bytes)).toEqual(new Uint8Array([10, 20, 30, 40]));

    // RPC: upload-asset (zero-copy ArrayBuffer transfer detaches sender buffer)
    const uploadBytes = new Uint8Array([1, 2, 3]).buffer;
    const uploaded = await guest.uploadAsset({
      kind: 'stage_underlay',
      filename: 'underlay.png',
      mimeType: 'image/png',
      bytes: uploadBytes,
    });
    expect(uploadBytes.byteLength).toBe(0);
    expect(uploaded.asset.assetId).toBe('uploaded-1');
    expect(uploaded.asset.byteLength).toBe(3);

    // RPC: save & update-summary
    const saveRes = await guest.save({
      baseRevision: 3,
      documentJson: '{"v":2}',
      summary: makeSampleSummary(),
      derivedExports: makeSampleDerivedExports(),
    });
    expect(saveRes.revision).toBe(4);
    expect(savedCalls).toEqual([{ baseRevision: 3, title: 'Main Stage' }]);

    const summaryRes = await guest.updateSummary({
      baseRevision: 4,
      summary: makeSampleSummary({ title: 'Updated Stage' }),
    });
    expect(summaryRes.readiness).toEqual({ isReady: false, shortfallCount: 2 });

    expect(dirtyEvents).toEqual([true]);
    expect(fullscreenCount).toBe(1);
    expect(catalogUpdates).toHaveLength(1);
    expect(themeChanges).toEqual(['light']);
    expect(importedDocs).toEqual([{ filename: 'show.stageplot', text: '{"ok":true}' }]);
    expect(saveRequested).toBe(1);
    expect(printRequested).toBe(1);
  });

  it('rejects protocol mismatches without opening MessageChannel', async () => {
    const { hostWin, guestWin, iframe } = createWindowBridge(
      'https://manifest.mkrsound.com',
      'https://stageplot.mkrsound.com',
    );
    const mismatches: number[] = [];

    const host = new EmbedHost({
      expectedOrigin: 'https://stageplot.mkrsound.com',
      iframe,
      window: hostWin,
      getInitPayload: () => makeSampleInitPayload(),
      onProtocolMismatch: (ready) => mismatches.push(ready.protocolVersion),
    });
    cleanups.push(() => host.dispose());

    guestWin.parent?.postMessage(
      {
        type: 'ready',
        protocolVersion: 2,
        supportedProtocolVersions: [2],
        appKind: 'stageplot',
      },
      '*',
    );

    await new Promise((r) => setTimeout(r, 10));
    expect(mismatches).toEqual([2]);
    expect(host.isConnected).toBe(false);
  });

  it('enforces strict event.source and event.origin validation on host and guest', async () => {
    const { hostWin, iframe } = createWindowBridge(
      'https://manifest.mkrsound.com',
      'https://stageplot.mkrsound.com',
    );
    const hostRejected: string[] = [];
    const guestRejected: string[] = [];

    const host = new EmbedHost({
      expectedOrigin: 'https://stageplot.mkrsound.com',
      iframe,
      window: hostWin,
      getInitPayload: () => makeSampleInitPayload(),
      onOriginRejected: (origin) => hostRejected.push(origin),
    });
    cleanups.push(() => host.dispose());

    // 1. Spoofed source window with matching origin -> ignored by host
    const spoofSameOriginWin = new MockWindowTarget('https://stageplot.mkrsound.com');
    hostWin.dispatchFrom(spoofSameOriginWin, {
      type: 'ready',
      protocolVersion: 1,
      supportedProtocolVersions: [1],
      appKind: 'stageplot',
    });

    // 2. Wrong origin from iframe source -> rejected by host
    const evilOrigin = new MockWindowTarget('https://evil.example.com');
    for (const listener of hostWin.listeners) {
      listener({
        origin: evilOrigin.origin,
        source: iframe.contentWindow,
        data: {
          type: 'ready',
          protocolVersion: 1,
          supportedProtocolVersions: [1],
          appKind: 'stageplot',
        },
      });
    }

    // 3. Guest rejects localhost host origin when allowLocalhost is false
    const isolatedGuestWin = new MockWindowTarget('https://stageplot.mkrsound.com');
    const guest = new EmbedGuest({
      appKind: 'stageplot',
      window: isolatedGuestWin,
      allowLocalhost: false,
      onOriginRejected: (origin) => guestRejected.push(origin),
    });
    cleanups.push(() => guest.destroy());

    const localhostWin = new MockWindowTarget('http://localhost:3100');
    const channel = new MessageChannel();
    cleanups.push(() => {
      channel.port1.close();
      channel.port2.close();
    });
    isolatedGuestWin.dispatchFrom(
      localhostWin,
      { type: 'init', protocolVersion: 1, ...makeSampleInitPayload() },
      'https://stageplot.mkrsound.com',
      [channel.port2],
    );

    await new Promise((r) => setTimeout(r, 10));
    expect(host.isConnected).toBe(false);
    expect(hostRejected).toEqual(['https://evil.example.com']);
    expect(guest.isConnected).toBe(false);
    expect(guestRejected).toEqual(['http://localhost:3100']);
  });

  it('tolerates unknown message types and rejects pending RPCs on timeout, error, or destroy', async () => {
    const { hostWin, guestWin, iframe } = createWindowBridge(
      'https://manifest.mkrsound.com',
      'https://stageplot.mkrsound.com',
    );
    const channelSpy = vi.fn(() => new MessageChannel());
    let createdPort1: MessagePort | null = null;
    const wrappedChannelFactory = () => {
      const ch = channelSpy();
      createdPort1 = ch.port1;
      return ch;
    };

    const host = new EmbedHost({
      expectedOrigin: 'https://stageplot.mkrsound.com',
      iframe,
      window: hostWin,
      createMessageChannel: wrappedChannelFactory,
      getInitPayload: () => makeSampleInitPayload(),
      onSave: async () => {
        throw new EmbedRpcError('CONFLICT', 'Revision mismatch');
      },
      onUpdateSummary: () => new Promise(() => {}),
    });
    cleanups.push(() => host.dispose());

    let connected!: () => void;
    const connectedPromise = new Promise<void>((resolve) => {
      connected = resolve;
    });

    const guest = new EmbedGuest({
      appKind: 'stageplot',
      window: guestWin,
      rpcTimeoutMs: 40,
      onInit: () => connected(),
    });
    cleanups.push(() => guest.destroy());

    await connectedPromise;

    // Unknown message types in both directions are ignored cleanly
    createdPort1!.postMessage({ type: 'future-host-extension', v: 99 });
    await expect(
      guest.save({
        baseRevision: 1,
        documentJson: '{}',
        summary: makeSampleSummary(),
      }),
    ).rejects.toMatchObject({ name: 'EmbedRpcError', code: 'CONFLICT' });

    // RPC timeout
    await expect(
      guest.updateSummary({
        baseRevision: 1,
        summary: makeSampleSummary(),
      }),
    ).rejects.toMatchObject({ name: 'EmbedRpcError', code: 'TIMEOUT' });

    // RPC rejected when guest is destroyed
    const pendingBeforeDestroy = guest.requestAsset('asset-1');
    guest.destroy();
    await expect(pendingBeforeDestroy).rejects.toMatchObject({
      name: 'EmbedRpcError',
      code: 'DISPOSED',
    });
  });

  it('exposes EMBED_DOMAIN_GROUPS, validates sha256 & modelContext init payloads, and supports apply-model-specs RPC', async () => {
    const groups: readonly EmbedDomainGroup[] = [
      EMBED_DOMAIN_GROUPS.PA_SPEAKERS,
      EMBED_DOMAIN_GROUPS.SUBWOOFERS,
      EMBED_DOMAIN_GROUPS.STAGE_MONITORS,
    ];
    expect(groups).toEqual(['pa_speakers', 'subwoofers', 'stage_monitors']);
    expect(contractsOnly.EMBED_DOMAIN_GROUPS).toEqual(EMBED_DOMAIN_GROUPS);

    const sampleSummary: AcousticProfileSummary = {
      summaryVersion: 1,
      speakerId: 'spk-k12',
      name: 'K12.2',
      manufacturer: 'QSC',
      category: 'point-source',
      symmetry: 'quadrant',
      dimensionsMeters: { width: 0.356, height: 0.602, depth: 0.35 },
      nominalDispersionDeg: { horizontal: 75, vertical: 75 },
      passbandHz: { low3dB: 50, high3dB: 20000 },
      sensitivity1W1mDbSpl: 99,
      maxContinuousSpl1mDb: 132,
      onAxis: {
        frequenciesHz: [50, 100, 1000, 10000],
        magDb: [-3, 0, 0, -1],
      },
      horizontalPolar: [
        { frequencyHz: 1000, anglesDeg: [-180, 0, 180], attenuationDb: [-24, 0, -24] },
      ],
      verticalPolar: [
        { frequencyHz: 1000, anglesDeg: [-180, 0, 180], attenuationDb: [-24, 0, -24] },
      ],
    };

    const validModelContext: EmbedModelContext = {
      modelId: 'mod-k12',
      modelName: 'K12.2',
      manufacturer: 'QSC',
      wssBuiltinSpeakerId: null,
      canApplySpecs: true,
      attachments: [
        {
          assetId: 'att-gll-1',
          kind: 'speaker_gll',
          filename: 'QSC_K12_2.gll',
          mimeType: 'application/octet-stream',
          byteLength: 2048,
          sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        },
      ],
    };

    // Valid model-scoped init message
    expect(
      validateEmbedMessage({
        type: 'init',
        protocolVersion: 1,
        ...makeSampleInitPayload(),
        scope: 'model',
        modelContext: validModelContext,
      }).valid,
    ).toBe(true);

    // Invalid scope, missing modelContext for scope='model', empty sha256, invalid modelContext fields
    expect(
      validateEmbedMessage({
        type: 'init',
        protocolVersion: 1,
        ...makeSampleInitPayload(),
        scope: 'global',
      }).valid,
    ).toBe(false);
    expect(
      validateEmbedMessage({
        type: 'init',
        protocolVersion: 1,
        ...makeSampleInitPayload(),
        scope: 'model',
      }).valid,
    ).toBe(false);
    expect(
      validateEmbedMessage({
        type: 'init',
        protocolVersion: 1,
        ...makeSampleInitPayload(),
        scope: 'model',
        modelContext: { ...validModelContext, modelId: '', canApplySpecs: 'yes' },
      }).valid,
    ).toBe(false);
    expect(
      validateEmbedMessage({
        type: 'init',
        protocolVersion: 1,
        ...makeSampleInitPayload(),
        scope: 'model',
        modelContext: {
          ...validModelContext,
          attachments: [
            {
              assetId: 'att-1',
              kind: 'speaker_gll',
              filename: 'bad.gll',
              mimeType: 'application/octet-stream',
              byteLength: 100,
              sha256: '   ',
            },
          ],
        },
      }).valid,
    ).toBe(false);

    // Valid apply-model-specs RPC payload
    const validApplyParams: EmbedApplyModelSpecsParams = {
      modelId: 'mod-k12',
      attachmentId: 'att-gll-1',
      summary: sampleSummary,
    };
    expect(
      validateEmbedMessage({
        type: 'rpc-request',
        requestId: 'r-apply-1',
        method: 'apply-model-specs',
        payload: validApplyParams,
      }).valid,
    ).toBe(true);

    // Invalid & oversized apply-model-specs payloads
    const invalidPayloads: unknown[] = [
      { ...validApplyParams, modelId: '' },
      { ...validApplyParams, attachmentId: '   ' },
      { ...validApplyParams, summary: { ...sampleSummary, summaryVersion: 2 } },
      { ...validApplyParams, summary: { ...sampleSummary, speakerId: '' } },
      { ...validApplyParams, summary: { ...sampleSummary, name: '' } },
      { ...validApplyParams, summary: { ...sampleSummary, manufacturer: '' } },
      { ...validApplyParams, summary: { ...sampleSummary, category: 'line-array' } },
      { ...validApplyParams, summary: { ...sampleSummary, symmetry: 'radial' } },
      {
        ...validApplyParams,
        summary: { ...sampleSummary, dimensionsMeters: { width: 0, height: 0.5, depth: 0.5 } },
      },
      {
        ...validApplyParams,
        summary: { ...sampleSummary, nominalDispersionDeg: { horizontal: -5, vertical: 75 } },
      },
      {
        ...validApplyParams,
        summary: { ...sampleSummary, passbandHz: { low3dB: 1000, high3dB: 500 } },
      },
      {
        ...validApplyParams,
        summary: { ...sampleSummary, sensitivity1W1mDbSpl: Number.NaN },
      },
      {
        ...validApplyParams,
        summary: { ...sampleSummary, onAxis: { frequenciesHz: [100, 200], magDb: [0] } },
      },
      {
        ...validApplyParams,
        summary: { ...sampleSummary, onAxis: { frequenciesHz: [0, 200], magDb: [0, 0] } },
      },
      {
        ...validApplyParams,
        summary: {
          ...sampleSummary,
          onAxis: {
            frequenciesHz: Array.from({ length: 4097 }, (_, i) => i + 1),
            magDb: Array.from({ length: 4097 }, () => 0),
          },
        },
      },
      {
        ...validApplyParams,
        summary: {
          ...sampleSummary,
          horizontalPolar: [{ frequencyHz: 0, anglesDeg: [0], attenuationDb: [0] }],
        },
      },
      {
        ...validApplyParams,
        summary: {
          ...sampleSummary,
          verticalPolar: [{ frequencyHz: 1000, anglesDeg: [-90, 0], attenuationDb: [0] }],
        },
      },
      {
        ...validApplyParams,
        summary: {
          ...sampleSummary,
          horizontalPolar: Array.from({ length: 65 }, (_, i) => ({
            frequencyHz: 100 + i,
            anglesDeg: [0],
            attenuationDb: [0],
          })),
        },
      },
      {
        ...validApplyParams,
        summary: {
          ...sampleSummary,
          verticalPolar: [
            {
              frequencyHz: 1000,
              anglesDeg: Array.from({ length: 722 }, (_, i) => i),
              attenuationDb: Array.from({ length: 722 }, () => 0),
            },
          ],
        },
      },
    ];
    for (const badPayload of invalidPayloads) {
      expect(
        validateEmbedMessage({
          type: 'rpc-request',
          requestId: 'r-bad',
          method: 'apply-model-specs',
          payload: badPayload,
        }).valid,
      ).toBe(false);
    }

    // End-to-end host <-> guest applyModelSpecs RPC & request-asset sha256
    const { hostWin, guestWin, iframe } = createWindowBridge(
      'https://manifest.mkrsound.com',
      'https://speakersim.mkrsound.com',
    );
    const appliedCalls: EmbedApplyModelSpecsParams[] = [];

    const host = new EmbedHost({
      expectedOrigin: 'https://speakersim.mkrsound.com',
      iframe,
      window: hostWin,
      getInitPayload: () => ({
        ...makeSampleInitPayload(),
        scope: 'model',
        modelContext: validModelContext,
      }),
      onRequestAsset: async ({ assetId }) => ({
        assetId,
        filename: 'QSC_K12_2.gll',
        mimeType: 'application/octet-stream',
        bytes: new Uint8Array([1, 2, 3]).buffer,
        sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      }),
      onApplyModelSpecs: async (params) => {
        appliedCalls.push(params);
        return { applied: true, cachedOnAttachment: true };
      },
    });
    cleanups.push(() => host.dispose());

    let resolveInit!: () => void;
    const initDone = new Promise<void>((resolve) => {
      resolveInit = resolve;
    });
    const guest = new EmbedGuest({
      appKind: 'speakersim',
      window: guestWin,
      onInit: (init) => {
        expect(init.scope).toBe('model');
        expect(init.modelContext?.modelId).toBe('mod-k12');
        resolveInit();
      },
    });
    cleanups.push(() => guest.destroy());

    await initDone;
    const fetchedAsset = await guest.requestAsset('att-gll-1');
    expect(fetchedAsset.sha256).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );

    const applyRes = await guest.applyModelSpecs(validApplyParams);
    expect(applyRes).toEqual({ applied: true, cachedOnAttachment: true });
    expect(appliedCalls).toEqual([validApplyParams]);

    // Host without onApplyModelSpecs returns UNSUPPORTED_METHOD
    const {
      hostWin: hostWin2,
      guestWin: guestWin2,
      iframe: iframe2,
    } = createWindowBridge('https://manifest.mkrsound.com', 'https://speakersim.mkrsound.com');
    const hostNoHandler = new EmbedHost({
      expectedOrigin: 'https://speakersim.mkrsound.com',
      iframe: iframe2,
      window: hostWin2,
      getInitPayload: () => ({
        ...makeSampleInitPayload(),
        scope: 'model',
        modelContext: validModelContext,
      }),
    });
    cleanups.push(() => hostNoHandler.dispose());

    let resolveInit2!: () => void;
    const initDone2 = new Promise<void>((resolve) => {
      resolveInit2 = resolve;
    });
    const guest2 = new EmbedGuest({
      appKind: 'speakersim',
      window: guestWin2,
      onInit: () => resolveInit2(),
    });
    cleanups.push(() => guest2.destroy());

    await initDone2;
    await expect(guest2.applyModelSpecs(validApplyParams)).rejects.toMatchObject({
      name: 'EmbedRpcError',
      code: 'UNSUPPORTED_METHOD',
    });
  });

  it('validates v1 document-switching fields, preserves legacy v1 compatibility, and rejects invalid payloads', () => {
    const sampleDocs: readonly HostDocumentDescriptor[] = [
      { id: 'doc-1', label: 'Main Stage', revision: 3 },
      { id: 'doc-2', label: 'Acoustic B', revision: 0 },
    ];

    // Legacy v1 ready and init without document-switching fields stay valid
    expect(
      validateEmbedMessage({
        type: 'ready',
        protocolVersion: 1,
        supportedProtocolVersions: [1],
        appKind: 'stageplot',
      }).valid,
    ).toBe(true);
    expect(
      validateEmbedMessage({
        type: 'init',
        protocolVersion: 1,
        ...makeSampleInitPayload(),
      }).valid,
    ).toBe(true);

    // supportsDocumentSwitching on ready
    expect(
      validateEmbedMessage({
        type: 'ready',
        protocolVersion: 1,
        supportedProtocolVersions: [1],
        appKind: 'speakersim',
        supportsDocumentSwitching: true,
      }).valid,
    ).toBe(true);
    expect(
      validateEmbedMessage({
        type: 'ready',
        protocolVersion: 1,
        supportedProtocolVersions: [1],
        appKind: 'speakersim',
        supportsDocumentSwitching: 'yes',
      }).valid,
    ).toBe(false);

    // siblingDocuments & canManageDocuments on init
    expect(
      validateEmbedMessage({
        type: 'init',
        protocolVersion: 1,
        ...makeSampleInitPayload(),
        siblingDocuments: sampleDocs,
        canManageDocuments: true,
      }).valid,
    ).toBe(true);

    const invalidInitCases: ReadonlyArray<Record<string, unknown>> = [
      { canManageDocuments: 'true' },
      { siblingDocuments: 'not-an-array' },
      { siblingDocuments: [null] },
      { siblingDocuments: [{ id: '', label: 'Main', revision: 1 }] },
      { siblingDocuments: [{ id: '   ', label: 'Main', revision: 1 }] },
      { siblingDocuments: [{ id: 'doc-1', label: '', revision: 1 }] },
      { siblingDocuments: [{ id: 'doc-1', label: '   ', revision: 1 }] },
      { siblingDocuments: [{ id: 'doc-1', label: 'Main', revision: -1 }] },
      { siblingDocuments: [{ id: 'doc-1', label: 'Main', revision: 1.5 }] },
      { siblingDocuments: [{ id: 'doc-1', label: 'Main', revision: '1' }] },
    ];
    for (const extra of invalidInitCases) {
      expect(
        validateEmbedMessage({
          type: 'init',
          protocolVersion: 1,
          ...makeSampleInitPayload(),
          ...extra,
        }).valid,
      ).toBe(false);
    }

    // documents-updated validation
    const validUpdated: EmbedDocumentsUpdatedMessage = {
      type: 'documents-updated',
      activeDocumentId: 'doc-1',
      documents: sampleDocs,
      canManageDocuments: false,
    };
    expect(validateEmbedMessage(validUpdated).valid).toBe(true);

    const invalidUpdatedCases: ReadonlyArray<Record<string, unknown>> = [
      { ...validUpdated, activeDocumentId: '' },
      { ...validUpdated, activeDocumentId: '   ' },
      { ...validUpdated, canManageDocuments: 1 },
      { ...validUpdated, documents: 'bad' },
      { ...validUpdated, documents: [{ id: 'doc-1', label: 'Main', revision: -2 }] },
      { ...validUpdated, documents: [{ id: '', label: 'Main', revision: 0 }] },
      { ...validUpdated, documents: [{ id: 'doc-1', label: '', revision: 0 }] },
    ];
    for (const msg of invalidUpdatedCases) {
      expect(validateEmbedMessage(msg).valid).toBe(false);
    }

    // document-action validation
    const validActions: readonly EmbedDocumentActionMessage[] = [
      { type: 'document-action', action: 'select', documentId: 'doc-2' },
      { type: 'document-action', action: 'create' },
      { type: 'document-action', action: 'rename' },
      { type: 'document-action', action: 'rename', documentId: 'doc-1' },
      { type: 'document-action', action: 'delete', documentId: 'doc-2' },
    ];
    for (const msg of validActions) {
      expect(validateEmbedMessage(msg).valid).toBe(true);
    }

    const invalidActions: ReadonlyArray<Record<string, unknown>> = [
      { type: 'document-action', action: 'select' },
      { type: 'document-action', action: 'select', documentId: '' },
      { type: 'document-action', action: 'select', documentId: '   ' },
      { type: 'document-action', action: 'duplicate', documentId: 'doc-1' },
      { type: 'document-action', action: 'rename', documentId: '' },
      { type: 'document-action', action: 'delete', documentId: '  ' },
    ];
    for (const msg of invalidActions) {
      expect(validateEmbedMessage(msg).valid).toBe(false);
    }
  });

  it('propagates supportsDocumentSwitching, siblingDocuments, documents-updated, and document-action over MessageChannel', async () => {
    const { hostWin, guestWin, iframe } = createWindowBridge(
      'https://manifest.mkrsound.com',
      'https://stageplot.mkrsound.com',
    );

    const initialDocs: readonly HostDocumentDescriptor[] = [
      { id: 'doc-1', label: 'Main Stage', revision: 3 },
      { id: 'doc-2', label: 'B Stage', revision: 1 },
    ];
    const connectedReady: EmbedReadyMessage[] = [];
    const receivedActions: EmbedDocumentActionMessage[] = [];
    const hostErrors: unknown[] = [];

    const host = new EmbedHost({
      expectedOrigin: 'https://stageplot.mkrsound.com',
      iframe,
      window: hostWin,
      getInitPayload: () => ({
        ...makeSampleInitPayload(),
        siblingDocuments: initialDocs,
        canManageDocuments: true,
      }),
      onConnected: (ready) => connectedReady.push(ready),
      onDocumentAction: (action) => receivedActions.push(action),
      onError: (err) => hostErrors.push(err),
    });
    cleanups.push(() => host.dispose());

    const docUpdates: EmbedDocumentsUpdatedMessage[] = [];
    let initDocs: readonly HostDocumentDescriptor[] | undefined;
    let initCanManage: boolean | undefined;
    let resolveInit!: () => void;
    const initDone = new Promise<void>((resolve) => {
      resolveInit = resolve;
    });

    const guest = new EmbedGuest({
      appKind: 'stageplot',
      supportsDocumentSwitching: true,
      window: guestWin,
      onInit: (init) => {
        initDocs = init.siblingDocuments;
        initCanManage = init.canManageDocuments;
        resolveInit();
      },
      onDocumentsUpdated: (payload) => docUpdates.push(payload),
    });
    cleanups.push(() => guest.destroy());

    await initDone;
    expect(connectedReady).toHaveLength(1);
    expect(connectedReady[0]?.supportsDocumentSwitching).toBe(true);
    expect(initDocs).toEqual(initialDocs);
    expect(initCanManage).toBe(true);

    // Host -> Guest documents-updated
    const updatedDocs: readonly HostDocumentDescriptor[] = [
      { id: 'doc-1', label: 'Main Stage', revision: 4 },
      { id: 'doc-2', label: 'B Stage', revision: 1 },
      { id: 'doc-3', label: 'VIP Lounge', revision: 0 },
    ];
    expect(
      host.sendDocumentsUpdated({
        activeDocumentId: 'doc-3',
        documents: updatedDocs,
        canManageDocuments: false,
      }),
    ).toBe(true);

    // Guest -> Host document-action validation & round-trip
    expect(guest.requestDocumentAction('select')).toBe(false);
    expect(guest.requestDocumentAction('select', '   ')).toBe(false);
    expect(guest.requestDocumentAction('rename', '  ')).toBe(false);
    expect(guest.requestDocumentAction('select', 'doc-2')).toBe(true);
    expect(guest.requestDocumentAction('create')).toBe(true);
    expect(guest.requestDocumentAction('rename', 'doc-1')).toBe(true);
    expect(guest.requestDocumentAction('delete', 'doc-2')).toBe(true);

    await new Promise((r) => setTimeout(r, 20));
    expect(docUpdates).toEqual([
      {
        type: 'documents-updated',
        activeDocumentId: 'doc-3',
        documents: updatedDocs,
        canManageDocuments: false,
      },
    ]);
    expect(receivedActions).toEqual([
      { type: 'document-action', action: 'select', documentId: 'doc-2' },
      { type: 'document-action', action: 'create' },
      { type: 'document-action', action: 'rename', documentId: 'doc-1' },
      { type: 'document-action', action: 'delete', documentId: 'doc-2' },
    ]);
    expect(hostErrors).toEqual([]);
  });

  it('omits supportsDocumentSwitching for legacy guests and survives malformed document messages', async () => {
    const { hostWin, guestWin, iframe } = createWindowBridge(
      'https://manifest.mkrsound.com',
      'https://speakersim.mkrsound.com',
    );

    const connectedReady: EmbedReadyMessage[] = [];
    const hostErrors: unknown[] = [];
    let hostPort: MessagePort | null = null;

    const host = new EmbedHost({
      expectedOrigin: 'https://speakersim.mkrsound.com',
      iframe,
      window: hostWin,
      createMessageChannel: () => {
        const ch = new MessageChannel();
        hostPort = ch.port1;
        return ch;
      },
      getInitPayload: () => makeSampleInitPayload(),
      onConnected: (ready) => connectedReady.push(ready),
      onError: (err) => hostErrors.push(err),
    });
    cleanups.push(() => host.dispose());

    const docUpdates: EmbedDocumentsUpdatedMessage[] = [];
    let resolveInit!: () => void;
    const initDone = new Promise<void>((resolve) => {
      resolveInit = resolve;
    });

    const guest = new EmbedGuest({
      appKind: 'speakersim',
      window: guestWin,
      onInit: () => resolveInit(),
      onDocumentsUpdated: (payload) => docUpdates.push(payload),
    });
    cleanups.push(() => guest.destroy());

    await initDone;
    expect(connectedReady).toHaveLength(1);
    expect(connectedReady[0]?.supportsDocumentSwitching).toBeUndefined();

    // Malformed documents-updated on port is ignored by guest
    hostPort!.postMessage({
      type: 'documents-updated',
      activeDocumentId: '',
      documents: [],
      canManageDocuments: true,
    });
    await new Promise((r) => setTimeout(r, 15));
    expect(docUpdates).toEqual([]);
    expect(hostErrors).toEqual([]);
  });

  it('maintains bidirectional legacy v1 compatibility and pre/post-lifecycle safety', async () => {
    // 1. Updated guest (supportsDocumentSwitching: true) <-> Legacy v1 host (no siblingDocuments, no onDocumentAction)
    const { hostWin, guestWin, iframe } = createWindowBridge(
      'https://manifest.mkrsound.com',
      'https://stageplot.mkrsound.com',
    );
    const legacyHostErrors: unknown[] = [];
    const legacyHost = new EmbedHost({
      expectedOrigin: 'https://stageplot.mkrsound.com',
      iframe,
      window: hostWin,
      getInitPayload: () => makeSampleInitPayload(),
      onSave: async (params) => ({
        revision: (params.baseRevision ?? 0) + 1,
        updatedAt: '2026-12-26T10:00:00.000Z',
        summarySha256: 'ok',
        readiness: { isReady: true, shortfallCount: 0 },
      }),
      onError: (err) => legacyHostErrors.push(err),
    });
    cleanups.push(() => legacyHost.dispose());

    expect(
      legacyHost.sendDocumentsUpdated({
        activeDocumentId: 'doc-1',
        documents: [],
        canManageDocuments: false,
      }),
    ).toBe(false);

    let initPayload!: Awaited<ReturnType<typeof Promise.resolve<EmbedInitPayload>>>;
    let resolveInit!: () => void;
    const initDone = new Promise<void>((resolve) => {
      resolveInit = resolve;
    });

    const updatedGuest = new EmbedGuest({
      appKind: 'stageplot',
      supportsDocumentSwitching: true,
      window: guestWin,
      autoStart: false,
      onInit: (init) => {
        initPayload = init;
        resolveInit();
      },
    });
    cleanups.push(() => updatedGuest.destroy());

    // Pre-handshake document actions fail cleanly
    expect(updatedGuest.requestDocumentAction('select', 'doc-1')).toBe(false);
    expect(updatedGuest.requestDocumentAction('create')).toBe(false);

    updatedGuest.start();
    await initDone;

    expect(initPayload.siblingDocuments).toBeUndefined();
    expect(initPayload.canManageDocuments).toBeUndefined();

    // Guest sends document-action to legacy host without onDocumentAction -> no crash, RPCs stay healthy
    expect(updatedGuest.requestDocumentAction('select', 'doc-2')).toBe(true);
    expect(updatedGuest.requestDocumentAction('create')).toBe(true);
    const saveRes = await updatedGuest.save({
      baseRevision: 3,
      documentJson: '{}',
      summary: makeSampleSummary(),
    });
    expect(saveRes.revision).toBe(4);
    expect(legacyHostErrors).toEqual([]);

    // Post-destroy / post-dispose return false cleanly
    updatedGuest.destroy();
    expect(updatedGuest.requestDocumentAction('select', 'doc-1')).toBe(false);
    legacyHost.dispose();
    expect(
      legacyHost.sendDocumentsUpdated({
        activeDocumentId: 'doc-1',
        documents: [],
        canManageDocuments: false,
      }),
    ).toBe(false);

    // 2. Legacy v1 guest (no onDocumentsUpdated, no supportsDocumentSwitching) <-> Updated host
    const bridge2 = createWindowBridge(
      'https://manifest.mkrsound.com',
      'https://speakersim.mkrsound.com',
    );
    const host2Ready: EmbedReadyMessage[] = [];
    const host2 = new EmbedHost({
      expectedOrigin: 'https://speakersim.mkrsound.com',
      iframe: bridge2.iframe,
      window: bridge2.hostWin,
      getInitPayload: () => ({
        ...makeSampleInitPayload(),
        siblingDocuments: [{ id: 'doc-1', label: 'Main Sim', revision: 1 }],
        canManageDocuments: true,
      }),
      onConnected: (ready) => host2Ready.push(ready),
    });
    cleanups.push(() => host2.dispose());

    const legacyGuestErrors: unknown[] = [];
    let resolveInit2!: () => void;
    const initDone2 = new Promise<void>((resolve) => {
      resolveInit2 = resolve;
    });
    const legacyGuest = new EmbedGuest({
      appKind: 'speakersim',
      window: bridge2.guestWin,
      onInit: () => resolveInit2(),
      onError: (err) => legacyGuestErrors.push(err),
    });
    cleanups.push(() => legacyGuest.destroy());

    await initDone2;
    expect(host2Ready[0]?.supportsDocumentSwitching).toBeUndefined();
    expect(
      host2.sendDocumentsUpdated({
        activeDocumentId: 'doc-1',
        documents: [{ id: 'doc-1', label: 'Main Sim', revision: 2 }],
        canManageDocuments: true,
      }),
    ).toBe(true);
    await new Promise((r) => setTimeout(r, 15));
    expect(legacyGuest.isConnected).toBe(true);
    expect(legacyGuestErrors).toEqual([]);
  });

  it('rejects prototype-pollution keys, non-finite revisions, oversized/whitespace inputs, and malformed port document-action messages', async () => {
    // Prototype-pollution & JSON.parse payloads never mutate Object.prototype
    const pollutedUpdated = JSON.parse(
      '{"type":"documents-updated","activeDocumentId":"doc-1","canManageDocuments":true,"documents":[{"id":"doc-1","label":"Main","revision":0}],"__proto__":{"polluted":true}}',
    ) as unknown;
    expect(validateEmbedMessage(pollutedUpdated).valid).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();

    // Prototype-pollution action strings & special JS keys as action names are rejected
    for (const badAction of [
      '__proto__',
      'constructor',
      'toString',
      'valueOf',
      '',
      '   ',
      'SELECT',
      123,
      null,
    ]) {
      expect(
        validateEmbedMessage({
          type: 'document-action',
          action: badAction,
          documentId: 'doc-1',
        }).valid,
      ).toBe(false);
    }

    // Non-finite & negative revisions rejected; 0 and MAX_SAFE_INTEGER accepted
    for (const badRev of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      -1,
      1.25,
      '2',
      null,
    ]) {
      expect(
        validateEmbedMessage({
          type: 'documents-updated',
          activeDocumentId: 'doc-1',
          canManageDocuments: true,
          documents: [{ id: 'doc-1', label: 'Main', revision: badRev }],
        }).valid,
      ).toBe(false);
    }
    expect(
      validateEmbedMessage({
        type: 'documents-updated',
        activeDocumentId: 'doc-1',
        canManageDocuments: false,
        documents: [{ id: 'doc-1', label: 'A'.repeat(10_000), revision: Number.MAX_SAFE_INTEGER }],
      }).valid,
    ).toBe(true);

    // Malformed document-action over MessagePort -> EmbedHost invokes onError, never onDocumentAction
    const { hostWin, guestWin, iframe } = createWindowBridge(
      'https://manifest.mkrsound.com',
      'https://stageplot.mkrsound.com',
    );
    const receivedActions: EmbedDocumentActionMessage[] = [];
    const hostErrors: unknown[] = [];

    const host = new EmbedHost({
      expectedOrigin: 'https://stageplot.mkrsound.com',
      iframe,
      window: hostWin,
      getInitPayload: () => makeSampleInitPayload(),
      onDocumentAction: (action) => receivedActions.push(action),
      onError: (err) => hostErrors.push(err),
    });
    cleanups.push(() => host.dispose());

    let guestPort: MessagePort | null = null;
    const origAddListener = guestWin.addEventListener.bind(guestWin);
    guestWin.addEventListener = (type, listener) => {
      origAddListener(type, (ev) => {
        if (ev.ports?.[0]) guestPort = ev.ports[0];
        listener(ev);
      });
    };

    let resolveInit!: () => void;
    const initDone = new Promise<void>((resolve) => {
      resolveInit = resolve;
    });
    const guest = new EmbedGuest({
      appKind: 'stageplot',
      supportsDocumentSwitching: true,
      window: guestWin,
      onInit: () => resolveInit(),
    });
    cleanups.push(() => guest.destroy());

    await initDone;
    expect(guestPort).not.toBeNull();

    // Send malformed actions directly over MessagePort
    guestPort!.postMessage({ type: 'document-action', action: 'select' });
    guestPort!.postMessage({ type: 'document-action', action: 'select', documentId: '   ' });
    guestPort!.postMessage({ type: 'document-action', action: '__proto__', documentId: 'doc-1' });
    guestPort!.postMessage({ type: 'document-action', action: 'rename', documentId: '' });

    // Valid trimmed action from guest
    expect(guest.requestDocumentAction('select', '  doc-2  ')).toBe(true);
    expect(guest.requestDocumentAction('select', null as unknown as string)).toBe(false);

    await new Promise((r) => setTimeout(r, 20));
    expect(hostErrors).toHaveLength(4);
    expect(receivedActions).toEqual([
      { type: 'document-action', action: 'select', documentId: 'doc-2' },
    ]);
  });
});
