# StageBus (`stagebus`) Agent Guidelines

`stagebus` is the shared web, PWA, UI, DSP, acoustics, charting, interchange-contract, ESLint, Vitest, and doc-tools library for the SoundTools suite (`StageManifest`, `WebSoundMeter`, `WebSpeakerSim`, `WebMixDesk`, `ScoreBinder`, `MeetingCam`, `ScoreSync`).

Follow these invariants on every change in this repository.

## 1. Repository Layout, Internal DAG & Zero-DOM Boundaries

```text
src/
  acoustics/        # ISO bands, weighting filters, FRD I/O, atmosphere, pitch/notes
  audio-ui/         # Pure audio Lit elements (knob, speaker-acoustics-card, dsp-chain-editor) + all.ts
  canvas/           # DualCanvasController, WebGL2 shader helpers (gl-shaders.ts), RGBA utilities
  charts/           # Pure SbusChartPanel / SbusChartPanelBase + chart painters & coord math
  contracts/        # validation-types, wss/, patch-manifest/, handoff/, fixtures/*.golden.json
  define/           # Guarded customElements.define + defineSbus*() for all 10 <sbus-*> elements
  doc-tools/        # spec/, overlay/, capture/, cuj/, docs-integrity/, e2e-server/, e2e-coverage-fixture.ts
  dsp/              # Biquads, crossovers, DSP chain, FFT, smoothing, group delay, windows
  eslint/           # config-builder, sbus-rules, import-boundaries, filename-and-element-rules, custom-element-extractor, ts-ast-literals, lit-element-ast, template-tag-parser
  pwa/              # client/ (register-sw, wco, wake-lock), sw/ (sw-core), vite/ (vite-pwa-plugin, sw-script-builder)
  state/            # ReactiveUndoStore, autosave, url-search-sync, idb/ (IdbRepository, InMemorySnapshotRepository, store-schema, tx-promises)
  ui/               # Pure UI elements/styles (incl. lazy-fallback.css.ts)/controllers (ShellWindowController, LazyElementController)/controls/icons/inspector/keyboard/overlays/tree + all.ts
  utils/            # id, slug, time, units, download, file-picker/ (open, save, types; supportsOpenFilePicker / supportsSaveFilePicker)
  vitest/           # createSbusVitestConfig + SBUS_DEFAULT_DOM_TEST_INCLUDES (node + happy-dom)
```

Enforced automatically by ESLint `sbus/import-boundaries` (and `no-restricted-imports` for internal barrels) in [eslint.config.js](./eslint.config.js):

- **No self-imports**: `src/**/*.ts` must never import `stagebus` or `stagebus/*` package specifiers.
- **No `src/define/` imports in pure UI modules**: `src/ui/`, `src/audio-ui/`, and `src/charts/` must not import `src/define/` (except `src/ui/all.ts`, `src/audio-ui/all.ts`, and `src/ui/overlays/sbus-confirm-dialog.ts`).

- **Generic Web Foundation** (`src/utils`, `src/state`, `src/pwa`, `src/ui`, `src/doc-tools`, `src/eslint`, `src/vitest`):
  - Must **never** import from Audio / Live-Sound subpaths (`contracts`, `dsp`, `acoustics`, `canvas`, `charts`, `audio-ui`).
  - Zero-DOM generic subpaths (`src/utils`, `src/state`, `src/pwa`, `src/eslint`, `src/vitest`) must **never** import `lit`.
- **Audio / Live-Sound** (`src/contracts`, `src/dsp`, `src/acoustics`, `src/canvas`, `src/charts`, `src/audio-ui`):
  - Zero-DOM audio/contract subpaths (`src/contracts`, `src/dsp`, `src/acoustics`) must **never** import `lit`, `src/ui`, `src/canvas`, `src/charts`, or `src/audio-ui`.
- **Browser / Universal `node:*` ban**:
  - Non-test source files in browser/universal folders (`utils`, `state`, `pwa/client`, `pwa/sw`, `ui`, `define`, `contracts`, `dsp`, `acoustics`, `canvas`, `charts`, `audio-ui`) must **never** import `node:*` modules. Only Node/tooling folders (`pwa/vite`, `doc-tools`, `eslint`, `vitest`) may import `node:*`.
- **No internal `*/index.js` barrel imports**:
  - Non-test `src/**/*.ts` modules must always import concrete leaf modules (`../controllers/toast-controller.js`, `./combobox-filter.js`, etc.), never `./index.js` or `**/index.js` barrels.
- **Zero runtime `dependencies` & optional peers**:
  - `lit`, `vite`, `vitest`, `@playwright/test`, `eslint`, `yaml`, and `typescript` are optional `peerDependencies`. Never add runtime `dependencies` to `package.json`.
  - `src/doc-tools/spec/screenshot-spec.ts` lazily loads `yaml` via `createRequire(import.meta.url)` so non-YAML `stagebus/doc-tools` imports work without `yaml` installed.
  - Keep Playwright's auto-extended coverage fixture isolated under `stagebus/doc-tools/e2e-coverage-fixture` so non-Playwright callers importing `stagebus/doc-tools` do not evaluate `@playwright/test` at module load time.

## 2. Naming, Pure Element Classes & `src/define/*` Pattern

- **Custom element tags**: always use the `sbus-` prefix (e.g., `<sbus-modal>`, `<sbus-toast>`, `<sbus-confirm-dialog>`, `<sbus-help-modal>`, `<sbus-status-banner>`, `<sbus-entity-tree>`, `<sbus-knob>`, `<sbus-speaker-acoustics-card>`, `<sbus-dsp-chain-editor>`, `<sbus-chart-panel>`).
- **Pure classes vs. registration**:
  - Element modules under `src/ui/`, `src/audio-ui/`, and `src/charts/` must export **pure classes** without `@customElement(...)` decorators or top-level `customElements.define(...)` calls.
  - Put element registration in `src/define/<tag>.ts`, exporting an idempotent `defineSbus*()` function and invoking it at top level behind `if (typeof customElements !== 'undefined' && !customElements.get('<tag>'))`.
  - Composite definitions (`src/define/sbus-confirm-dialog.ts`, `src/define/sbus-help-modal.ts`) must also call `defineSbusModal()`.
  - Keep `package.json` `"sideEffects"` limited to `["./dist/define/*.js", "./dist/ui/all.js", "./dist/audio-ui/all.js"]`.
- **CSS custom properties / design tokens**: always use the `--sbus-` prefix.
- **TypeScript symbols & plugin helpers**: prefix public custom element classes with `Sbus*` (e.g., `SbusModal`, `SbusChartPanel`), shared plugin factories with `sbus*` (e.g., `sbusPwaPlugin`, `sbusEslintPlugin`), and ESLint rules with `sbus/*`.
- Never reintroduce legacy app-specific prefixes (such as `foh-*`).

## 3. TypeScript Build (`tsconfig.build.json`) & `tsc` Portability

- `package.json` builds `src/` → `dist/` (`.js`, `.d.ts`, `.d.ts.map`) via `"prepare": "npm run build"` (`tsc -p tsconfig.build.json && node scripts/build-element-manifest.mjs`).
- **Lit decorator carve-outs**: [tsconfig.build.json](./tsconfig.build.json) intentionally sets:
  - `"experimentalDecorators": true`
  - `"useDefineForClassFields": false`
    Preserve these settings so Lit `@property` / `@state` decorators emit compatible output across all consumers.
- **No Vite-only imports**: never use Vite-specific import suffixes (`?raw`, `?inline`, `?url`, `?worker`), `import.meta.glob*`, or unapproved `new URL(..., import.meta.url)` in `src/`. All modules must compile cleanly under standalone `tsc` and execute as standard Node/browser ESM (`"type": "module"`, explicit `.js` extensions on relative imports).
- **Resilient Lazy Loading & Preload Errors (`stagebus/ui/lazy-load`, `ShellWindowController`)**:
  - `ShellWindowController` listens to `window` `'vite:preloadError'` **without** calling `preventDefault()`, allowing failed dynamic `import()` promises to reject into `loadOnce` / `LazyElementController`. When `navigator.onLine === false`, preload errors set `preloadErrorOffline = true` instead of `swUpdateReady = true`.
  - `loadOnce` rejects `undefined` results (unless `allowUndefined: true`) and missing `expectedTag` registrations; `'prefetch'` failures (`prefetchIdle`, `prefetchOnHover`) record `prefetchFailed` without poisoning `'ensure'` loads, support promoting in-flight `'prefetch'` entries to `'ensure'`, and auto-retry errored `'ensure'` keys on `window` `'online'`. `LazyElementController.renderFallback` uses `resolveLazyFallbackMessage` (`LAZY_LOAD_OFFLINE_MESSAGE` offline) and self-contained CSS token fallback styling (`sbusLazyFallbackCss`).

## 4. License Header, JSDoc, Strict ESLint & Shadow DOM Rules

Enforced automatically by [src/eslint/index.ts](./src/eslint/index.ts) ([config-builder.ts](./src/eslint/config-builder.ts), [sbus-rules.ts](./src/eslint/sbus-rules.ts)) and [eslint.config.js](./eslint.config.js) via `npm run lint` (always run `npm run build` first if `src/eslint/**` or element schemas changed):

- **`sbus/spdx-header`**: every file in `src/**/*.{ts,js,mjs}` and `*.config.{ts,js}` must start with:
  ```ts
  // Copyright (C) 2026 StageBus Contributors
  // SPDX-License-Identifier: MIT
  ```
- **`sbus/no-host-context`**: never use `:host-context(...)` in Shadow DOM CSS templates; pass theme/state via `--sbus-*` CSS custom properties or host attributes instead.
- **`sbus/require-doc-comments`**: every non-test `src/**/*.ts` file must have a brief file-level JSDoc comment, and every class and exported (named or default) declaration must have a brief JSDoc comment.
- **`sbus/valid-custom-element-bindings`**: validates Lit `html` templates against `dist/eslint/sbus-elements.json` (which includes elements extracted across `src/define/*.ts`).
- **`sbus/import-boundaries`**: enforces resolved-path layer boundaries (including root-absolute `/...`, filesystem-absolute, and `new URL(..., import.meta.url)` targets relative to `rootDir`), package bans (`stagebus`, `stagebus/*`, `lit`, `node:*`), and sibling isolation.
- **`no-restricted-syntax` & `sbus/no-meta-url-imports`**: bans dynamic `import()`, `import.meta.glob*`, and `new URL(..., import.meta.url)` outside approved entry points.
- **`no-restricted-globals` & `no-restricted-properties`**: bans DOM/browser globals (bare identifiers and `globalThis.*` / `self.*` / `window.*` property access) in zero-DOM modules (`DOM_RESTRICTED_GLOBALS`) and worker modules (`WORKER_DOM_RESTRICTED_GLOBALS` for `src/pwa/sw/**`).
- **`sbus/no-grab-bag-filenames`**: bans grab-bag filenames (`*-helpers.*`, `*-helper.*`, `*-utils.*`, `*-util.*`, `*-sections.*`, `*.helpers.*`, `*.utils.*`).
- **`sbus/no-custom-element-define`**: bans `@customElement(...)`, `customElements.define(...)`, and `customElements` aliasing (outside `typeof` checks, direct `.get(...)` calls, and TS type positions) in pure element modules.
- **`@typescript-eslint/consistent-type-imports`**: enforced as `'error'`.
- **Module & function size (`max-lines: 500`, `max-lines-per-function: 150`, `skipBlankLines: true`, `skipComments: true`)**: enforced as `'error'`. Keep modules and functions focused and extract Shadow DOM CSS into `*.css.ts`. When a UI component approaches 500 LOC, split by extracting a child custom element (owning its own state) or a Lit `ReactiveController`—never a render function with a `>10`-field props bag or a grab-bag `*-helpers.ts` / `*-utils.ts` / `*-sections.ts` file.
- **File Picker API**: use `supportsOpenFilePicker` / `supportsSaveFilePicker` from `stagebus/utils/file-picker` (legacy `supportsOpenTextFilePicker` / `supportsSaveTextFilePicker` aliases have been removed).

## 5. Runtime Contract Validators & Golden Fixtures

- `src/contracts/wss/validate-speaker.ts`, `src/contracts/wss/validate-project.ts`, and `src/contracts/patch-manifest/validate.ts` implement **zero-dependency** runtime validators for versioned interchange schemas (`wss-speaker-v1`, `wss-project-v1`, `patch-manifest-v1`). Do not add runtime schema libraries (Zod, Ajv, etc.).
- Golden contract fixtures live in `src/contracts/fixtures/`:
  - `patch-manifest-v1.golden.json`
  - `wss-project-v1.golden.json`
  - `wss-speaker-v1.golden.json`
- Every fixture is validated by `src/contracts/contracts.test.ts`. Additive, backward-compatible schema changes must keep existing golden fixtures valid (and add test coverage for new fields); breaking changes require a new versioned schema (`-v2`).

## 6. Verification Commands

Run all checks before committing:

```bash
npm run build        # Compile src/ -> dist/ (.js + .d.ts) + generate dist/eslint/sbus-elements.json
npm run typecheck    # Type-check all source and test files via tsconfig.json
npm run lint         # ESLint + sbus/* rules + internal DAG & node:* enforcement
npm test             # Vitest unit & contract test suite (node + happy-dom projects)
npm run format:check # Prettier formatting check (run `npm run format` to fix)
```
