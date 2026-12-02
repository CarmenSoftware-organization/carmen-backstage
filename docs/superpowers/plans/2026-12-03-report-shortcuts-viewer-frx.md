# Editing Shortcuts, Page Navigation, Last FRX Gaps — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Designer keyboard editing (cut, select all, nudge, one-step delete), a page navigator in preview/viewer, and HideZeros / script-flag / CheckBox FRX conversion.

**Architecture:** Shortcuts extend the existing window keydown handler in `Designer.tsx` and store actions; the navigator is one component used by the viewer toolbar and the designer preview; FRX gaps are a new optional text key (`<Extra>`-stored) plus converter changes.

**Tech Stack:** React designer, TypeScript engine (DOM-free, ES5-safe).

**Spec:** `docs/superpowers/specs/2026-12-03-report-shortcuts-viewer-frx-design.md`

## Global Constraints
- Paths relative to `src/carmenReportDesigner/` unless they start with `docs/`.
- `engine/`, `utils/`, `convert/` DOM-free, ES5-safe.
- **No new `*.test.ts` files, no TDD steps** (user rule). Verify with `bun run typecheck`, `bun run lint`, `bun run test`, `bun run check:report-engine` (28 fixtures, 0 failed, goldens untouched, catalog in sync), plus scratchpad probes in `/private/tmp/claude-501/-Users-samutpra-GitHub-carmensoftware-organize-carmen-backstage/9f496fc5-94a9-43b2-a3cd-b48c7668817b/scratchpad/`.
- New report keys stay OUT of the XML attribute tables (`BAND_ATTRS`, `OPTIONAL_TYPED_KEYS`) so they serialize as `<Extra>` (no micro-report deploy order).
- TH + EN strings in `i18n/en.ts` / `i18n/th.ts`. Never alert/confirm; don't modify `src/components/ui/`.
- FRX files under `/Users/samutpra/GitHub/carmensoftware-organize/reports-backup/report-templates/dev/` are read-only data.
- Branch `feature/report-shortcuts-viewer-frx` (checked out at repo root). Commit per task, do not push.

## Review Focus
1. Shortcuts never fire while focus is in an input/textarea/select/contenteditable, inside an open dialog, or in preview mode; Ctrl+A in a text field still selects the field's text.
2. Undo granularity: Ctrl+X, Delete of N elements, and a burst of arrow presses each undo in exactly one step; a nudge after a pause or on a different selection is a new step.
3. Navigator: current page tracks manual scrolling; jump to last page of a long report lands on it at any zoom; out-of-range / non-numeric input is rejected without moving.
4. HideZeros blanks only numeric zero (0, 0.0, "0", "0.00" after numeric parse) — not null/empty, not "0 items", not a non-zero that formats to "0.00".
5. Script-flag substitution only when the flag is assigned exactly once with a non-literal expression; any other script shape leaves today's warning in place.

---

### Task 1: Editing shortcuts

**Files:** Modify `lib/components/Designer/Designer.tsx` (keydown handler ~83-130), `store/designerState.ts` (add `deleteSelected(): void`, `cutSelected(): void`, `nudgeSelected(dx: number, dy: number): void` and `selectAllOnPage(): void` — each with the history rule below), the shortcuts help list if one exists (`grep -rn "shortcut" lib i18n`), `i18n/en.ts`, `i18n/th.ts`.

- [ ] **Step 1:** Store actions. `deleteSelected` / `cutSelected` push history once then remove all selected elements (cut = `copySelected` first). `nudgeSelected(dx, dy)` pushes history unless the previous nudge was < 1000 ms ago on the same selection (sorted ids), then calls `moveElements`. `selectAllOnPage` selects all element ids in the current design page's bands.
- [ ] **Step 2:** Handler: Ctrl/⌘+X, Ctrl/⌘+A, ArrowUp/Down/Left/Right (step 1, Shift → 10, snap-to-grid on → `gridSize`; read the snap flag name from the store), Delete/Backspace → `deleteSelected`. `preventDefault` only when the designer handles the key. Return early when `previewMode` is on. Keep the existing field/root guard; also ignore events whose target is inside a `[role="dialog"]`.
- [ ] **Step 3:** Verify typecheck, lint, test. Probe the store in bun: 3 nudges within 1 s → history length +1; delete 3 → +1; undo restores all.
- [ ] **Step 4:** Commit `feat(report-designer): cut, select all, arrow nudge; one-step delete`.

### Task 2: Page navigator + viewer parameters

**Files:** Create `lib/components/Canvas/PageNavigator.tsx` (+ CSS beside the existing preview/viewer styles); modify `lib/components/Canvas/Canvas.tsx` (expose page elements / scroll container so the navigator can read and set the current page — e.g. `data-page-index` on each page wrapper), `lib/CarmenReportViewer.tsx` (navigator in `ViewerToolbar`; new prop `parameters?: ReportParams` → `host.previewParameters`, reactive), the designer preview controls (find where preview mode shows its toolbar/status: `grep -rn "previewMode" lib/components`), i18n.

- [ ] **Step 1:** `PageNavigator` reads `renderedReport` page count and the scroll container from the store/context the Canvas already has (read Canvas first; add the smallest shared state needed, e.g. `previewPage` + `scrollToPage` in the store). Current page = page whose top is nearest the container's top (scroll listener, rAF-throttled). Buttons first/prev/next/last with aria-labels; numeric input (Enter or blur jumps; invalid → revert); hidden when pages ≤ 1.
- [ ] **Step 2:** Viewer `parameters` prop: reactive like `report`/`data` (a new object identity re-paginates; read how Canvas reads `previewParameters` — through a ref — and trigger a reload).
- [ ] **Step 3:** Verify typecheck, lint, test, check:report-engine.
- [ ] **Step 4:** Commit `feat(report-designer): page navigator in preview and viewer; viewer parameters`.

### Task 3: HideZeros, script flags, CheckBox (FRX)

**Files:** `types/index.ts` (TextElement `hideZeros?: boolean`), the engine text-value path (find where a text's evaluated value is formatted: `grep -n "formatValue\|applyFormat" engine utils`), preview + PDF if they format separately, `lib/components/PropertyPanel/TextProperties.tsx` (switch, off stored as absent), `convert/frx/elements.ts` (HideZeros, CheckBoxObject), `convert/frx/convertFrx.ts` or `csharp.ts` (script flags), i18n.

- [ ] **Step 1: HideZeros.** When `hideZeros` and the evaluated value is numeric zero (number 0, or a string that parses to exactly 0), print empty. Must hold for single-expression texts with a format; mixed text ("Total: [x]") — blank only the zero part (follow FastReport: HideZeros applies to the value). Converter: `HideZeros="true"` → `hideZeros: true` (remove today's "HideZeros is not converted" warning).
- [ ] **Step 2: Script flags.** Parse the FRX `<ScriptText>` for `public bool NAME;` and assignments `NAME = <expr>;`. If exactly one assignment has a non-literal right-hand side, translate that C# expression with the existing translator and substitute it (parenthesised) wherever `NAME` appears as an identifier in VisibleExpression/other C# expressions of that report. Keep the "translated, check it" warning. Anything else: unchanged.
- [ ] **Step 3: CheckBox.** `CheckBoxObject` with `HideIfUnchecked="true"` → text element at the same box, content a check mark, centred, visible expression = translated `Expression`. Verify the glyph renders in the PDF with bundled fonts (probe: render with `engine/pdf` and check the font has the glyph, e.g. inspect the TTF cmap); if none has it, emit two line elements forming a tick with the same visible expression. Without `HideIfUnchecked` → warning "CheckBox without HideIfUnchecked is not converted".
- [ ] **Step 4: Verify** typecheck, lint, test, check:report-engine. Probes: HideZeros on 0 / 0.00 / "0" / null / "" / 5 / -0.001 with format `#,##0.00`; converter on Credit_Note, Stock_Card_Detailed_Report (no IsAvg warning; show the 4 converted expressions), Product_Category_Report (tick element + visible expression); XML round-trip of `hideZeros` as `<Extra>`.
- [ ] **Step 5:** Commit `feat(report-designer): HideZeros, FRX script flags and CheckBox conversion`.

### Task 4: Docs
**Files:** `docs/report-designer/fastreport-gap-matrix.md`
- [ ] Rows for shortcuts (#10), viewer navigation (#8), CheckBox (#13 → partial: converter only), HideZeros, script variables; roadmap #8/#10 done, #13 partial; recount §1 (rule: icon at the start of the Carmen column of every §2.1–2.8 row). Thai. Commit `docs: gap matrix — shortcuts, page navigator, HideZeros, script flags, CheckBox`.
