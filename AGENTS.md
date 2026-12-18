# StageBus (`stagebus`) Agent Guidelines

`stagebus` is the shared web, PWA, UI, DSP, acoustics, charting, interchange-contract, and doc-tools library for the SoundTools suite (`StageManifest`, `WebSoundMeter`, `WebSpeakerSim`, `WebMixDesk`, `ScoreBinder`, `MeetingCam`, `ScoreSync`).

Follow these invariants on every change in this repository.

## 1. Internal DAG & Zero-DOM Boundaries

`stagebus` is split into two layers, enforced by ESLint `no-restricted-imports` in [eslint.config.js](./eslint.config.js):

- **Generic Web Foundation** (`src/utils`, `src/state`, `src/pwa`, `src/ui`, `src/doc-tools`, `src/eslint`):
  - Must **never** import from Audio / Live-Sound subpaths (`contracts`, `dsp`, `acoustics`, `canvas`, `charts`, `audio-ui`).
  - Zero-DOM generic subpaths (`src/utils`, `src/state`, `src/pwa`, `src/eslint`) must **never** import `lit`.
- **Audio / Live-Sound** (`src/contracts`, `src/dsp`, `src/acoustics`, `src/canvas`, `src/charts`, `src/audio-ui`):
  - Zero-DOM audio/contract subpaths (`src/contracts`, `src/dsp`, `src/acoustics`) must **never** import `lit`, `src/ui`, `src/canvas`, `src/charts`, or `src/audio-ui`.
- **Optional peers & lazy boundaries**:
  - `lit`, `vite`, `@playwright/test`, and `eslint` are optional `peerDependencies` so Node-only servers and CLIs can import `stagebus/contracts`, `stagebus/dsp`, `stagebus/acoustics`, or `stagebus/utils` with zero UI/tooling dependencies.
  - Keep Playwright's auto-extended coverage fixture isolated under `stagebus/doc-tools/e2e-coverage-fixture` so non-Playwright callers importing `stagebus/doc-tools` do not evaluate `@playwright/test` at module load time.

## 2. Naming & Prefix Conventions

- **Custom element tags**: always use the `sbus-` prefix (e.g., `<sbus-modal>`, `<sbus-toast>`, `<sbus-help-modal>`, `<sbus-entity-tree>`, `<sbus-chart-panel>`, `<sbus-dsp-chain-editor>`).
- **CSS custom properties / design tokens**: always use the `--sbus-` prefix.
- **TypeScript symbols & plugin helpers**: prefix public custom element classes with `Sbus*` (e.g., `SbusModal`, `SbusChartPanel`), shared plugin factories with `sbus*` (e.g., `sbusPwaPlugin`, `sbusEslintPlugin`), and ESLint rules with `sbus/*`.
- Never reintroduce legacy app-specific prefixes (such as `foh-*`).

## 3. TypeScript Build (`tsconfig.build.json`) & `tsc` Portability

- `package.json` builds `src/` → `dist/` (`.js`, `.d.ts`, `.d.ts.map`) via `"prepare": "tsc -p tsconfig.build.json"` on `npm install`.
- **Lit decorator carve-outs**: [tsconfig.build.json](./tsconfig.build.json) intentionally sets:
  - `"experimentalDecorators": true`
  - `"useDefineForClassFields": false`
    Preserve these settings so Lit `@customElement` / `@property` / `@state` decorators emit compatible output across all consumers.
- **No Vite-only imports**: never use Vite-specific import suffixes (`?raw`, `?inline`, `?url`, `?worker`) or `import.meta.glob` in `src/`. All modules must compile cleanly under standalone `tsc` and execute as standard Node/browser ESM (`"type": "module"`, explicit `.js` extensions on relative imports).

## 4. License Header, JSDoc, and Shadow DOM Rules

Enforced automatically by [src/eslint/index.ts](./src/eslint/index.ts) via `npm run lint`:

- **`sbus/spdx-header`**: every file in `src/**/*.{ts,js,mjs}` and `*.config.{ts,js}` must start with:
  ```ts
  // Copyright (C) 2026 StageBus Contributors
  // SPDX-License-Identifier: MIT
  ```
- **`sbus/no-host-context`**: never use `:host-context(...)` in Shadow DOM CSS templates; pass theme/state via `--sbus-*` CSS custom properties or host attributes instead.
- **`sbus/require-doc-comments`**: every non-test `src/**/*.ts` file must have a brief file-level JSDoc comment, and every class and exported (named or default) declaration must have a brief JSDoc comment.
- **Module size & component splitting (`<= 500` LOC):** Keep modules focused and extract Shadow DOM CSS into `*.css.ts`. When a UI component approaches the 500-LOC cap, split by extracting a child custom element (owning its own state) or a Lit `ReactiveController`—never a render function with a `>10`-field props bag or a grab-bag `*-helpers.ts` / `*-sections.ts` file.

## 5. Runtime Contract Validators & Golden Fixtures

- `src/contracts/validators.ts` implements **zero-dependency** runtime validators for versioned interchange schemas (`wss-speaker-v1`, `wss-project-v1`, `patch-manifest-v1`). Do not add runtime schema libraries (Zod, Ajv, etc.) to `dependencies`.
- Golden contract fixtures live in `src/contracts/fixtures/`:
  - `patch-manifest-v1.golden.json`
  - `wss-project-v1.golden.json`
  - `wss-speaker-v1.golden.json`
- Every fixture is validated by `src/contracts/contracts.test.ts`. Additive, backward-compatible schema changes must keep existing golden fixtures valid (and add test coverage for new fields); breaking changes require a new versioned schema (`-v2`).

## 6. Verification Commands

Run all checks before committing:

```bash
npm run build        # Compile src/ -> dist/ (.js + .d.ts) via tsconfig.build.json
npm run typecheck    # Type-check all source and test files via tsconfig.json
npm run lint         # ESLint + sbus/* rules + internal DAG enforcement
npm test             # Vitest unit & contract test suite
npm run format:check # Prettier formatting check (run `npm run format` to fix)
```
