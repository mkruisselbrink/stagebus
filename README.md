# StageBus (`stagebus`)

Shared developer library for the SoundTools suite (`StageManifest`, `WebSoundMeter`, `WebSpeakerSim`, `WebMixDesk`, and optionally `ScoreBinder`).

## Installation (Git Commit SHA Pinning)

```json
{
  "dependencies": {
    "stagebus": "github:mkruisselbrink/stagebus#<commit-sha>"
  }
}
```

`stagebus` compiles `src/` → `dist/*.js` + `dist/*.d.ts` automatically on `npm install` via `"prepare": "tsc -p tsconfig.build.json"`. UI and tooling peer dependencies (`lit`, `vite`, `@playwright/test`, `eslint`) are optional so Node-only servers can import `stagebus/contracts` or `stagebus/dsp` with zero UI deps.

## Subpath Exports & Internal DAG

Generic Web Foundation subpaths **never** import from Audio / Live-Sound subpaths (enforced by ESLint `no-restricted-imports`):

| Layer                  | Subpath                             | Optional Peer             | Purpose                                                                                                                                                                |
| :--------------------- | :---------------------------------- | :------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Generic Web**        | `stagebus/utils`                    | —                         | IDs, slugs, ISO timestamps, downloads, imperial/metric unit conversions                                                                                                |
| **Generic Web**        | `stagebus/state`                    | —                         | `IdbRepository` (strict durability + memory fallback), `ReactiveUndoStore`, autosave, URL sync                                                                         |
| **Generic Web**        | `stagebus/pwa/{client,sw,vite,wco}` | `vite` (for `./pwa/vite`) | Service Worker registration, caching core, `sbusPwaPlugin` (with opt-in `crossOriginIsolation`), WCO                                                                   |
| **Generic Web**        | `stagebus/ui`                       | `lit`                     | Domain-agnostic Lit primitives (`--sbus-*`, `<sbus-modal>`, `<sbus-toast>`, `<sbus-help-modal>`, `<sbus-entity-tree>`, controllers, popovers, shortcuts)               |
| **Generic Web (Dev)**  | `stagebus/doc-tools`                | `@playwright/test`        | Hybrid declarative/imperative Markdown screenshot engine, theme-aware Top-Layer callout overlay, `createCujRunner`, 1:1 Retina `slice-screenshot`, PWA manifest helper |
| **Generic Web (Dev)**  | `stagebus/eslint`                   | `eslint`                  | `sbus/spdx-header` (license-configurable), `sbus/no-host-context`, `sbus/require-doc-comments`                                                                         |
| **Audio / Live Sound** | `stagebus/contracts`                | —                         | Versioned interchange schemas (`wss-speaker-v1`, `wss-project-v1`, `WSS_BUILTIN_SPEAKERS`, `patch-manifest-v1`), runtime validators, URL/API handoff helpers           |
| **Audio / Live Sound** | `stagebus/dsp`                      | —                         | FFT, biquads, crossovers, DSP chain, octave smoothing, group delay, window functions                                                                                   |
| **Audio / Live Sound** | `stagebus/acoustics`                | —                         | ISO bands, weighting filters, FRD curves, atmosphere absorption, pitch/notes                                                                                           |
| **Audio / Live Sound** | `stagebus/canvas`                   | `lit`                     | Dual-canvas controller, WebGL2 shader helpers, RGBA color parsing                                                                                                      |
| **Audio / Live Sound** | `stagebus/charts`                   | `lit`                     | `<sbus-chart-panel>`, WebGL2 trace renderer, grid/axis painters, EQ overlays                                                                                           |
| **Audio / Live Sound** | `stagebus/audio-ui`                 | `lit`                     | Audio-specific Lit components (`<sbus-dsp-chain-editor>`)                                                                                                              |

## Local Co-Development

- **Instant HMR in Vite apps:** `LOCAL_STAGEBUS=../stagebus npm run dev` (with `resolve.dedupe: ['lit']` and `server.fs.allow` including `../stagebus`).
- **Node / Vitest iteration:** `npx tsc -p tsconfig.build.json --watch` in `../stagebus`.

## Scripts

```bash
npm run build        # Compile src/ -> dist/ (.js + .d.ts)
npm run typecheck    # Type-check all source and test files
npm run lint         # ESLint + sbus/* rules + internal DAG checks
npm test             # Vitest unit test suite
npm run format:check # Prettier check
```

## License

MIT
