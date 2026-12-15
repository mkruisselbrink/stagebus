# 03. Multi-Repo Suite Architecture & Cross-App Integration Plan

This document outlines a practical, split-first plan for separating **`WebSoundMeter`**, **`WebSpeakerSim`**, and **`WebMixDesk`** into standalone repositories alongside **`StageManifest`**—sharing common infrastructure through a lightweight developer-only Git library (**`stagebus`**) and connecting the apps via versioned interchange contracts and live browser handoffs.

---

## 1. Current-State Audit Across All 4 Apps

Inspecting both `WebSoundTools` (branch `feat/web-mix-desk`) and `StageManifest` shows that all four apps share nearly identical engineering foundations (TypeScript 6, Vite, Lit 3 Web Components, zero-DOM worker-safe core layers, Vitest + Playwright, MIT license):

| App                 | Current Repo                          | Runtime & Persistence                                            | Theme Model                            |
| :------------------ | :------------------------------------ | :--------------------------------------------------------------- | :------------------------------------- |
| **`WebSoundMeter`** | `WebSoundTools` (`main`)              | Browser PWA (AudioWorklet, `SharedArrayBuffer` / COOP+COEP, IDB) | Dark-only (`--foh-*`)                  |
| **`WebSpeakerSim`** | `WebSoundTools` (`main`)              | Browser PWA (WebGL2, sim worker, COOP+COEP, IDB)                 | Dark-only (`--foh-*`)                  |
| **`WebMixDesk`**    | `WebSoundTools` (`feat/web-mix-desk`) | Browser PWA + optional Node `mixer-bridge` (LAN/UDP/USB)         | Dark-only (`--foh-*`)                  |
| **`StageManifest`** | `StageManifest` (`main`)              | Offline-first PWA + Node 26 Hono/SQLite server + MCP server      | Light + Dark (`light-dark()` `--sm-*`) |

### Actual `@foh/*` Import Audit (`WebSoundTools`)

Counting direct imports across `apps/*/src` confirms which packages are genuinely shared versus single-app-only:

| Package                 |      WSM       |   WSS    |      WMD       | Placement Verdict                                                                    |
| :---------------------- | :------------: | :------: | :------------: | :----------------------------------------------------------------------------------- |
| **`@foh/dsp`**          |       20       |    13    |       5        | **Move to `stagebus`** (3/3 apps + dep of `acoustics`, `charts`, `ui`, `mixer-core`) |
| **`@foh/ui`**           |       22       |    19    |       15       | **Move to `stagebus`** (3/3 apps + overlaps with `StageManifest`)                    |
| **`@foh/state`**        |       5        |    4     |       3        | **Move to `stagebus`** (3/3 apps + overlaps with `StageManifest`)                    |
| **`@foh/pwa`**          |    1 + vite    | 2 + vite |    1 + vite    | **Move to `stagebus`** (3/3 apps + mirrors `@stagemanifest/pwa`)                     |
| **`@foh/charts`**       |       4        |    2     |       2        | **Move to `stagebus`** (3/3 apps)                                                    |
| **`@foh/canvas`**       | _(via charts)_ |    2     | _(via charts)_ | **Move to `stagebus`** (direct in WSS + required by `charts`)                        |
| **`@foh/acoustics`**    |       7        |    15    | _(via charts)_ | **Move to `stagebus`** (2/3 apps + required by `charts`)                             |
| **`@foh/mixer-core`**   |       0        |    0     |     **50**     | **Keep inside `WebMixDesk` repo** (WMD-only)                                         |
| **`@foh/mixer-bridge`** |       0        |    0     |    **WMD**     | **Keep inside `WebMixDesk` repo** (WMD-only)                                         |

### Additional Cross-Repo Findings

1. **Duplicated Infrastructure Between `WebSoundTools` and `StageManifest`:**
   - **PWA:** `@foh/pwa` (`register-sw`, `sw-core` with COOP/COEP, `vite-pwa-plugin`, `wco`) and `@stagemanifest/pwa` (`client`, `sw`, `vite`) share the exact same 3-entrypoint pattern.
   - **State:** `@foh/state` (`IdbRepository` with strict durability + `'memory'` fallback, `ReactiveUndoStore`, `workspace-autosave`, `url-search-sync`) overlaps with `@stagemanifest/state`.
   - **UI:** Both `@foh/ui` and `@stagemanifest/ui` implement Lit modals, toasts, and base controls; `@foh/ui` is currently dark-only (`--foh-*`) while `@stagemanifest/ui` uses `light-dark()` (`--sm-*`). Normalizing shared UI primitives to the neutral `sb-*` prefix avoids pulling FOH-specific naming into `StageManifest`.
2. **Manual Contract Drift Today (`SM ↔ WSS`):** `StageManifest` hand-mirrors `WssSpeakerJson`, `WssProjectBundle`, and `WSS_BUILTIN_SPEAKERS` in `packages/core/src/wss/wss-types.ts` (manually synced with `apps/WebSpeakerSim/src/library/builtin-speakers.ts`, `speaker-schema.ts`, and `model/project-types.ts`).
3. **Natural Semantic Fit for `SM → WMD`:** `StageManifest`'s multi-act patch model (`EventAct`, `EventPatchDevice`, `EffectiveInputPatch`, `EffectiveOutputPatch`) maps cleanly onto `@foh/mixer-core`'s normalized commands (`set-strip-label`, `set-strip-preamp`, `set-stereo-link`, `set-input-patch`, `set-output-patch`, `set-strip-assign`, `store-scene`) without `StageManifest` knowing anything about console protocols.

---

## 2. Target Topology: 5-Repo Hub-and-Spoke (Zero-Registry Git Library)

Rather than one giant monorepo, adopt a **hub-and-spoke topology**: one shared developer-only library repository (**`stagebus`**) consumed by four independent application repositories.

```mermaid
graph TD
  SB["stagebus — Shared Dev Library (subpath exports, sb-* prefix)"]

  SM["StageManifest — Inventory, Events, Stage Plots, Patch Lists"]
  WSM["WebSoundMeter — Real-Time Dual-FFT & Show SPL"]
  WSS["WebSpeakerSim — 3D Venue SPL Prediction & Array Design"]
  WMD["WebMixDesk — Console Control, mixer-core & mixer-bridge"]

  SM -->|"contracts, pwa, state, ui, doc-tools"| SB
  WSM -->|"dsp, acoustics, canvas, charts, state, pwa, ui, doc-tools"| SB
  WSS -->|"contracts, dsp, acoustics, canvas, charts, state, pwa, ui, doc-tools"| SB
  WMD -->|"contracts, dsp, canvas, charts, state, pwa, ui, doc-tools"| SB

  SM -.->|"wss-project-v1 (postMessage / API / file)"| WSS
  SM -.->|"patch-manifest-v1 (postMessage / API / file)"| WMD
```

### Why `stagebus` Starts as One Package with Subpath Exports

- **Pure Git distribution (no npm registry required):** npm's Git dependencies (`"stagebus": "github:<org>/stagebus#<commit-sha>"`) work cleanly for a single root `package.json`, whereas installing individual sub-packages from a multi-workspace Git repo is poorly supported. Pin directly to immutable commit SHAs day-to-day (tags like `#v0.1.0` are optional for milestones; avoid mutable `#main`).
- **Node 26 compatibility:** Node 26 native TypeScript execution refuses to strip types inside `node_modules/`. Adding `"prepare": "tsc -p tsconfig.build.json"` compiles `src/` to `dist/*.js` + `dist/*.d.ts` automatically on `npm install` from Git so Node servers, Vitest, and Vite all consume it cleanly.
- **Zero dependency bloat:** Mark `lit` as an optional `peerDependencies` entry so Node-only packages (`@stagemanifest/core`, `@stagemanifest/server`, `@stagemanifest/mcp`, `mixer-bridge`) can import `stagebus/contracts` or `stagebus/dsp` with zero UI deps.
- **Trivial future split to scoped packages:** Enforcing a strict internal folder DAG via ESLint `no-restricted-imports` ensures that moving later to `@stagebus/contracts`, `@stagebus/ui`, `@stagebus/pwa`, etc. is a mechanical import-path rename with zero logic churn.

### Internal DAG of `stagebus`

| Subpath              | Runtime Deps           | Contents                                                                                                                                                                                                                                        |
| :------------------- | :--------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stagebus/contracts` | `0`                    | Versioned interchange schemas (`wss-speaker-v1`, `wss-project-v1`, `WSS_BUILTIN_SPEAKERS`, `patch-manifest-v1`), validators, golden fixtures, and `postMessage` handoff helpers                                                                 |
| `stagebus/dsp`       | `0`                    | Lifted from `@foh/dsp`                                                                                                                                                                                                                          |
| `stagebus/acoustics` | `0` (internal `./dsp`) | Lifted from `@foh/acoustics`                                                                                                                                                                                                                    |
| `stagebus/state`     | `0`                    | Lifted from `@foh/state` (`IdbRepository` with strict durability + `'memory'` fallback, `ReactiveUndoStore`, `workspace-autosave`, `url-search-sync`)                                                                                           |
| `stagebus/pwa/*`     | `0`                    | Unified `./pwa/client`, `./pwa/sw` (with opt-in `crossOriginIsolation: boolean` so WSM/WSS/WMD enable COOP/COEP while SM can omit it), `./pwa/vite`, `./pwa/wco`                                                                                |
| `stagebus/canvas`    | `lit` (optional peer)  | Lifted from `@foh/canvas`                                                                                                                                                                                                                       |
| `stagebus/ui`        | `lit` (optional peer)  | Lifted from `@foh/ui` with `sb-*` elements/classes/tokens (`--sb-*`), `light-dark()` theme-flexible defaults, plus promoted SM primitives (`<sb-combobox>`, `<sb-confirm-dialog>`, `<sb-offline-banner>`, `<sb-speaker-acoustics-card>`)        |
| `stagebus/charts`    | `lit` (optional peer)  | Lifted from `@foh/charts` (`SbChartPanelBase`, `<sb-chart-panel>`)                                                                                                                                                                              |
| `stagebus/utils`     | `0`                    | Pure cross-app helpers (metric/imperial `ft`/`m` & `kg`/`lb` conversions, `slugify`, `createId`, `normalizeInstant`, `downloadTextFile`)                                                                                                        |
| `stagebus/doc-tools` | `0` (dev-only)         | Shared Markdown screenshot-spec parser, SVG callout annotation overlay, PWA manifest screenshot helper, docs-integrity validators, `e2e-coverage-fixture`, generic Playwright CUJ runner (`createCujRunner`), and 1:1 Retina `slice-screenshot` |

### Additional Shared Candidates From `StageManifest`

Inspecting `StageManifest` reveals three areas worth bringing into `stagebus` so `WebSoundMeter`, `WebSpeakerSim`, and `WebMixDesk` benefit from them too:

- **CUJ Capture & Visual Review (`stagebus/doc-tools` + shared `cuj-visual-review` skill):**
  - Extract a generic Playwright CUJ runner (`createCujRunner` with `1440×900 @ 2x` desktop and `390×844 @ 2x` mobile presets, fail-fast `pageerror`, `snap`/`snapFull`) modeled on `StageManifest/docs/scripts/capture-cujs.ts`.
  - Move `StageManifest`'s 1:1 Retina band slicer (`slice-screenshot.mjs`) into `stagebus/doc-tools` so dense mixer, patch-table, and 3D-inspector captures can be audited at 1:1 resolution in every app.
  - Generalize the `cuj-visual-review` skill (pixels-first pass, 1:1 slicing, fixture realism, severity rubric) out of `StageManifest`-specific paths so all four apps share the same visual-QA bar.
- **UI Primitives & `light-dark()` Tokens (`stagebus/ui`):**
  - Promote `SmComboboxBase` → `<sb-combobox>`, `SmConfirmDialog` → `<sb-confirm-dialog>`, `SmOfflineBanner` → `<sb-offline-banner>`, and `SmSpeakerAcousticsCard` → `<sb-speaker-acoustics-card>` (shared with `WebSpeakerSim`'s speaker library inspector).
  - Adopt `StageManifest`'s `light-dark()` token architecture in `stagebus/ui` so FOH apps remain dark-by-default (`color-scheme: dark`) while `StageManifest` keeps full light/dark support—and future outdoor-daylight mode becomes trivial in WSM/WSS/WMD.
- **What Stays Strictly in `StageManifest`:** Inventory/logistics domain modules (`availability/`, `containers/`, `enrichment/`, `labels/`, `money.ts`, `readiness/`, `rf/`, `specs/`, `valuation/`, `stage-plot/` power verifier), `interconnect/` (until a second app needs signal-type metadata), and SM's Hono REST `http-client.ts` (though SM's `offline-store.ts` can adopt `stagebus/state`'s `IdbRepository` underneath).

### Fast Local Co-Development Workflow

- **Recommended sibling workspace layout:** Group all repositories under a common parent directory (e.g., `~/Projects/SoundTools/{stagebus,StageManifest,WebSoundMeter,WebSpeakerSim,WebMixDesk}` plus an optional private deploy repo) so relative sibling paths are uniform across every app.
- **Committed `package.json` & CI:** Always pinned to an immutable commit SHA (`"stagebus": "github:<org>/stagebus#<commit-sha>"`; optional SemVer tags for milestones).
- **Local UI iteration (instant HMR):** Opt-in Vite alias (`LOCAL_STAGEBUS=../stagebus npm run dev`) mapping `stagebus/*` directly to `../stagebus/src/*` so `package.json` never gets dirty with `file:..` paths.
- **Local Node/Vitest iteration:** Run `tsc --watch` in `../stagebus` + `npm link ../stagebus` while actively editing shared contracts or DSP code.

### Deployment Separation (Private Deploy Sibling Repo)

Keep all four public application repositories **deployment-agnostic** (no hostnames, reverse-proxy rules, TLS config, or secrets). Maintain a separate **private deploy sibling repository** that:

- Pulls pinned commits of `WebSoundMeter`, `WebSpeakerSim`, and `WebMixDesk` to build and host their static PWA bundles (with required `COOP`/`COEP` headers). Note that `WebMixDesk`'s `mixer-bridge` runs locally on the FOH machine/LAN rather than on a remote server.
- Builds and runs the stateful `StageManifest` Node/SQLite service with persistent storage and backups.
- Injects cross-app integration URLs and allowed origins (e.g., `WebSpeakerSim`, `WebMixDesk`, and `StageManifest` URLs) via environment variables in one place.

---

## 3. Git History & Repo Extraction Strategy

Because `WebMixDesk` is still on `feat/web-mix-desk` (unmerged into `WebSoundTools/main`), splitting before merging keeps `WebSoundTools/main` completely clean and preserves focused history in every new repository.

### Recommended Approach: Filtered History via `git filter-repo`

Run `git filter-repo` on **fresh temporary clones** of `WebSoundTools` (never mutating the working clone) so each new repository retains full `git log` and `git blame` for its own files without dragging unrelated apps' history:

1. **`stagebus` (from `main`):**
   - Keep `packages/dsp/`, `packages/acoustics/`, `packages/canvas/`, `packages/charts/`, `packages/state/`, `packages/pwa/`, `packages/ui/`, generic `docs/scripts/` helpers, `docs/architecture/`, plus root config (`LICENSE`, `.prettierrc.json`, `tsconfig.base.json`).
   - Rename `packages/` to `src/` via `--path-rename packages/:src/` and add the root `package.json` subpath exports + `"prepare": "tsc -p tsconfig.build.json"`.
2. **`WebSoundMeter` (from `main`):**
   - Keep `apps/WebSoundMeter/` (renamed to repo root via `--path-rename apps/WebSoundMeter/:`), plus WSM-specific docs/tutorials, `LICENSE`, and root tooling configs.
3. **`WebSpeakerSim` (from `main`):**
   - Keep `apps/WebSpeakerSim/` (renamed to repo root), plus WSS-specific docs/tutorials, `LICENSE`, and root tooling configs.
4. **`WebMixDesk` (directly from `feat/web-mix-desk`):**
   - Keep `apps/WebMixDesk/`, `packages/mixer-core/`, and `packages/mixer-bridge/` (preserving `WebMixDesk` as a small 3-package workspace repo: `app` + `packages/mixer-core` + `packages/mixer-bridge`).
   - `WebMixDesk` never needs to be merged into `WebSoundTools/main`.
5. **Archive `WebSoundTools` (do not delete):**
   - Once all 4 repos are live and passing CI, tag `archive-pre-split` on `WebSoundTools/main`, update its `README.md` with links to the new repositories, and archive it read-only on GitHub so historical commit links, issues, and SHAs remain intact forever.

_(Alternative: if you prefer zero rewritten commit SHAs, you can initialize each new repo with a single fresh commit referencing `WebSoundTools@<sha>` and rely on the archived `WebSoundTools` repo for pre-split history. `git filter-repo` is recommended by default because it takes only a few minutes per repo and keeps `git blame` useful locally.)_

### Author Normalization & Pre-Publish History Cleanup

Before pushing any newly extracted or first-time-published repository (especially **`StageManifest`** and **`WebMixDesk`**):

1. **Normalize commit identity across all repos:** Ensure every commit author and committer uses `marijn@mkrsound.com` (for example via `git filter-repo --email-callback 'return b"marijn@mkrsound.com"'`), and set repo-local `git config user.email marijn@mkrsound.com` in every repository under `~/Projects/SoundTools/` so future commits stay consistent.
2. **Audit & trim `StageManifest` and `WebMixDesk` history before first public push:**
   - Scan history for any accidental local paths, private environment details, or test fixture backups.
   - Optionally prune superseded/orphaned large binary blobs (e.g., repeatedly regenerated Retina PNGs) or squash noisy fixup/WIP commits into clean milestone commits while the repos are still unpublished.

### Disposition of Current Top-Level Docs, Scripts & Configs

Keep `stagebus` strictly a **developer-only library and tooling repo**—end-user tutorials live with the applications, not in `stagebus`:

| Current `WebSoundTools` Asset                                                                                                                                                                              | Target Repository                                           | Notes                                                                 |
| :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------- | :-------------------------------------------------------------------- |
| `docs/tutorials/01-*`, `03-*`, `05-*`                                                                                                                                                                      | `WebSoundMeter`                                             | Single-app WSM tutorials + images                                     |
| `docs/tutorials/02-*`, `06-*`                                                                                                                                                                              | `WebSpeakerSim`                                             | Single-app WSS tutorials + images                                     |
| `docs/tutorials/04-predict-to-measure-*` (+ `docs/images/01-*`, `02-*`)                                                                                                                                    | `WebSoundMeter` (linked from `WebSpeakerSim`)               | Cross-app user workflows live in the primary/receiving app repo       |
| `docs/tutorials/07-troubleshooting-pwa-and-glossary.md`                                                                                                                                                    | `WebSoundMeter` (plus concise PWA notes in `WebSpeakerSim`) | Audio/coherence troubleshooting belongs with WSM                      |
| `docs/architecture/` (`01`, `02`, `03`)                                                                                                                                                                    | `stagebus/docs/`                                            | Developer architecture docs for `stagebus` & suite contracts          |
| `docs/scripts/` generic engine (`screenshot-spec.ts`, `annotation-overlay.ts`, `pwa-manifest-screenshots.ts`, `session-helpers.ts`) + `docs-integrity.test.ts` helpers + `scripts/e2e-coverage-fixture.ts` | `stagebus/doc-tools`                                        | Shared dev-only screenshot & docs-integrity tooling across all 4 apps |
| `docs/scripts/{wsm,wss,wmd}-guide-scenes.ts` & `tutorial-scenes.ts`                                                                                                                                        | Respective app repos                                        | App-specific Playwright scene drivers stay with their app             |
| Root `AGENTS.md`, `README.md`, `eslint.config.js`, `vitest.config.ts`, `.prettierrc.json`, `tsconfig.base.json`                                                                                            | Each repo (tailored)                                        | Each app merges shared guardrails with its own `apps/<App>/AGENTS.md` |

---

## 4. Split-First Phased Roadmap

### Phase 1 — Bootstrap `stagebus` & Normalize `sb-*` Prefix

1. Extract the 7 genuinely shared packages (`dsp`, `acoustics`, `canvas`, `charts`, `state`, `pwa`, `ui`) and generic `doc-tools` helpers from `WebSoundTools/main` into `stagebus` using `git filter-repo`.
2. **Uniformly normalize `foh-*` → `sb-*` across `stagebus`** before other apps adopt it so consuming apps only migrate once:
   - CSS custom properties & classes: `--foh-*` / `--_foh-*` → `--sb-*` / `--_sb-*`, `.foh-*` → `.sb-*`.
   - Custom element tags & Lit classes: `<foh-modal>`, `<foh-toast>`, `<foh-help-modal>`, `<foh-chart-panel>`, `<foh-dsp-chain-editor>`, `<foh-entity-tree>` → `<sb-modal>`, `<sb-toast>`, `<sb-help-modal>`, `<sb-chart-panel>`, `<sb-dsp-chain-editor>`, `<sb-entity-tree>` (and `Foh*` → `Sb*`).
   - Plugin & stylesheet symbols: `fohTokensCss` → `sbTokensCss`, `fohControlsCss` → `sbControlsCss`, `fohPwaPlugin` → `sbPwaPlugin`, ESLint plugin/rule prefix `foh/*` → `sb/*`.
3. Wire root `package.json` subpath exports, optional `lit` peer dependency, `"prepare": "tsc -p tsconfig.build.json"`, and ESLint internal DAG rules.
4. Add `stagebus/contracts` seeded with the existing WSS v1 types (`WssSpeakerJson`, `WssProjectBundle`, `WSS_BUILTIN_SPEAKERS`, `AcousticProfileSummary` parser) and golden round-trip fixtures, and add `createCujRunner` + `slice-screenshot` to `stagebus/doc-tools`.
5. Add opt-in `crossOriginIsolation: boolean` to `stagebus/pwa/sw` so both WST apps and `StageManifest` can share it.
6. Push `stagebus` (pin consuming apps to the resulting commit SHA; optional `v0.1.0` tag).

### Phase 2 — Pilot Split with `WebSoundMeter`

1. Extract `WebSoundMeter` from `WebSoundTools/main` into its own repo using `git filter-repo`.
2. Switch its `@foh/*` imports and `foh-*` CSS/element references to `stagebus/*` (`#<commit-sha>`) and `sb-*` in a single pass, and add the `LOCAL_STAGEBUS` Vite dev alias.
3. Verify the full standalone loop: `npm ci` from Git commit SHA, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and Playwright E2E + PWA precache + `stagebus/doc-tools` screenshots.
4. Refine any tooling/CI rough edges once on this pilot before splitting the remaining apps.

### Phase 3 — Complete the Split (`WebSpeakerSim`, `WebMixDesk`, `StageManifest`)

1. **Extract `WebSpeakerSim`** from `WebSoundTools/main` using the proven `WebSoundMeter` template; migrate `@foh/*` → `stagebus/*`, `foh-*` → `sb-*`, and import WSS v1 types from `stagebus/contracts`.
2. **Extract `WebMixDesk`** directly from `feat/web-mix-desk` (bringing `packages/mixer-core` and `packages/mixer-bridge` along inside the `WebMixDesk` repo) and migrate its shared imports/prefixes to `stagebus/*` and `sb-*`.
3. **Adopt `stagebus` in `StageManifest`:** consume `stagebus/contracts` (deleting the hand-mirrored `wss-types.ts`), `stagebus/pwa/*`, `stagebus/state`, `stagebus/utils`, and `stagebus/doc-tools`, and promote shared SM UI primitives (`<sb-combobox>`, `<sb-confirm-dialog>`, `<sb-offline-banner>`, `<sb-speaker-acoustics-card>`) into `stagebus/ui` as sibling apps adopt them.
4. **Archive `WebSoundTools`** with tag `archive-pre-split` and a pointer `README.md`.

### Phase 4 — Build Cross-App Integrations on the Final Topology

All app-to-app workflows share a **three-tier transport stack** in `stagebus/contracts`:

- **Tier 1 — Live Browser Handoff (`window.open` + `postMessage`):** Cross-origin and offline-PWA safe, supporting bidirectional round-trip via `window.opener` (`stagebus:handoff-ready` / payload messages).
- **Tier 2 — Direct URL / API Pull & Push:** Self-hosted `StageManifest` endpoints (`GET /api/events/:id/export/wss`, `GET /api/events/:id/export/patch`, optional `PUT` write-back) for `?importUrl=...` deep links.
- **Tier 3 — Portable JSON Files:** `.wss-project.json`, `.wss-speaker.json`, and `.sm-patch.json` kept as air-gapped gig fallbacks.

1. **`StageManifest ↔ WebSpeakerSim` (`wss-project-v1`):**
   - Outbound: **Open in WebSpeakerSim** hands off event speakers + stage dimensions via `postMessage`.
   - Return: **Send back to StageManifest** posts updated `.wss-project.json` back to update Stage Plot coordinates (`extractWssSpeakerPositions`) and flag quantity deltas.
2. **`StageManifest → WebMixDesk` (`patch-manifest-v1`):**
   - Console-agnostic schema in `stagebus/contracts` carrying event metadata, named patch devices (`mixer` / `stagebox` / `subsnake`), resolved acts, effective input channels (`channelNumber`, `sourceName`, `phantom48v`, `stereoGroupKey?`, `signalType`, `gearModelName?`, `stageboxHop?`), and effective output buses.
   - **Console Patch Mapper** modal in `WebMixDesk` compares the manifest against the active driver's `ConsoleCapabilities`, previews label truncation/capacity conflicts, and dispatches deterministic `MixerCommand`s (`set-strip-label`, `set-strip-preamp`, `set-stereo-link`, `set-input-patch`, `set-output-patch`, `set-strip-assign`, optional per-act `store-scene`).

---

## 5. Guardrails

- **Theme Convergence:** Keep `stagebus/ui` `--sb-*` tokens overrideable via CSS custom properties (`color-scheme` owned by the host app) so FOH apps remain dark-console-first while `StageManifest` preserves `light-dark()`.
- **Rule of Two for Shared UI:** Promote additional UI primitives (e.g., `SmComboboxBase`) into `stagebus/ui` (`<sb-combobox>`) only when a second app actually adopts them; keep shared components stateless (properties/slots in, `CustomEvent`s out).
- **Contract Regression Tests:** Every schema in `stagebus/contracts` carries golden JSON fixtures validated in all consuming repos' CI suites.
