# Text AutoShrink Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A text element can shrink its font (down to a minimum) to fit its box, in the PDF and the designer preview, and the FRX converter maps FastReport `AutoShrink="FontSize"` onto it.

**Architecture:** Two optional fields on `TextElement`. The size is decided at draw time, not layout: the PDF painter picks it with real font metrics through a pure helper in `engine/pdf/text.ts`; the preview steps the CSS font size down until the DOM stops overflowing. Layout and pagination do not change.

**Tech Stack:** TypeScript (ES5 target, no `downlevelIteration`), jsPDF, React 19, Bun.

**Spec:** `docs/superpowers/specs/2026-12-03-report-text-auto-shrink-design.md`

Paths are relative to `src/carmenReportDesigner/` unless they start with `src/`, `docs/` or `scripts/`.

## Global Constraints

- Owner's standing rule: **no new `*.test.ts(x)` files and no TDD steps.** Each task: implement → `bun run typecheck` → `bunx eslint <changed files>` → commit. Manual probes go in the session scratchpad, never in the repo. Existing suites must stay green (`bun run test`, `bun run check:report-engine`).
- Engine code (`engine/**`) stays DOM-free and ES5-safe: no `for…of` over strings/Sets/Maps; index loops.
- Fields: `autoShrink?: boolean`, `autoShrinkMinSize?: number`; defaults `false` and `6`; min is in the same unit as `font.size`.
- Fit step: 0.5. Fits at the set size → set size unchanged. Never below `min(autoShrinkMinSize, font.size)`.
- Only elements with `autoShrink` on change behaviour. Ordinary text — including the PDF ignoring `wordWrap` — is untouched.
- Do **not** commit or push in `../micro-report` (a push there deploys DEV). Building `report-render` into a scratch folder for a CLI check is fine.

## Review Focus

1. Value that already fits → must print at exactly the set size (no 0.5 drift). Pinned in Task 2's probe.
2. `autoShrinkMinSize` larger than `font.size` (e.g. size 5, min 6) → print at 5, never grow. Task 2 probe + Task 3 clamp.
3. Empty or whitespace-only value → nothing drawn, no loop/NaN. Task 2 probe.
4. Data-band element whose value changes per row in the preview → each row fits its own value (no size carried from a previous row). Task 3 manual check.
5. Unbreakable token wider than the box with wrap on (long code, Thai without breaks) → shrinks on width too, stops at min. Task 2 probe.

---

### Task 1: Data model, XML defaults, converter

**Files:**
- Modify: `types/index.ts:164-179` (`TextElement`)
- Modify: `utils/elementFactory.ts:118-130` (text defaults)
- Modify: `engine/xml/defaults.frozen.json` (text block)
- Modify: `convert/frx/elements.ts:211-213` (AutoShrink handling)

**Interfaces:**
- Produces: `TextElement.autoShrink?: boolean`, `TextElement.autoShrinkMinSize?: number` (JSDoc text from the spec's Data model section).

- [ ] **Step 1:** Add the two fields to `TextElement` with the spec's JSDoc.
- [ ] **Step 2:** In `createElement("text")` defaults add `autoShrink: false, autoShrinkMinSize: 6`. Because `engine/xml/defaults.ts` derives defaults from `createElement`, this makes them plain XML attributes omitted when default.
- [ ] **Step 3:** Run `bun run check:report-engine`. Expected: fails only on the frozen-defaults check. Add `"autoShrink": false` and `"autoShrinkMinSize": 6` to the `text` block of `engine/xml/defaults.frozen.json` (keys sorted as the file already is), rerun. Expected: `PASS element defaults frozen`, `27 fixtures, 0 failed`.
- [ ] **Step 4:** Converter: replace the AutoShrink info at `convert/frx/elements.ts:213` with — `AutoShrink="FontSize"` → `el.autoShrink = true; el.autoShrinkMinSize = num(a.AutoShrinkMinSize, 6)`; any other non-`None` value keeps an info issue `"AutoShrink " + value + " is not converted; long text is clipped instead of shrunk"`.
- [ ] **Step 5:** Probe (scratchpad, `bun`): convert the DEV sample folder used for the tally (`$SCRATCH/frx-dev`, rerun `bun scripts/frx-usage-tally.ts --tally $SCRATCH/frx-dev`). Expected: no `AutoShrink is not converted` issue left. Also round-trip one converted report through `serializeReportXml` → `parseReportXml` and confirm `autoShrink: true, autoShrinkMinSize: 6` survive.
- [ ] **Step 6:** `bun run typecheck`, `bunx eslint` on the changed `.ts` files, commit `feat(report-designer): autoShrink fields on text; FRX AutoShrink=FontSize converted`.

### Task 2: PDF — fit the font size

**Files:**
- Modify: `engine/pdf/text.ts` (new export + `TextBox.wrap`)
- Modify: `engine/pdf/index.ts:156-173` (text case)

**Interfaces:**
- Consumes: Task 1 fields.
- Produces:
  - `export function fitFontSize(measure: (s: string, size: number) => number, text: string, innerW: number, innerH: number, size: number, minSize: number, wrap: boolean): number` in `engine/pdf/text.ts`.
  - `TextBox.wrap?: boolean` — default `true`; `false` makes `drawText` call `wrapLines(…, false)` (split on newlines only).

- [ ] **Step 1:** Implement `fitFontSize`. Rule (spec "Fit rule"): `lo = Math.min(minSize, size)`; return `size` if text is blank or fits at `size`; else try `size - 0.5, size - 1, …` down to `lo` and return the first that fits, else `lo`. "Fits": lines = `wrapLines(s => measure(s, z), text, innerW, wrap)`; every `measure(line.trimEnd(), z) <= innerW`; and when `wrap`, `lines.length * z * LINE_HEIGHT <= innerH`. Index loops only.
- [ ] **Step 2:** Add `wrap?: boolean` to `TextBox`; in `drawText` use `wrapLines(measure, text, maxW, tb.wrap !== false && maxW > 0)`.
- [ ] **Step 3:** In `engine/pdf/index.ts` text case: when `el.autoShrink`, compute `size = fitFontSize((s, z) => p.fonts.width(font, s, z), text, b.w - padL - padR, b.h - padT - padB, size, el.autoShrinkMinSize ?? 6, el.wordWrap !== false)` before the baseline is computed, and pass `wrap: el.wordWrap !== false` in the `TextBox`. Elements without `autoShrink` pass nothing new (byte-identical output).
- [ ] **Step 4:** Probe (scratchpad script calling `fitFontSize` with a fake `measure = (s, z) => s.length * z * 0.5`): (a) fits → returns exact `size`; (b) size 5, min 6 → 5; (c) `""` and `"   "` → `size`; (d) no-wrap, 20 chars, width 100, size 12, min 6 → 10 (`20*10*0.5 = 100` fits, `10.5` does not); same with 40 chars → 6 (min; still overflows); (e) wrap on, one 60-char token, width 100, tall box → shrinks until the token fits or hits min. Print results; all must match.
- [ ] **Step 5:** `bun run test` (1473 pass), `bun run check:report-engine` (27/27), typecheck, eslint, commit `feat(report-engine): shrink text to fit in the PDF (autoShrink)`.

### Task 3: Preview — shrink in the DOM

**Files:**
- Modify: `lib/components/Elements/TextContent.tsx`

**Interfaces:**
- Consumes: Task 1 fields.

- [ ] **Step 1:** In preview mode only, when `element.autoShrink`: a `useLayoutEffect` keyed on the displayed text, box size, font size, wordWrap and min. It resets the node's inline `font-size` to the set size, then while the node overflows (`scrollWidth > clientWidth` when no-wrap; `scrollHeight > clientHeight || scrollWidth > clientWidth` when wrap) and size > `Math.min(min, set size)`, lowers it by 0.5. Write the result to the node's style directly (no state → no flash, no re-render loop). Design mode and `autoShrink` off: untouched.
- [ ] **Step 2:** Manual check (dev server `bun run dev:dev`, port 3304): a data-band text with `autoShrink` on, long and short values on different rows → long rows shrink, short rows stay at the set size; toggle Word wrap; set min above size → no growth.
- [ ] **Step 3:** typecheck, eslint, commit `feat(report-designer): preview shrinks autoShrink text to fit`.

### Task 4: Property panel + i18n

**Files:**
- Modify: `lib/components/PropertyPanel/TextProperties.tsx:87-89`
- Modify: `i18n/en.ts:255`, `i18n/th.ts:253` (beside `wordWrap`)

**Interfaces:**
- Consumes: Task 1 fields.
- Produces: i18n keys `props.autoShrink` ("Shrink to Fit" / "ย่อตัวอักษรให้พอดี"), `props.autoShrinkMinSize` ("Min Font Size" / "ขนาดตัวอักษรต่ำสุด").

- [ ] **Step 1:** After the Word Wrap row: a `PropSwitch` row bound to `autoShrink` (absent = off), and, only when on, a number row for `autoShrinkMinSize` (absent shows 6; min 1, step 0.5) using the panel's existing number input component.
- [ ] **Step 2:** Add the two keys to both locales (`th.ts` must type-check against `en.ts`).
- [ ] **Step 3:** Manual: toggle in the panel, save, reopen the template → values persist (XML attributes).
- [ ] **Step 4:** typecheck, eslint, commit `feat(report-designer): Shrink to Fit setting for text`.

### Task 5: Golden fixture, docs, CLI check

**Files:**
- Create: `engine/fixtures/auto-shrink.report.json`, `engine/fixtures/auto-shrink.data.json`, `engine/fixtures/golden/auto-shrink.json`
- Modify: `docs/report-designer/fastreport-gap-matrix.md` (P1 #20 → done; AutoShrink removed from the converter-issues lists; Review/summary lines that mention it)

- [ ] **Step 1:** Fixture: one data band, rows with a long Thai value, a long Latin value, a short value, and a value that overflows even at min; elements: no-wrap + autoShrink, wrap + autoShrink, autoShrink + autoSize. Generate its golden with `bun run check:report-engine --update auto-shrink`; then `bun run check:report-engine` → `28 fixtures, 0 failed` (the XML round-trip in the script proves the new attributes survive).
- [ ] **Step 2:** Build the CLI to scratch: `bun run build:report-render -- --out $SCRATCH/report-render`, render the fixture to PDF, open it: long values shrunk, short value at set size, no-wrap values on one line.
- [ ] **Step 3:** Gap matrix edits; keep P numbers stable.
- [ ] **Step 4:** `bun run test`, typecheck, lint, commit `test(report-engine): auto-shrink golden fixture; docs: gap matrix #20 done`.

**Ship order (not part of this plan's commits):** micro-report gets a rebuilt `report-render` + version bump and deploys **before** backstage, or templates saved with `autoShrink` fail to parse in the old CLI.
