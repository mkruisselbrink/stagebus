# 02. Unified 3-Tier Persistence & Offline PWA Architecture

Consuming SoundTools applications (`WebSoundMeter`, `WebSpeakerSim`, `StageManifest`, `WebMixDesk`) share a unified **3-Tier Browser Persistence Model** powered by `stagebus/state` alongside an **Offline Cross-Origin-Isolated PWA** layer powered by `stagebus/pwa/*`. Everything runs locally in the user's browser with zero required backend servers.

---

## 1. The 3-Tier State Persistence Model (`stagebus/state`)

| Tier                                          | Backing Mechanism                                                     | Shared `stagebus/state` Primitive | Purpose                                                                                                                                                                                                                                                              |
| :-------------------------------------------- | :-------------------------------------------------------------------- | :-------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tier 1: Ephemeral Shareable View State**    | URL Query String (`?param=...`) + `history.replaceState` / `popstate` | `url-search-sync.ts`              | Encodes lightweight view selections (layout mode, active plot types, preset ID, frequency band/weighting) directly in the URL bar for bookmarking, sharing, and Back/Forward navigation.                                                                             |
| **Tier 2: Automatic Crash & Reload Recovery** | `window.localStorage` (debounced JSON snapshot)                       | `workspace-autosave.ts`           | Automatically snapshots the active working session on change so reloading the browser tab—even offline at a venue—restores the exact workspace layout, routing, and scene configuration.                                                                             |
| **Tier 3: Long-Term User Libraries & Logs**   | `window.indexedDB` (multi-store object repository)                    | `idb/idb-repository.ts`           | Persists large binary/typed-array artifacts and multi-item user libraries across sessions: captured reference traces, virtual EQ/union sources, mic calibration curves, compliance logs, saved venue projects, and imported `.gll`/`.clf`/`.frd` loudspeaker models. |

### Undo/Redo & High-Rate Telemetry Separation (`ReactiveUndoStore`)

`stagebus/state` provides `ReactiveUndoStore<TState>`, a 60-step immutable snapshot history store supporting `txKey` transaction coalescing (`350 ms` default window) so dragging a continuous Gain/Delay/EQ handle or 3D speaker coordinate records a single clean `Cmd/Ctrl + Z` step.

- In **`WebSpeakerSim`**, `ProjectStore` extends `ReactiveUndoStore`, wrapping the authored `ProjectScene` and `ColormapConfig` while computed `PlanGridResult` / `VirtualMicResponse` buffers stay in `SimulationController`.
- In **`WebSoundMeter`**, `SourceStore` composes `ReactiveUndoStore` **strictly around user-authored state** (`storedSources`, `eqSources`, `unionSources`, and user-editable live slot settings), keeping 25 FPS DSP Worker telemetry (`liveSourcesById`, `feedbackRingLog`, and `Float32Array` FFT bins) completely outside undo snapshots so live metering never allocates history entries.

### Headless & In-Memory Fallback (`IdbRepository`)

`src/state/idb/` splits IndexedDB persistence into `idb-repository.ts`, `in-memory-repository.ts`, `store-schema.ts`, `tx-promises.ts`, `types.ts`, and `errors.ts`. When `indexedDB` is unavailable (Node tests, restricted frames), `IdbRepository` supports configurable `'memory'`, `'noop'`, or strict error fallback modes.

---

## 2. Offline PWA & Cross-Origin Isolation (`stagebus/pwa/*`)

High-channel-count lock-free audio capture (`MultiChannelRingBuffer` over `SharedArrayBuffer`) and high-resolution timers require **Cross-Origin Isolation**:

```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
Cross-Origin-Resource-Policy: same-origin
```

`stagebus/pwa/*` provides these guarantees across dev, preview, build, and 100% offline launches:

1. **Client Registration & Device Wake (`stagebus/pwa/client`, `stagebus/pwa/wco`):**
   - `registerAppServiceWorker` handles SW registration and update detection (`SKIP_WAITING` confirmation in `<sbus-help-modal>` so live shows and measurements are never interrupted mid-session).
   - `ScreenWakeLockController` keeps handheld phones and tablets awake using zero-DOM structural interfaces.
   - `wco.ts` provides Window Controls Overlay titlebar geometry and safe-inset helpers.
2. **Dev/Preview Middleware & Precache Synthesis (`stagebus/pwa/vite`):**
   - `sbusPwaPlugin` injects `CROSS_ORIGIN_ISOLATION_HEADERS` (when `crossOriginIsolation !== false`) in Vite dev/preview middleware and emits a content-hashed `dist/sw.js` precache manifest during `vite build`.
   - `sbusLocalDevPlugin` resolves `LOCAL_STAGEBUS` checkouts 1:1 to `src/*.ts` for instant HMR.
3. **Runtime Caching Core (`stagebus/pwa/sw`):**
   - `selectObsoleteCaches()` purges stale caches matching `cachePrefix` while respecting `preserveCacheNames`.
   - `withCrossOriginIsolationHeaders()` ensures `window.crossOriginIsolated === true` even when opening an installed PWA offline without network access.
