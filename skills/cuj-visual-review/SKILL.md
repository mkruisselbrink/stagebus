---
name: cuj-visual-review
description: >-
  Structured protocol for capturing and inspecting Critical User Journey (CUJ)
  screenshots across SoundTools suite apps (StageManifest, WebSoundMeter,
  WebSpeakerSim, WebMixDesk, ScoreBinder, MeetingCam, ScoreSync) using
  stagebus/doc-tools (createCujRunner + slice-screenshot) and briefing
  fresh-context visual, ergonomics, and workflow review subagents.
---

# CUJ Visual, Ergonomics & Workflow Review Protocol (SoundTools Suite)

Follow this procedure whenever capturing or updating CUJ screenshots (`docs/cujs/images/*.png` or app-specific screenshot directories) or delegating a visual/UX review to a fresh-context subagent in any SoundTools suite app (`StageManifest`, `WebSoundMeter`, `WebSpeakerSim`, `WebMixDesk`, `ScoreBinder`, `MeetingCam`, `ScoreSync`).

This protocol prevents six recurring review blind spots: full-page downscaling, reading code too early and rationalizing defects, leading sign-off prompts, happy-path-only fixtures, tunnel-visioning on pixels while missing higher-level workflow/ergonomics friction, and silently dismissing minor issues without looping in the user.

## Step 1 — Capture with `createCujRunner` & Generate 1:1 Review Slices

### Capturing Retina CUJ Screenshots

Use `createCujRunner` from `stagebus/doc-tools` so every app captures consistent Retina desktop (`1440×900 @ 2x`) and mobile (`390×844 @ 2x`) PNGs with fail-fast `pageerror` detection:

```ts
import { createCujRunner } from 'stagebus/doc-tools';

const runner = createCujRunner({
  outDir: 'docs/cujs/images',
  baseUrl: 'http://127.0.0.1:4173',
  viewport: 'desktop', // or 'mobile' (390x844 @ 2x)
  colorScheme: 'dark', // or 'light'
});

await runner.run(async ({ page, baseUrl, snap, snapFull }) => {
  await page.goto(baseUrl);
  await snap('01-landing');
  await snapFull('02-dense-workspace');
});
```

### Slicing Dense Screenshots to 1:1 Bands

Full-page Retina captures (`2880×3000+` px) shrink micro-alignment bugs (6px column zig-zags, off-center numbers, mid-word `<select>` clipping, illegible chart axis labels, tiny status dots) into 1–2 pixels when viewed whole.

Before inspecting (or launching a visual reviewer for) any tall or dense screenshot (tables, mixer strips, editors, multi-card dashboards, canvas/chart panels, long forms):

1. Slice the PNG into 1:1 overlapping horizontal bands in your conversation scratch directory (`<appDataDir>/brain/<conversation-id>/scratch/review-crops/` — **never** inside the repo's `docs/` or committed image directories):

   ```bash
   node --input-type=module -e "import { runSliceScreenshotCli } from 'stagebus/doc-tools'; runSliceScreenshotCli();" -- \
     docs/cujs/images/<shot>.png \
     <scratch-dir>/review-crops
   ```

   Or programmatically via `sliceScreenshotFile(inputPath, outDir, options)` from `stagebus/doc-tools`:
   - On desktop Retina captures (`width >= 2000`), `trimSidebar` defaults to `440` px so dense tables and main panes fill the frame at near-1:1 legibility.
   - Pass `--trim-sidebar 0` for modals, print sheets, full-bleed canvas/meter/camera/score views, or mobile captures.
   - Pass `--band-height <px>` (default `1150`) and `--overlap <px>` (default `160`) to adjust band sizing, or `--crop x,y,w,h` to isolate a specific card, dialog, chart, or channel strip.

2. Inspect **both** the full screenshot (macro hierarchy, fold placement, page framing) **and** every zoomed slice (micro-geometry, typography, control alignment).

## Step 2 — Pixels-First, Code-Blind Pass (Mandatory Order)

Do **not** read `.ts`, `.js`, or `.css` / `.css.ts` source files until the visual pass is written down.

1. Open the full screenshots and 1:1 zoomed slices with `read_file`.
2. Evaluate every screen strictly as a **first-time user with zero knowledge of the implementation**.
3. Apply the full **Visual Craft, Micro-Geometry & Ergonomics Checklist** below, scanning explicitly for:
   - **High-level workflow & user ergonomics:** Stepping through the CUJ sequence in order, does the end-to-end flow make intuitive sense? Are primary actions obvious, defaults sensible, cognitive load controlled, and grouping aligned with how an operator thinks (not internal DB/code structure)?
   - Column vertical axes & alignment zig-zags
   - Form control internals (numeric spin-button offset, `<select>` chevron collision, uniform control heights, border noise)
   - Canvas, chart, meter, and video/PDF surface clarity (axis tick overlap, clipped legends, legible readouts, safe-area margins)
   - Self-explanatory state cues (zero unexplained color-only dots or hover-only tooltips)
   - Redundant pills/subtitles repeating the control immediately above or beside them
   - Right-edge clipping, mid-word truncation, and awkward 2-line wrapping
   - Dark/light mode contrast, mobile (`390×844`) ergonomics, print (`@media print`), and modal usability
4. Write down every visual oddity, ergonomic friction point, workflow coherence concern, or rough edge **before** touching source code.
5. **Only after locking the visual & ergonomic findings** may you inspect source files to identify root causes, check ARIA/keyboard semantics, or verify edge cases. Never retroactively excuse a visual or UX defect because "the CSS/code was written that way intentionally."

## Step 3 — Audit CUJ Fixture Realism

A clean screenshot can still hide bugs if the CUJ seed only exercises the simple or showcase-only path. Check whether the app's CUJ scripts capture:

- **Simple common case AND complex case** (e.g., direct 1-hop routing _and_ multi-hop snakes in `StageManifest`; single-trace _and_ multi-trace overlays in `WebSoundMeter`/`WebSpeakerSim`; basic channel strips _and_ grouped/routed buses in `WebMixDesk`; single-page _and_ multi-page annotated scores in `ScoreBinder`/`ScoreSync`; single camera _and_ PIP/overlay layouts in `MeetingCam`).
- **Mixed states side-by-side** (rows or channels _with_ warnings/clips/errors adjacent to clean ones, populated notes next to empty notes, long realistic hardware/song/device names alongside short ones) so alignment drift and row-height jumps cannot hide.
- **Theme, viewport, role, and offline/print variants** where relevant (Light vs. Dark, Desktop `1440×900` vs. Mobile `390×844`, Admin/Conductor vs. Crew/Performer, Online vs. Offline, Print view).

If an important real-world state is absent from the CUJ screenshots, flag it as a **Coverage Gap** and expand the CUJ fixture rather than assuming it renders cleanly.

## Step 4 — Briefing Fresh-Context Review Subagents

When delegating to fresh-context `research` subagents, avoid confirmation bias:

- **Never use leading checklists** of recent fixes (never write _"Verify X looks crisp"_, _"confirm zero clipping on Y"_, or list what you just changed).
- **Split visual review from code/domain audit** for major milestone sign-offs, OR enforce a strict two-phase order in the prompt: Phase 1 (pixels-first, zero source reads, list all raw visual findings) → Phase 2 (read source to diagnose causes and audit a11y/logic).
- **Provide the pre-sliced crop paths** from Step 1 directly in the subagent's prompt so it inspects dense UIs at 1:1 resolution.

### Reusable Subagent Prompt Template

```text
You are conducting an independent, fresh-context visual, ergonomics, and workflow audit of <feature/milestone> in `<repo-path>` (<app-name>).

First, read the CUJ Visual, Ergonomics & Workflow Review Protocol (`stagebus/skills/cuj-visual-review/SKILL.md` or the app's local copy).

PHASE 1 (PIXELS & FLOW FIRST — DO NOT READ ANY `.ts`, `.js`, OR `.css` SOURCE FILES YET):
Inspect these full-page screenshots (in journey order) and 1:1 zoomed slices via `read_file`:
- <list full PNGs>
- <list zoomed slice PNGs from <scratch-dir>/review-crops/>

Examine every screen strictly as a first-time user with zero context on how this UI was built:
1. Visual craft & micro-geometry: record every place where anything looks weird, misaligned, zig-zagged, off-center, unexplained, redundant, clipped, cramped, boxy, low-contrast, or ambiguous.
2. User ergonomics & high-level flow: stepping through the journey from start to finish, evaluate whether the workflow makes intuitive sense, whether primary actions/next steps are obvious, whether grouping and labels match a real user's mental model (rather than internal data structures), and whether there is unnecessary friction, dead-ends, or cognitive overload. Also note any common real-world states missing from these screenshots.

PHASE 2 (SOURCE & A11Y CORRELATION — ONLY AFTER PHASE 1 NOTES ARE COMPLETE):
Inspect the relevant view/CSS/CUJ files to map Phase 1 findings to exact lines, verify keyboard/ARIA/offline/print behavior, and check for hidden defects. Never dismiss a Phase 1 visual or ergonomic flaw just because the CSS or component was written that way intentionally.

Classify every finding strictly as MUST-FIX (Major), MODERATE, or MINOR per the severity rubric in the skill, with exact screenshot/file references and concrete fixes. Include all MINOR findings and ergonomic suggestions explicitly — do not omit or dismiss them. End with:
`VERDICT: SIGN-OFF (ZERO MUST-FIX CONCERNS)` or `VERDICT: BLOCKED (<N> MUST-FIX CONCERNS)`.
```

## Step 5 — Severity Calibration

Do not downgrade genuine user-facing visual or ergonomic flaws into ignorable `MINOR` nits just because the feature "technically works":

- **MUST-FIX (Major):**
  - Any horizontal/vertical clipping of buttons, actions, values, chart labels, or primary text at `1440px` desktop or `390px` mobile.
  - Alignment zig-zags (e.g., conditional icons/dots shifting sibling inputs off a shared column axis) or clearly off-center numeric inputs.
  - Unexplained color-only or hover-only state indicators (mystery dots/icons with no visible text cue).
  - Mid-word truncation of key domain fields while sibling columns have surplus whitespace, or controls colliding with `<select>` chevrons.
  - Redundant badges/pills/subtitles that repeat the exact value of the control immediately above them in edit mode.
  - Broken contrast in light or dark mode, overlapping toasts/modals/popovers, unreadable meter/chart scales, broken ARIA/keyboard navigation, or missing critical CUJ coverage states.
  - High-level workflow dead-ends, misleading/contradictory CTAs, destructive actions lacking clear safeguards, or flows where a first-time user cannot tell how to complete the primary task.
- **MODERATE:** Visual density, polish, or ergonomic friction issues that noticeably degrade scannability, rhythm, or task efficiency (uneven row heights, overly heavy uniform borders, awkward 2-line wrapping of short chips, inconsistent control heights across a row, awkward multi-step detours, unintuitive grouping, or clunky defaults).
- **MINOR:** Small spacing tweaks, copy refinements, subtle ergonomic polish, or nice-to-have workflow enhancements that do not block clarity, correctness, or visual alignment.

## Step 6 — Triage & User Check-In on `MINOR` Findings

**Never silently dismiss `MINOR` findings or subjective ergonomic/workflow suggestions.**

1. Fix all **MUST-FIX (Major)** and clear **MODERATE** issues in the review loop and re-verify with a fresh-context pass until `VERDICT: SIGN-OFF (ZERO MUST-FIX CONCERNS)`.
2. For remaining **`MINOR` findings** (and any higher-level ergonomic/workflow trade-offs where multiple valid designs exist):
   - If a minor item is tiny, unambiguous, and clearly better, feel free to fix it directly.
   - Otherwise, **do not outright dismiss or drop it**. Present a concise, numbered summary of the remaining `MINOR` findings and ergonomic observations to the user (with the screenshot/screen name, 1-line description of the issue, and proposed fix) and ask which ones they want addressed now vs. deferred/skipped.

## Visual Craft, Micro-Geometry & Ergonomics Checklist

Use this checklist during **Phase 1 (Pixels & Flow First, Code-Blind)** inspection of every full screenshot and 1:1 zoomed slice.

### 0. High-Level Workflow Coherence & User Ergonomics

- [ ] **End-to-end journey logic:** Reading the CUJ screenshots in sequence, does the progression from entry → action → confirmation/result feel natural and predictable? Are there any confusing jumps, dead-ends, or "what do I click next?" moments?
- [ ] **Information architecture & mental model:** Are controls, tabs, sections, and modals organized around how a real operator thinks about the job (rather than mirroring internal database tables or implementation details)?
- [ ] **Task friction & sensible defaults:** Does the common 80% case take the minimum sensible number of clicks? Are primary actions visually prominent and positioned near the user's focus, with destructive actions clearly separated and safely guarded?
- [ ] **Cognitive load & progressive disclosure:** Does each screen present the right amount of information at once—neither overwhelming the user with advanced/secondary controls nor hiding essential context behind extra clicks?
- [ ] **Copy & domain clarity:** Are button labels, empty states, warnings, and headings written in plain, action-oriented domain language that immediately explains the consequence of clicking?

### 1. Column Axes & Spatial Alignment

- [ ] **Vertical column straightness:** Trace a vertical line down the left and right edges of inputs, buttons, and badges in every table column or mixer strip. Does a conditional icon, dot, or badge on _some_ rows push controls left or right compared to neighboring rows ("zig-zag" bug)?
- [ ] **Header-to-cell alignment:** Do centered headers sit directly above centered cell controls/values? Do right-aligned numeric/dB/currency headers align with right-aligned cell contents?
- [ ] **Uniform control height per row:** Across a single row or toolbar, do `<input>`, `<select>`, toggle buttons, status chips, and action buttons share the same height and top/baseline alignment?
- [ ] **Consistent row rhythm:** Do sibling rows look balanced in height, or does one pill/chip wrap awkwardly onto 2 lines (e.g., a floating `×` beside wrapped text) while sibling rows stay 1 line?

### 2. Form Control Internals

- [ ] **Numeric input centering & spin-buttons:** Inside narrow `<input type="number">` cells, are digits visually centered (or cleanly aligned) — not pushed off-center by Chrome's invisible hover spin-button gutter?
- [ ] **Select chevron clearance:** Is there clean padding between `<select>` text and the dropdown chevron, with crisp ellipsis truncation (`text-overflow: ellipsis`) rather than raw mid-letter clipping right up against the arrow?
- [ ] **Calm border weight:** In dense editable tables and control strips, are resting input borders restrained (sharpening on hover/focus) instead of creating a harsh wall of heavy double-bordered boxes?
- [ ] **No native style leaks in Shadow DOM:** Do all `<input>`, `<select>`, `<button>`, and `<textarea>` elements inherit font family, size, and `--sbus-*` theme text color cleanly in both light and dark modes?

### 3. Canvas, Charts, Meters & Media Surfaces

- [ ] **Axis & legend legibility:** Are frequency/dB/time tick labels, legends, and EQ/crossover handles sharp at 2x Retina, with zero overlapping text or clipped edge ticks?
- [ ] **Non-occluding overlays:** Do floating toolbars, HUD readouts, callout annotations, and PIP controls stay clear of primary waveforms, acoustic maps, camera subjects, or sheet-music staves?
- [ ] **Consistent numeric formatting:** Do live readouts (`dB`, `Hz`, `ms`, `%`, `m`/`ft`) use tabular numerals (`font-variant-numeric: tabular-nums`) and consistent precision so values align cleanly?

### 4. Self-Explanatory State Cues (Zero Mystery UI)

- [ ] **No unexplained dots or color-only markers:** Can a first-time user tell _what_ every colored dot, badge, border, or row tint means **without hovering** and **without opening another panel**? Pair edge accents with concise labeled pills (e.g., `⚠ Clip`, `⚠ 48V off`, `✕ Ch collision`, `Offline`).
- [ ] **Actionable vs. informational hierarchy:** Do errors stand out clearly from warnings, and warnings from neutral metadata badges?
- [ ] **No raw internal identifiers:** Verify zero raw `snake_case` slugs, enum keys, UUIDs, or programmer notation (`max(a,b)`) leak into visible labels, badges, tooltips, or modals.

### 5. Signal-to-Noise & Zero Redundancy

- [ ] **No duplicate echoes:** Does any subtitle, pill, or helper tag repeat the exact value already displayed in the input or `<select>` directly above/beside it?
- [ ] **Proportional column allocation:** Is horizontal space balanced so high-information domain fields read cleanly without starving next to empty `Notes` or oversized narrow columns?
- [ ] **Empty-state & secondary-row discipline:** Do empty helper rows collapse completely without leaving dead whitespace gaps?

### 6. Clipping, Overflow & Responsive Integrity

- [ ] **Desktop edge-to-edge fit (`1440px`):** Are the right-most columns, action buttons, and totals 100% visible with zero horizontal clipping or unexpected horizontal scrollbar?
- [ ] **Modals & dialogs:** Are headers, close buttons, sticky footers, scroll hints, and form grids free of clipping, horizontal overflow, or hidden below-the-fold items without scroll cues?
- [ ] **Mobile (`390×844`) & Dark/Light Mode:** Does primary content appear above the fold without excessive stacked chrome? Are touch targets `>= 44px`? Do horizontally scrollable tabs/tables show a clear scroll cue without breaking page-level horizontal overflow? Are borders, muted text, badges, and highlights high-contrast in both themes?
- [ ] **Print (`@media print`):** Where print output exists, are headers, columns, page breaks, and footers crisp, complete, and readable in light print styling with interactive edit chrome hidden?

### 7. Fixture Realism Check

- [ ] **Simple + complex paths covered:** Do the CUJ screenshots show both the common everyday configuration and the complex multi-item / multi-trace / multi-hop showcase configuration?
- [ ] **Mixed states adjacent:** Do screenshots place warning/error states right next to clean states, active toggles next to inactive ones, and long realistic labels next to short labels so alignment or column-width bugs surface immediately?
