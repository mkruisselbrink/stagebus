# 01. StageBus Architecture & Subpath Boundaries

`StageBus` (`stagebus`) is the shared TypeScript + Lit 3 library powering the SoundTools suite—including **`StageManifest`** (device patching, cabling & inventory manifests), **`WebSoundMeter`** (real-time dual-FFT measurement, transfer function & show SPL monitoring), **`WebSpeakerSim`** (3D venue SPL prediction, subwoofer array design & alignment), and **`WebMixDesk`**—built as a single strictly layered ESM package with subpath exports (`stagebus/*`).

---

## 1. Layered Subpath Dependency Graph

Dependencies flow strictly downward with zero circular references, zero runtime `dependencies`, and ESLint-enforced boundaries:

```mermaid
graph TD
  APPS["SoundTools Apps (StageManifest, WebSoundMeter, WebSpeakerSim, WebMixDesk)"]

  AUDIO_UI["stagebus/audio-ui/* — Audio Lit Components"]
  CHARTS["stagebus/charts — WebGL2 + 2D Acoustic Plotter"]
  CANVAS["stagebus/canvas — HiDPI DualCanvasController & WebGL2 Utils"]
  ACOUSTICS["stagebus/acoustics — ISO 9613-1, IEC 61672, ISO 266, .frd I/O"]
  DSP["stagebus/dsp — Biquads, Crossovers, FFT, Windows, Smoothing"]
  CONTRACTS["stagebus/contracts/* — Versioned Interchange Schemas & Handoffs"]

  UI["stagebus/ui/* — --sbus-* Design System, Controllers, Overlays & Trees"]
  DEFINE["stagebus/define/* — Guarded Custom Element Registration"]
  STATE["stagebus/state — ReactiveUndoStore, IDB, Autosave, URL Sync"]
  PWA["stagebus/pwa/* — Offline SW Core, COOP/COEP, WCO & Vite Plugin"]
  UTILS["stagebus/utils/* — IDs, Slugs, Time, Units, Downloads, File Pickers"]

  DOC_TOOLS["stagebus/doc-tools — Screenshot Engine, Overlay, CUJ & E2E"]
  ESLINT["stagebus/eslint — sbus/* Rules & Custom Element Manifest"]
  VITEST["stagebus/vitest — node + happy-dom Project Preset"]

  APPS --> AUDIO_UI
  APPS --> CHARTS
  APPS --> UI
  APPS --> DEFINE
  APPS --> CONTRACTS
  APPS --> ACOUSTICS
  APPS --> DSP
  APPS --> STATE
  APPS --> PWA
  APPS --> UTILS

  DEFINE --> UI
  DEFINE --> AUDIO_UI
  DEFINE --> CHARTS

  AUDIO_UI --> UI
  AUDIO_UI --> CONTRACTS
  AUDIO_UI --> DSP

  CHARTS --> CANVAS
  CHARTS --> UI
  CHARTS --> ACOUSTICS
  CHARTS --> DSP

  ACOUSTICS --> DSP
```

### Worker-Safe & Browser/Universal Boundaries vs. Node Tooling

Two orthogonal boundaries keep bundles lean and worker/Node-compatible:

1. **Generic Web Foundation vs. Audio / Live-Sound:**
   - Generic subpaths (`utils`, `state`, `pwa`, `ui`, `doc-tools`, `eslint`, `vitest`) **never** import from Audio / Live-Sound subpaths (`contracts`, `dsp`, `acoustics`, `canvas`, `charts`, `audio-ui`).
   - Zero-DOM subpaths (`utils`, `state`, `pwa`, `eslint`, `vitest`, `contracts`, `dsp`, `acoustics`) **never** import `lit`, `HTMLElement`, or `window`-only globals—so they run cleanly in AudioWorklets, Web Workers, Service Workers, and Node.js servers.
2. **Browser / Universal vs. Node Tooling (`node:*` ban):**
   - Browser/universal modules (`utils`, `state`, `pwa/client`, `pwa/sw`, `ui`, `define`, `contracts`, `dsp`, `acoustics`, `canvas`, `charts`, `audio-ui`) **never** import `node:*` built-in modules.
   - Node/build tooling (`pwa/vite`, `doc-tools`, `eslint`, `vitest`) stays isolated behind dedicated subpaths.

---

## 2. Subpath Responsibilities & Key Design Choices

| Subpath Group              | Source Directory | Core Exports & Invariants                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| :------------------------- | :--------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **`stagebus/utils`**       | `src/utils/`     | `createId`, `slugify`, `slugifyFilename`, `normalizeInstant`, `downloadTextFile`, imperial/metric conversions, and `file-picker/{types,open,save}` (`stagebus/utils/file-picker` exporting `supportsOpenFilePicker` / `supportsSaveFilePicker`).                                                                                                                                                                                                                                                                                                                          |
| **`stagebus/state`**       | `src/state/`     | `ReactiveUndoStore<TState>` with 60-deep history and `txKey` coalescing (`350 ms` default), `IdbRepository` (`src/state/idb/`: `idb-repository.ts`, `in-memory-repository.ts`, `store-schema.ts`, `tx-promises.ts`) with `'memory'` or `'noop'` fallbacks, `workspace-autosave`, and `url-search-sync`.                                                                                                                                                                                                                                                                   |
| **`stagebus/pwa/*`**       | `src/pwa/`       | `client/` (`registerAppServiceWorker`, `ScreenWakeLockController`, WCO), `sw/` (Network-First asset/navigation caching + optional `COOP`/`COEP`/`CORP` headers), and `vite/` (`vite-pwa-plugin.ts`, `sw-script-builder.ts` exporting `sbusPwaPlugin`, `sbusLocalDevPlugin`, `buildServiceWorkerScript`).                                                                                                                                                                                                                                                                  |
| **`stagebus/ui/*`**        | `src/ui/`        | `--sbus-*` CSS tokens & stylesheets (`stagebus/ui/styles`, incl. `sbusLazyFallbackCss`), controllers (`StoreSubscriptionController`, `ShellWindowController` with non-`preventDefault` `vite:preloadError` offline/update separation, `ToastController`, `announce()`), `stagebus/ui/lazy-load` (`loadOnce`, `LazyElementController`), `SbusComboboxBase` / `SbusMultiComboboxBase`, `SbusEntityTree`, `<sbus-modal>`, `<sbus-toast>`, `<sbus-confirm-dialog>`, `<sbus-help-modal>`, `<sbus-status-banner>`, `[popover]` helpers, and Shadow-DOM-aware `shortcut-router`. |
| **`stagebus/define/*`**    | `src/define/`    | Idempotent `defineSbus*()` wrappers + guarded top-level `customElements.define(...)` for all 10 `<sbus-*>` elements, keeping element classes pure and tree-shakeable.                                                                                                                                                                                                                                                                                                                                                                                                     |
| **`stagebus/contracts/*`** | `src/contracts/` | Zero-dependency schemas & runtime validators for `wss-speaker-v1`, `wss-project-v1`, `WSS_BUILTIN_SPEAKERS`, `patch-manifest-v1`, and cross-app `handoff/` deep links, verified against golden JSON fixtures.                                                                                                                                                                                                                                                                                                                                                             |
| **`stagebus/dsp`**         | `src/dsp/`       | RBJ biquads, Butterworth & Linkwitz-Riley (`12`/`18`/`24`/`48 dB/oct`) crossovers, `SourceDspConfig` chain compiler, Radix-2 & dual-real FFT, windows, $O(N)$ fractional-octave smoothing, and unwrapped group delay.                                                                                                                                                                                                                                                                                                                                                     |
| **`stagebus/acoustics`**   | `src/acoustics/` | ISO 9613-1 atmosphere absorption & speed of sound, IEC 61672-1 A/C/Z weighting curves & bilinear filters, ISO 266 octave grids, musical note/cents lookup, and `.frd` / `.cal` / `.csv` curve I/O.                                                                                                                                                                                                                                                                                                                                                                        |
| **`stagebus/canvas`**      | `src/canvas/`    | `DualCanvasController` (`ResizeObserver`, DPR clamping, synchronized WebGL2 + 2D overlay backing stores, `requestAnimationFrame` coalescing), WebGL2 shader helpers (`gl-shaders.ts`), and RGBA utilities.                                                                                                                                                                                                                                                                                                                                                                |
| **`stagebus/charts`**      | `src/charts/`    | Pure `SbusChartPanel` / `SbusChartPanelBase` accepting zero-GC `Float32Array` `TraceSeries`, RTA/impulse/histogram painters, cursor HUD, and draggable EQ handles.                                                                                                                                                                                                                                                                                                                                                                                                        |
| **`stagebus/audio-ui/*`**  | `src/audio-ui/`  | Pure `SbusKnob`, `SbusSpeakerAcousticsCard`, and `SbusDspChainEditor` Lit components (registered via `stagebus/define/*` or `stagebus/audio-ui/all`).                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **`stagebus/eslint`**      | `src/eslint/`    | `config-builder.ts` (`createSbusEslintConfig`), `sbus-rules.ts` (`spdx-header`, `no-host-context`, `require-doc-comments`, `no-meta-url-imports`), `import-boundaries.ts`, `filename-and-element-rules.ts`, `valid-custom-element-bindings.ts`, `ts-ast-literals.ts`, `lit-element-ast.ts`, and `sbus-elements.json` manifest extractor.                                                                                                                                                                                                                                  |
| **`stagebus/vitest`**      | `src/vitest/`    | `createSbusVitestConfig` + `SBUS_DEFAULT_DOM_TEST_INCLUDES` splitting `node` and `happy-dom` Vitest projects.                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **`stagebus/doc-tools`**   | `src/doc-tools/` | Declarative/imperative Markdown screenshot runner (lazy optional `yaml`), Top-Layer callout overlay, `createCujRunner`, Retina `slice-screenshot`, docs integrity, E2E server, and `e2e-coverage-fixture`.                                                                                                                                                                                                                                                                                                                                                                |

---

## 3. Build Portability, Local Co-Development & Testing

- **Compiled `dist/` + `prepare` Hook:** `stagebus` compiles `src/` → `dist/` (`.js`, `.d.ts`, `.d.ts.map`) via `tsc -p tsconfig.build.json` and generates `dist/eslint/sbus-elements.json` on `npm install`. No Vite-only import suffixes (`?raw`, `?inline`, `?url`, `?worker`) are permitted in `src/`.
- **Instant Local Dev (`LOCAL_STAGEBUS`):** Consuming Vite apps enable `sbusLocalDevPlugin()` from `stagebus/pwa/vite`; setting `LOCAL_STAGEBUS=../stagebus` maps every JS subpath in `package.json` `"exports"` (including `stagebus/define/*`) 1:1 to `../stagebus/src/*.ts` for zero-rebuild HMR.
- **Dual-Environment Unit Testing (`stagebus/vitest`):** Unit tests live alongside source modules (`src/**/*.test.ts`) and run in two Vitest projects: `happy-dom` for `src/{ui,audio-ui,charts}/**/*.test.ts` and `node` for all remaining tests.
