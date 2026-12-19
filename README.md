# StageBus (`stagebus`)

Shared web, PWA, UI, DSP, acoustics, charting, interchange-contract, ESLint, Vitest, and doc-tools library for the SoundTools suite (`StageManifest`, `WebSoundMeter`, `WebSpeakerSim`, `WebMixDesk`, `ScoreBinder`, `MeetingCam`, `ScoreSync`).

## Installation (Git Commit SHA Pinning)

```json
{
  "dependencies": {
    "stagebus": "github:mkruisselbrink/stagebus#<commit-sha>"
  }
}
```

`stagebus` has **zero runtime `dependencies`** and compiles `src/` → `dist/*.js` + `dist/*.d.ts` automatically on `npm install` via `"prepare": "npm run build"`.

All framework and tooling dependencies (`lit`, `vite`, `vitest`, `@playwright/test`, `eslint`, `yaml`, `typescript`) are optional `peerDependencies`:

- Node-only servers and CLIs can import `stagebus/contracts/*`, `stagebus/dsp`, `stagebus/acoustics`, or `stagebus/utils` with zero DOM or UI dependencies.
- `stagebus/doc-tools` lazily loads `yaml` only when parsing YAML/Markdown screenshot specs (`parseMarkdownScreenshotSpecs*`), throwing an actionable error naming `npm install -D yaml` if `yaml` is absent.

## Import Cost & `define/` Entry Points

StageBus separates **pure element classes** from **custom element registration** so bundlers can tree-shake unused components and split dialogs/charts into lazy chunks:

- **Pure Element Modules (`stagebus/ui/modal`, `stagebus/ui/toast`, `stagebus/audio-ui/knob`, `stagebus/charts`, etc.):**
  - Export pure `LitElement` subclasses and TypeScript types with **no `@customElement` decorator** and **no top-level `customElements.define(...)` side effects**.
  - Safe to import for subclassing, `instanceof` checks, or TypeScript types without pulling registration side effects into your initial bundle.
- **Explicit Registration Modules (`stagebus/define/<tag>`):**
  - Each `stagebus/define/*` entry (e.g. `stagebus/define/sbus-modal`, `stagebus/define/sbus-chart-panel`) exports an idempotent `defineSbus*()` helper and calls it at module evaluation behind `if (typeof customElements !== 'undefined' && !customElements.get(...))`.
  - Composite elements (`stagebus/define/sbus-confirm-dialog`, `stagebus/define/sbus-help-modal`) automatically call `defineSbusModal()` so nested `<sbus-modal>` elements are always registered together.
  - Import dynamically (`await import('stagebus/define/sbus-help-modal')`) when lazily opening modals or charts.
- **Granular Styles, Controllers & Contracts:**
  - Import `stagebus/ui/styles` for CSS tokens/stylesheets without any component classes, `stagebus/ui/toast-controller` or `stagebus/ui/announce` without full UI barrels, and `stagebus/contracts/wss` or `stagebus/contracts/wss/validate-speaker` instead of the full `stagebus/contracts` barrel.
- **Bulk / Transitional Barrels (`stagebus/ui/all`, `stagebus/audio-ui/all`, `stagebus/ui`, `stagebus/audio-ui`):**
  - Marked in `"sideEffects"` alongside `./dist/define/*.js`. `stagebus/ui/all` and `stagebus/audio-ui/all` register all UI or audio-UI elements in one import; `stagebus/ui` and `stagebus/audio-ui` retain transitional `define/*` imports for unmigrated callers.

## Subpath Exports & Internal DAG

Generic Web Foundation subpaths **never** import from Audio / Live-Sound subpaths, and browser/universal subpaths **never** import `node:*` built-ins (both enforced by ESLint `no-restricted-imports`):

| Layer                  | Subpath                                    | Optional Peer              | Purpose                                                                                                                            |
| :--------------------- | :----------------------------------------- | :------------------------- | :--------------------------------------------------------------------------------------------------------------------------------- |
| **Config**             | `stagebus/tsconfig.base.json`              | —                          | Shared strict TypeScript base compiler options                                                                                     |
| **Generic Web**        | `stagebus/utils`                           | —                          | IDs (`createId`), slugs (`slugify`, `slugifyFilename`), ISO timestamps, downloads, metric/imperial conversions, file pickers       |
| **Generic Web**        | `stagebus/utils/file-picker`               | —                          | File System Access API open/save helpers (`supportsOpenFilePicker`, `supportsSaveFilePicker`) with download fallbacks              |
| **Generic Web**        | `stagebus/state`                           | —                          | `IdbRepository` (strict durability + memory/noop fallback), `ReactiveUndoStore`, autosave, URL sync                                |
| **Generic Web**        | `stagebus/pwa/client`                      | —                          | Service Worker registration, Window Controls Overlay (`wco`), `ScreenWakeLockController`                                           |
| **Generic Web**        | `stagebus/pwa/sw`                          | —                          | Network-first caching core and `COOP`/`COEP`/`CORP` response wrapping                                                              |
| **Generic Web**        | `stagebus/pwa/vite`                        | `vite`                     | `sbusPwaPlugin` (offline precache SW + COOP/COEP) and `sbusLocalDevPlugin` (`LOCAL_STAGEBUS` aliasing)                             |
| **Generic Web**        | `stagebus/pwa/wco`                         | —                          | Window Controls Overlay geometry & titlebar helpers                                                                                |
| **Element Define**     | `stagebus/define/*`                        | `lit`                      | Idempotent `defineSbus*()` + guarded `customElements.define` for all 10 `<sbus-*>` tags                                            |
| **Generic Web UI**     | `stagebus/ui`                              | `lit`                      | Full UI re-exports + transitional UI element registration                                                                          |
| **Generic Web UI**     | `stagebus/ui/all`                          | `lit`                      | Side-effect registration of all 6 `<sbus-*>` generic UI elements                                                                   |
| **Generic Web UI**     | `stagebus/ui/styles`                       | `lit`                      | `--sbus-*` tokens, controls, panels, popover, WCO, LCD, topbar, combobox, lazy-fallback, and status-banner CSS                     |
| **Generic Web UI**     | `stagebus/ui/controllers`                  | `lit`                      | `StoreSubscriptionController`, `ShellWindowController`, `LazyElementController`, `ToastController`, `announce()`                   |
| **Generic Web UI**     | `stagebus/ui/lazy-load`                    | `lit`                      | `loadOnce`, `prefetchIdle`, `prefetchOnHover`, `LazyElementController`, `sbusLazyFallbackCss`, `resolveLazyFallbackMessage`        |
| **Generic Web UI**     | `stagebus/ui/toast-controller`             | `lit`                      | `ToastController` reactive controller                                                                                              |
| **Generic Web UI**     | `stagebus/ui/announce`                     | —                          | `announce()` and `supportsAriaNotify()` (`ariaNotify` wrapper + `SbusToastVariant`)                                                |
| **Generic Web UI**     | `stagebus/ui/combobox`                     | `lit`                      | `SbusComboboxBase`, `SbusMultiComboboxBase`, `ComboboxListboxController`, `filterComboboxOptions`                                  |
| **Generic Web UI**     | `stagebus/ui/icons`                        | `lit`                      | Shared generic SVG icon templates                                                                                                  |
| **Generic Web UI**     | `stagebus/ui/inspector`                    | `lit`                      | Numeric clamping & `renderCoordinateGrid` inspector primitives                                                                     |
| **Generic Web UI**     | `stagebus/ui/keyboard`                     | —                          | Shadow-DOM-aware keyboard shortcut router & tablist key handler                                                                    |
| **Generic Web UI**     | `stagebus/ui/modal`                        | `lit`                      | Pure `SbusModal` class, `getTopOpenModal`, `SbusModalClosedBy`                                                                     |
| **Generic Web UI**     | `stagebus/ui/toast`                        | `lit`                      | Pure `SbusToast` class                                                                                                             |
| **Generic Web UI**     | `stagebus/ui/confirm-dialog`               | `lit`                      | Pure `SbusConfirmDialog` class + lazy `requestConfirmDialog` / `requestPromptDialog`                                               |
| **Generic Web UI**     | `stagebus/ui/help-modal`                   | `lit`                      | Pure `SbusHelpModal` class + help resource/commit link helpers                                                                     |
| **Generic Web UI**     | `stagebus/ui/status-banner`                | `lit`                      | Pure `SbusStatusBanner` class + `sbusStatusBannerCss`                                                                              |
| **Generic Web UI**     | `stagebus/ui/popover`                      | —                          | Anchored `[popover]` positioning & toggle helpers                                                                                  |
| **Generic Web UI**     | `stagebus/ui/entity-tree`                  | `lit`                      | Pure `SbusEntityTree` element class (`entity-select` / `entity-toggle` events)                                                     |
| **Dev / Tooling**      | `stagebus/doc-tools`                       | `@playwright/test`, `yaml` | Markdown screenshot engine, Top-Layer annotation overlay, `createCujRunner`, Retina `slice-screenshot`, docs integrity, E2E server |
| **Dev / Tooling**      | `stagebus/doc-tools/e2e-coverage-fixture`  | `@playwright/test`         | Auto-extended Playwright coverage fixture                                                                                          |
| **Dev / Tooling**      | `stagebus/eslint`                          | `eslint`                   | `createSbusEslintConfig`, `sbus/*` boundary/DOM/element/filename rules, custom element extractor (`sbus-elements.json`)            |
| **Dev / Tooling**      | `stagebus/vitest`                          | `vitest`                   | `createSbusVitestConfig` + `SBUS_DEFAULT_DOM_TEST_INCLUDES` (`node` + `happy-dom` projects)                                        |
| **Audio / Live Sound** | `stagebus/contracts`                       | —                          | All versioned interchange schemas, validators, and deep-link handoff helpers                                                       |
| **Audio / Live Sound** | `stagebus/contracts/wss`                   | —                          | `wss-speaker-v1`, `wss-project-v1`, `WSS_BUILTIN_SPEAKERS`, speaker parser, positions                                              |
| **Audio / Live Sound** | `stagebus/contracts/wss/validate-project`  | —                          | Zero-dependency `wss-project-v1` runtime validator                                                                                 |
| **Audio / Live Sound** | `stagebus/contracts/wss/validate-speaker`  | —                          | Zero-dependency `wss-speaker-v1` runtime validator                                                                                 |
| **Audio / Live Sound** | `stagebus/contracts/patch-manifest`        | —                          | `patch-manifest-v1` schema & runtime validator                                                                                     |
| **Audio / Live Sound** | `stagebus/contracts/handoff`               | —                          | Cross-app URL/API deep-link handoff helpers                                                                                        |
| **Audio / Live Sound** | `stagebus/dsp`                             | —                          | FFT, biquads, crossovers, DSP chain, octave smoothing, group delay, window functions                                               |
| **Audio / Live Sound** | `stagebus/acoustics`                       | —                          | ISO bands, weighting filters, FRD curves, atmosphere absorption, pitch/notes                                                       |
| **Audio / Live Sound** | `stagebus/canvas`                          | `lit`                      | Dual-canvas controller, WebGL2 shader helpers, RGBA color parsing                                                                  |
| **Audio / Live Sound** | `stagebus/charts`                          | `lit`                      | Pure `SbusChartPanel` class, `SbusChartPanelBase`, chart scene types & coord math                                                  |
| **Audio / Live Sound** | `stagebus/audio-ui`                        | `lit`                      | Audio-UI re-exports + transitional audio-UI element registration                                                                   |
| **Audio / Live Sound** | `stagebus/audio-ui/all`                    | `lit`                      | Side-effect registration of `<sbus-knob>`, `<sbus-speaker-acoustics-card>`, `<sbus-dsp-chain-editor>`                              |
| **Audio / Live Sound** | `stagebus/audio-ui/knob`                   | `lit`                      | Pure `SbusKnob` rotary knob class                                                                                                  |
| **Audio / Live Sound** | `stagebus/audio-ui/speaker-acoustics-card` | `lit`                      | Pure `SbusSpeakerAcousticsCard` class                                                                                              |
| **Audio / Live Sound** | `stagebus/audio-ui/dsp-chain-editor`       | `lit`                      | Pure `SbusDspChainEditor` element class (`dsp-patch`, `eq-band-*` events)                                                          |

## Local Co-Development

- **Instant HMR in Vite apps:** Use `sbusLocalDevPlugin()` from `stagebus/pwa/vite` and run `LOCAL_STAGEBUS=../stagebus npm run dev`. Every JS subpath in `package.json` `"exports"` (including `stagebus/define/*`) maps 1:1 to `../stagebus/src/*.ts` with `resolve.dedupe: ['lit']` and `server.fs.allow`.
- **Node / Vitest iteration:** `npx tsc -p tsconfig.build.json --watch` in `../stagebus`.

## Scripts

```bash
npm run build        # Compile src/ -> dist/ (.js + .d.ts) + generate dist/eslint/sbus-elements.json
npm run typecheck    # Type-check all source and test files
npm run lint         # ESLint + sbus/* rules + internal DAG & node:* checks
npm test             # Vitest unit & contract test suite (node + happy-dom projects)
npm run format:check # Prettier check
```

## License

MIT
