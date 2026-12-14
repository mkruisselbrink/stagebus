# 03. Multi-Repo Suite Architecture & Cross-App Integration Plan

This document outlines a practical, phased plan for integrating **`StageManifest`**, **`WebSpeakerSim`**, **`WebMixDesk`**, and **`WebSoundMeter`**—both at the user-workflow level (acoustic projects, stage plots, and patch-list-to-console configuration) and at the shared code level (contracts, PWA, state, UI, DSP/charting)—**without merging all four applications into one giant monorepo**.

---

## 1. Current-State Audit Across All 4 Apps

Inspecting both `WebSoundTools` (branch `feat/web-mix-desk`) and `StageManifest` shows that the four applications already share remarkably similar engineering conventions (TypeScript 6, Vite, Lit 3 Web Components, zero-DOM worker-safe core layers, Vitest + Playwright, MIT license), but have diverged in repo topology and duplicated several foundational utilities:

| App                 | Current Repo    | Runtime & Persistence                                            | Shared Packages Used Today                                                                                                              | Theme Model                            |
| :------------------ | :-------------- | :--------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------- |
| **`WebSoundMeter`** | `WebSoundTools` | Browser PWA (AudioWorklet, `SharedArrayBuffer` / COOP+COEP, IDB) | `@foh/dsp`, `@foh/acoustics`, `@foh/canvas`, `@foh/charts`, `@foh/state`, `@foh/pwa`, `@foh/ui`                                         | Dark-only (`--foh-*`)                  |
| **`WebSpeakerSim`** | `WebSoundTools` | Browser PWA (WebGL2, sim worker, COOP+COEP, IDB)                 | `@foh/dsp`, `@foh/acoustics`, `@foh/canvas`, `@foh/charts`, `@foh/state`, `@foh/pwa`, `@foh/ui`                                         | Dark-only (`--foh-*`)                  |
| **`WebMixDesk`**    | `WebSoundTools` | Browser PWA + optional Node `@foh/mixer-bridge` (LAN/UDP/USB)    | `@foh/dsp`, `@foh/canvas`, `@foh/charts`, `@foh/state`, `@foh/pwa`, `@foh/ui`, **`@foh/mixer-core`**, **`@foh/mixer-bridge`**           | Dark-only (`--foh-*`)                  |
| **`StageManifest`** | `StageManifest` | Offline-first PWA + Node 26 Hono/SQLite server + MCP server      | `@stagemanifest/core`, `@stagemanifest/state`, `@stagemanifest/pwa`, `@stagemanifest/ui`, `@stagemanifest/server`, `@stagemanifest/mcp` | Light + Dark (`light-dark()` `--sm-*`) |

### Concrete Findings Driving This Plan

1. **Tight DSP/Chart Coupling Inside `WebSoundTools`:** `WebSoundMeter`, `WebSpeakerSim`, and `WebMixDesk` all depend on `@foh/dsp`, `@foh/canvas`, `@foh/charts` (e.g., `wmd-peq-chart.ts`), `@foh/state`, `@foh/pwa`, and `@foh/ui`. Only `@foh/acoustics` is limited to `WebSoundMeter` + `WebSpeakerSim`, and only `@foh/mixer-core` + `@foh/mixer-bridge` are exclusive to `WebMixDesk`.
2. **Duplicated Infrastructure Between `WebSoundTools` and `StageManifest`:**
   - **PWA:** `@foh/pwa` (`register-sw`, `sw-core` with COOP/COEP, `vite-pwa-plugin`, `wco`) and `@stagemanifest/pwa` (`client`, `sw`, `vite`) solve the exact same problem with the exact same 3-entrypoint pattern.
   - **Persistence & State:** `@foh/state` (`IdbRepository` with strict durability + memory fallback, `ReactiveUndoStore`, `workspace-autosave`, `url-search-sync`) overlaps heavily with `@stagemanifest/state`.
   - **UI Primitives & Controllers:** Both `@foh/ui` and `@stagemanifest/ui` implement Lit modals (`FohModal` / `SmModal`), toasts (`FohToast` / `SmToast`), and base control styles, while `@foh/ui` also has reusable `ShellWindowController`, `StoreSubscriptionController`, `shortcut-router`, and `foh-popover`, and `@stagemanifest/ui` has `SmComboboxBase` and `SmConfirmDialog`.
3. **Manual Contract Drift Today (`SM ↔ WSS`):** `StageManifest` currently hand-mirrors `WssSpeakerJson`, `WssProjectBundle`, and `WSS_BUILTIN_SPEAKERS` in `packages/core/src/wss/wss-types.ts` (manually kept in sync with `apps/WebSpeakerSim/src/library/builtin-speakers.ts`, `speaker-schema.ts`, and `model/project-types.ts`), and exchanges `.wss-project.json` only via manual file upload/download.
4. **Natural Semantic Fit for `SM → WMD`:** `StageManifest`'s multi-act patch model (`EventAct`, `EventPatchDevice`, `EffectiveInputPatch`, `EffectiveOutputPatch`) aligns directly with `@foh/mixer-core`'s normalized console commands (`set-strip-label`, `set-strip-preamp`, `set-stereo-link`, `set-input-patch`, `set-output-patch`, `set-strip-assign`, `store-scene`) without requiring `StageManifest` to know anything about Behringer X-Air, Allen & Heath XCVI, RME TotalMix, Audient EVO, or Zoom L-20 protocols.

---

## 2. Target Topology: Hub-and-Spoke (Zero-Registry Git Kit)

Rather than one giant monorepo, adopt a **hub-and-spoke topology**: one small, slow-moving shared toolkit repository (**`websound-kit`**) consumed by independent application repositories.

```mermaid
graph TD
  KIT["websound-kit — Shared Git Toolkit (subpath exports)"]

  SM["StageManifest repo — Inventory, Events, Stage Plots, Patch Lists"]
  WMD["WebMixDesk repo — Console Control, mixer-core & mixer-bridge"]
  WST["WebSoundTools repo — WebSoundMeter & WebSpeakerSim"]

  SM -->|"contracts, pwa, state, ui"| KIT
  WMD -->|"contracts, pwa, state, ui, dsp, canvas, charts"| KIT
  WST -->|"contracts, pwa, state, ui, dsp, acoustics, canvas, charts"| KIT

  SM -.->|"wss-project-v1 (postMessage / API / file)"| WST
  SM -.->|"patch-manifest-v1 (postMessage / API / file)"| WMD
```

### Why `websound-kit` Should Be One Package with Subpath Exports (Initially)

- **Pure Git distribution (no npm registry required):** npm's Git dependencies (`"websound-kit": "github:<org>/websound-kit#v0.1.0"`) work cleanly for a single root `package.json`, whereas installing individual sub-packages from a multi-workspace Git repo is poorly supported.
- **Node 26 compatibility:** Node 26 native TypeScript execution refuses to strip types inside `node_modules/`. Adding `"prepare": "tsc -p tsconfig.build.json"` in `websound-kit/package.json` compiles `src/` to `dist/*.js` + `dist/*.d.ts` automatically on `npm install` from Git so Node servers, Vitest, and Vite all consume it cleanly.
- **Zero dependency bloat:** Mark `lit` as an optional `peerDependencies` entry so Node-only packages (`@stagemanifest/core`, `@stagemanifest/server`, `@stagemanifest/mcp`, `mixer-bridge`) can import `websound-kit/contracts` or `websound-kit/dsp` with zero browser/UI dependencies.
- **Future-proof for scoped packages:** Enforcing a strict internal folder DAG via ESLint `no-restricted-imports` ensures that switching later to `@websound/contracts`, `@websound/ui`, `@websound/pwa`, etc. is a mechanical import-path rename with zero logic churn.

### Internal DAG of `websound-kit`

| Subpath                  | Runtime Deps             | Contents                                                                                                                                                                                   |
| :----------------------- | :----------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `websound-kit/contracts` | `0`                      | Versioned interchange schemas (`wss-speaker-v1`, `wss-project-v1`, `WSS_BUILTIN_SPEAKERS`, `patch-manifest-v1`), validators, golden fixtures, and `postMessage` handoff protocol helpers   |
| `websound-kit/pwa/*`     | `0`                      | Unified `./pwa/client`, `./pwa/sw` (with opt-in `crossOriginIsolation: boolean` so WST enables COOP/COEP while SM can omit it), `./pwa/vite`, `./pwa/wco`                                  |
| `websound-kit/state`     | `0`                      | `IdbRepository` (strict durability + `'memory'` fallback), `ReactiveUndoStore`, `workspace-autosave`, `url-search-sync`                                                                    |
| `websound-kit/utils`     | `0`                      | Pure audio/domain helpers (unit conversions, `slugifyFilename`, `downloadTextFile`, etc.)                                                                                                  |
| `websound-kit/dsp`       | `0`                      | Promoted from `@foh/dsp` when `WebMixDesk` splits out                                                                                                                                      |
| `websound-kit/acoustics` | `0` (depends on `./dsp`) | Promoted from `@foh/acoustics` if `WebSpeakerSim` / `WebSoundMeter` split out                                                                                                              |
| `websound-kit/canvas`    | `lit` (optional peer)    | Promoted from `@foh/canvas`                                                                                                                                                                |
| `websound-kit/ui`        | `lit` (optional peer)    | Theme-flexible tokens (supporting both dark-only FOH and `light-dark()`), `ShellWindowController`, `StoreSubscriptionController`, `shortcut-router`, `foh-popover`, modal, toast, combobox |
| `websound-kit/charts`    | `lit` (optional peer)    | Promoted from `@foh/charts`                                                                                                                                                                |

### Fast Local Co-Development Workflow

- **CI & committed `package.json`:** Always pinned to a Git tag or commit SHA (`"websound-kit": "github:<org>/websound-kit#v0.1.0"`).
- **Local UI iteration (instant HMR):** Add an opt-in Vite alias (`LOCAL_KIT=../websound-kit npm run dev`) mapping `websound-kit/*` directly to `../websound-kit/src/*` so `package.json` never gets dirty with `file:..` paths.
- **Local Node/Vitest iteration:** Run `tsc --watch` in `../websound-kit` + `npm link ../websound-kit` while actively developing shared contracts or DSP code.

---

## 3. Cross-App Integration Design

All app-to-app workflows share the same **three-tier transport stack** backed by `websound-kit/contracts`:

1. **Tier 1 — Live Browser Handoff (`window.open` + `postMessage`):** Works across different origins and offline PWAs. The sender opens `<targetUrl>?handoff=opener&source=stagemanifest`; the receiver posts `{ type: 'websound:handoff-ready' }` to `window.opener`; the sender replies with the versioned JSON payload. Round-trip updates post back to `window.opener`.
2. **Tier 2 — Direct URL / API Pull & Push (Self-Hosted `StageManifest`):** `StageManifest`'s Hono server exposes scoped export endpoints (`GET /api/events/:id/export/wss`, `GET /api/events/:id/export/patch`) and optional write-back (`PUT /api/events/:id/import/wss`) for `?importUrl=...` deep links.
3. **Tier 3 — Portable Files (Air-Gapped Baseline):** `.wss-project.json`, `.wss-speaker.json`, and `.sm-patch.json` remain first-class drag-and-drop / file-picker fallbacks.

### Integration A: `StageManifest ↔ WebSpeakerSim`

- **Contract (`websound-kit/contracts`):** Move `WssSpeakerJson`, `WssProjectBundle`, `WSS_BUILTIN_SPEAKERS`, and golden scene fixtures out of both repos into `websound-kit/contracts`. Delete the hand-mirrored copy in `StageManifest/packages/core/src/wss/wss-types.ts`.
- **Outbound (`SM → WSS`):** Clicking **Open in WebSpeakerSim** on an event exports the event's speakers + stage dimensions via `postMessage` (or file fallback) and opens `WebSpeakerSim` with the speakers pre-placed.
- **Return (`WSS → SM`):** Clicking **Send back to StageManifest** in `WebSpeakerSim` posts the updated `.wss-project.json` back to `StageManifest`, updating speaker positions on the event's Stage Plot (`extractWssSpeakerPositions`) and flagging any speaker quantity deltas against the event's pack list.

### Integration B: `StageManifest → WebMixDesk` (Patch List to Console Config)

Keep `StageManifest` **strictly console-agnostic** and let `WebMixDesk` own hardware/driver translation:

- **Contract (`patch-manifest-v1` in `websound-kit/contracts`):**
  - Event metadata (`eventId`, `eventName`, `exportedAt`)
  - Named patch devices (`id`, `role: 'mixer' | 'stagebox' | 'subsnake'`, `label`, `modelName`)
  - Ordered acts (`actId`, `name`, `actKind`, resolved against `festival_base`)
  - Per-act effective input channels (`channelNumber`, `sourceName`, `shortLabelHint?`, `phantom48v`, `stereoGroupKey?`, `signalType`, `gearModelName?`, `stageboxHop?`, `notes`)
  - Per-act effective output buses (`outputNumber`, `busName`, `destinationLabel`, `signalType`, `returnHop?`, `notes`)
- **Console Patch Mapper inside `WebMixDesk`:**
  1. Receives `patch-manifest-v1` via `postMessage` handoff or `.sm-patch.json` import.
  2. Inspects the active driver's `ConsoleCapabilities` (input count, bus/aux count, max scribble-strip label length, phantom power & stereo-link support, routing matrix).
  3. Shows a **preview & conflict diff modal** (e.g., truncating long source names to the console's scribble-strip character limit, choosing which act to apply, flagging channels exceeding desk capacity).
  4. On confirm, emits deterministic `@foh/mixer-core` `MixerCommand`s (`set-strip-label`, `set-strip-preamp`, `set-stereo-link`, `set-input-patch`, `set-output-patch`, `set-strip-assign`, and optional `store-scene` per act).

---

## 4. Phased Migration Roadmap

### Phase 1 — Bootstrap `websound-kit` (No App Splits Yet)

1. Create the `websound-kit` Git repository with `exports`, `"prepare": "tsc -p tsconfig.build.json"`, and ESLint DAG rules.
2. Populate `websound-kit/contracts` with `wss-speaker-v1`, `wss-project-v1`, `WSS_BUILTIN_SPEAKERS`, golden fixtures, and the `postMessage` handoff helper.
3. Unify `@foh/pwa` and `@stagemanifest/pwa` into `websound-kit/pwa/*` (adding opt-in `crossOriginIsolation: boolean`).
4. Extract `@foh/state` into `websound-kit/state` and adopt it in both `WebSoundTools` and `StageManifest`.
5. Update `StageManifest` and `WebSpeakerSim` to consume `websound-kit` via Git tag + `LOCAL_KIT` Vite alias; remove the duplicated WSS types in `StageManifest`.

### Phase 2 — Ship Both Cross-App Integrations

1. Implement `SM ↔ WSS` live `postMessage` round-trip handoff (plus optional SM server export URL).
2. Define `patch-manifest-v1` in `websound-kit/contracts` with golden fixtures tested in both `StageManifest` and `WebMixDesk` CI.
3. Add `Export Patch Manifest` / `Send to WebMixDesk` in `StageManifest` and the **Console Patch Mapper** modal in `WebMixDesk`.

### Phase 3 — Split `WebMixDesk` Into Its Own Repository

1. Promote `@foh/dsp`, `@foh/canvas`, `@foh/charts`, and the theme-flexible core of `@foh/ui` into `websound-kit` (supporting both dark-only FOH defaults and `light-dark()` overrides).
2. Move `apps/WebMixDesk`, `packages/mixer-core`, and `packages/mixer-bridge` into a dedicated `WebMixDesk` repository consuming `websound-kit`.
3. Remove `WebMixDesk`, `mixer-core`, and `mixer-bridge` from `WebSoundTools`, leaving `WebSoundTools` focused cleanly on acoustic measurement and prediction.

### Phase 4 (Optional) — Split `WebSpeakerSim` & `WebSoundMeter`

- Only pursue if `WebSpeakerSim` and `WebSoundMeter` diverge in release cadence or contributor workflow.
- Because `WebSoundMeter` and `WebSpeakerSim` share `@foh/acoustics`, `@foh/dsp`, `@foh/canvas`, and `@foh/charts` tightly, keeping them together in a leaner `WebSoundTools` repo is low-friction until a split clearly pays off. If/when you split them, promote `@foh/acoustics` into `websound-kit/acoustics` first, then split the two apps cleanly.

---

## 5. Guardrails & Open Decisions

- **Theme Convergence:** Keep `websound-kit/ui` tokens neutral and overrideable via CSS custom properties (`color-scheme` controlled by the host app), so `WebSoundMeter` / `WebSpeakerSim` / `WebMixDesk` stay dark-console-first while `StageManifest` keeps full `light-dark()` support.
- **Rule of Two for Shared UI:** Only promote a component (e.g., `SmComboboxBase`, `FohDspChainEditor`) into `websound-kit/ui` once a second app actually needs it; keep shared UI components stateless (properties/slots in, `CustomEvent`s out).
- **Contract Regression Tests:** Every schema in `websound-kit/contracts` carries golden JSON fixtures validated by unit tests in all consuming repos so cross-repo schema breaks are caught immediately in CI.
