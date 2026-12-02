# Report Validate Panel + Converter Review Notes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A "ตรวจสอบ" dock tab lists every expression problem in the open report plus the FRX converter's review notes (stored in the template), click-to-select, tick-off, and an "attach notes from the FRX source" action for templates converted earlier.

**Architecture:** The converter writes its warnings into `report.reviewNotes` (report key → `<Extra>` in XML, so no dialect change and no deploy order). A pure `validateReport()` reuses the formula engine's own text split and parser. A dock panel shows both lists; the store owns dismiss/attach so undo and dirty-tracking come for free. The host page supplies two loaders (FRX template list + one source), mirroring the existing subreport loaders.

**Tech Stack:** TypeScript (ES5 target, index loops), React 19, Zustand store, Bun.

**Spec:** `docs/superpowers/specs/2026-12-03-report-validate-panel-design.md`

Paths are relative to `src/carmenReportDesigner/` unless they start with `src/`, `docs/` or `scripts/`. `$S` = the session scratchpad.

## Global Constraints

- Owner's standing rule: **no new `*.test.ts(x)` files, no TDD steps.** Each task: implement → `bun run typecheck` → `bunx eslint <changed files>` → commit. Probes live in `$S`, never in the repo. Existing suites stay green: `bun run test` (1473), `bun run check:report-engine` (28 fixtures, unchanged goldens).
- Engine/utils code: ES5-safe (no `for…of` over strings/Sets/Maps), DOM-free.
- Review notes never reach preview/PDF; nothing in `engine/` reads them.
- Only **warning**-level converter issues become notes.
- Note key = `target.kind + ":" + target.id + "|" + message` (`"report|" + message` when no target).
- UI: no `window.confirm`/`alert` — use `ConfirmDialog` (`src/components/ui/confirm-dialog`) as `Ribbon.tsx` does; toasts via `sonner`. Do not modify `src/components/ui/`.
- Thai + English strings in `i18n/en.ts` and `i18n/th.ts` (th must type-check against en).
- **Spec deviation (planner's call):** the spec's single `pickFrxSource` host callback becomes two loaders, `loadFrxSourceOptions()` + `loadFrxSource(id)`, mirroring `loadSubreportOptions`/`loadSubreport`; the designer draws the picker. Same behaviour, one pattern instead of two.

## Review Focus

1. A converted template whose renderer output is correct must show **zero** errors (no false positives from inline `{…}`/`[…]`, `Param.`/`BU.` prefixes, Thai date masks, nested brackets). Pinned by Task 3's 56-template probe.
2. Attach on a template whose elements were renamed/replaced → those notes show "deleted", never point at a different element. Task 5 probe.
3. Ticking notes, then attaching again → ticked notes do not return. Task 5 probe.
4. `evaluateFormula` output unchanged after the split is factored out. Task 2: tests + goldens + a before/after probe.
5. A template saved with notes still renders in the currently deployed `report-render` (`../micro-report/report-render/report-render.mjs`, built from `e960fdbd`). Task 1 probe.

---

### Task 1: Types, converter targets, notes in converter output

**Files:**
- Modify: `types/index.ts` (`Report`, new `ReviewNote`, `ReviewNotesSource`)
- Modify: `convert/frx/ctx.ts` (`ConversionIssue.target`, `ConvCtx.bandIds`)
- Modify: `convert/frx/bands.ts` (`makeBand` records `ctx.bandIds[name] = id`)
- Modify: `convert/frx/convertFrx.ts` (resolve targets, set `report.reviewNotes`)

**Interfaces — Produces:**
```ts
export interface ReviewNoteTarget { kind: "element" | "band"; id: string; name?: string }
export interface ReviewNote { id: string; target?: ReviewNoteTarget; message: string; original?: string }
export interface ReviewNotesSource { templateName: string; attachedAt: string; reviewed?: string[] }
// Report gains: reviewNotes?: ReviewNote[]; reviewNotesSource?: ReviewNotesSource;
// ConversionIssue gains: target?: ReviewNoteTarget
export function reviewNoteKey(n: { target?: ReviewNoteTarget; message: string }): string  // in types/index.ts or utils/reviewNotes.ts
export function notesFromIssues(issues: ConversionIssue[]): ReviewNote[]  // convert/frx/convertFrx.ts, exported from convert/frx/index.ts
```

- [ ] **Step 1:** Add the types (JSDoc from the spec's Storage section). `Band` has no `name`, so band targets carry `name` = the FRX band name from the converter only.
- [ ] **Step 2:** Target resolution, done once at the end of `convertFrxCore` (not inside `issue()`): `issue.element` → the element whose `name === issue.element` (FRX names are unique per report) → `{kind:"element", id, name}`; else `issue.band` → `ctx.bandIds[issue.band]` → `{kind:"band", id, name: issue.band}`; else no target. `notesFromIssues` keeps `level === "warning"` only, `id` = `"n" + index`, copies `message`/`original`.
- [ ] **Step 3:** `convertFrxCore` sets `report.reviewNotes` (omit when empty). `reviewNotesSource` is **not** set by conversion (attach sets it).
- [ ] **Step 4:** Probe `$S/probe-notes.ts` over `$S/frx-dev` (56 FRX): per template, notes = warning count; every note target id exists in `report.elements`/`report.bands`; print totals (expect ≈ the 366 "Check it" + other warnings). Round-trip one report through `serializeReportXml` → `parseReportXml`: `reviewNotes` deep-equal. Then write that XML to `$S/with-notes.xml` and render it with the **deployed** CLI: `node ../micro-report/report-render/report-render.mjs $S/with-notes.xml <data.json> -o $S/with-notes.pdf --fonts ../micro-report/report-render/fonts` (run from repo root; use any data file with the template's fields, or `[]`) → exits 0 and writes a PDF.
- [ ] **Step 5:** `bun run typecheck`, eslint on changed files, `bun run check:report-engine` (28/28), commit `feat(frx): converter writes its warnings into report.reviewNotes`.

### Task 2: Formula engine exports (one grammar)

**Files:**
- Modify: `utils/formulaEngine.ts`

**Interfaces — Produces:**
```ts
export const FORMULA_FUNCTIONS: readonly string[]      // lower-case names the Evaluator's call() switch handles, incl. if/iif/format
export const FORMULA_IDENTIFIERS: readonly string[]    // ["pagenumber","totalpages","rowindex"]
export type TextPart =
  | { kind: "text"; text: string }
  | { kind: "formula"; source: string }   // the text after "=", or an inline part evaluateFormula would treat as a formula
  | { kind: "field"; path: string }        // {Name}
  | { kind: "param"; path: string };       // [Name] (Param./BU./plain)
export function splitFormulaText(text: string): TextPart[]
export function parseFormulaSyntax(source: string): { ast?: unknown; error?: string }  // Lexer+Parser only, never evaluates
export function walkFormula(ast: unknown, visit: (node: { type: string; name?: string; path?: string }) => void): void
```

- [ ] **Step 1:** Put `FORMULA_FUNCTIONS` directly above `Evaluator.call` with a comment that every `case` in the switch must be listed; `FORMULA_IDENTIFIERS` beside the `Identifier` case.
- [ ] **Step 2:** Factor `splitFormulaText` out of `evaluateFormula` so it describes exactly the branches `evaluateFormula` takes (`=` prefix; whole `{…}`; whole `[…]`; inline `{…}` → field when `SIMPLE_REF` else formula; inline `[…]` → param when `SIMPLE_REF` else formula). Rewrite `evaluateFormula` to use it **only if** the result is provably identical; otherwise leave `evaluateFormula` untouched and keep the two side by side with a comment naming each other — the builder decides, and records which in the commit message.
- [ ] **Step 3:** Before/after probe `$S/probe-eval-same.ts`: evaluate every `content` and every `expressions` value of the 56 converted DEV reports against 3 sample rows before and after the change (stash the old output as JSON first) → identical.
- [ ] **Step 4:** `bun run test` (1473), `bun run check:report-engine` (28/28), typecheck, eslint, commit `refactor(formula): export function list, text split and syntax-only parse`.

### Task 3: `validateReport`

**Files:**
- Create: `utils/validateReport.ts`

**Interfaces — Consumes:** Task 2 exports; `BU_PARAM_KEYS`, `PARAM_PREFIX` from `engine/params`.
**Produces:**
```ts
export type ProblemCode = "syntax" | "unknownFunction" | "unknownField" | "unknownParam" | "unknownName";
export interface Problem {
  level: "error" | "warning";            // syntax, unknownFunction = error; the rest = warning
  code: ProblemCode;
  target?: { kind: "element" | "band"; id: string };
  where: string;                          // "content", "expressions.visible", "cells[1][2]", "sortExpressions[0]", "conditionalFormats[0]", "filterExpression", "groupExpression"
  detail: string;                         // the offending name, or the parser's message for syntax
}
export interface ValidateContext { parameterNames?: string[] /* host, when embedded */ }
export function validateReport(report: Report, ctx: ValidateContext): Problem[]
```

- [ ] **Step 1:** Scan every place from the spec: text `content`; table cells `cells[r][c].content`; crosstab/other element `content`-like strings found by reading `types/index.ts` (enumerate from the types, list them in a comment at the top of the file); every element's and band's `expressions` values; `conditionalFormats[i].condition`; `band.filterExpression`, `band.sortExpressions[i]` (strip a leading `-`), `band.groupExpression`. Elements of every page (`listPages()` or `report.pages`), not just the live one.
- [ ] **Step 2:** Field-source resolution exactly as the spec's table (element `dataSourceId` → detail band's source → `band.dataSourceId` → main). Skip the field check when that source has no `fields`. Subreport elements skipped.
- [ ] **Step 3:** Messages are **not** built here (codes + detail only); the panel localises.
- [ ] **Step 4:** Probe `$S/probe-validate.ts`: run on all 56 converted DEV reports. Expected: zero `syntax`/`unknownFunction` problems except on elements whose content the converter left unconverted (they carry the `Text was not converted` note — cross-check by target). Print the other counts by code and the 10 most frequent `unknownField`/`unknownName` details, and read them: each must be a real problem, not a checker bug. Time the largest report: < 50 ms. Also feed hand-broken inputs: `=Sum({Amount}`, `=Foo(1)`, `{Amuont}`, `=PageNumbr` → one problem each with the right code.
- [ ] **Step 5:** typecheck, eslint, commit `feat(report-designer): validateReport — static expression checks`.

### Task 4: Panel, store actions, i18n

**Files:**
- Modify: `store/designerState.ts` (`dismissReviewNote`, `setReviewNotes`)
- Create: `lib/components/ValidatePanel/ValidatePanel.tsx` (+ `.css` if the dock's existing CSS does not cover it)
- Modify: `lib/components/Designer/Designer.tsx` (`DockTab` gains `"check"`, tab with badge, panel)
- Modify: `i18n/en.ts`, `i18n/th.ts`

**Interfaces — Produces (store):**
```ts
dismissReviewNote: (noteId: string) => void   // pushHistory; remove from reviewNotes; add its key to reviewNotesSource.reviewed (create reviewNotesSource {templateName:"", attachedAt:""} if absent)
setReviewNotes: (notes: ReviewNote[], source: ReviewNotesSource) => void  // pushHistory; replace both
```

- [ ] **Step 1:** Store actions as above, following `updateOverlay`'s set/pushHistory shape (one undo step each).
- [ ] **Step 2:** `ValidatePanel`: `useDeferredValue`/300 ms debounce of `report` → `validateReport(report, { parameterNames: host.embedded ? host.parameterNames : undefined })`. Groups Errors / Warnings / Converter notes; each row: target label (element `name`, band type label, or "Report"), `where`, localised message (`t.check.<code>(detail)`), notes show `original` in a collapsed `<details>`. Element row click → find its page (`report.pages`) → `switchPage` if not active → `selectElement(id)`. Band/report rows: not clickable. Note whose target is missing (or name mismatch, see Task 5) → "element ถูกลบแล้ว" suffix. "ตรวจแล้ว" button per note → `dismissReviewNote`. Empty → "ไม่พบปัญหา".
- [ ] **Step 3:** Dock tab `{ id: "check", label: t.check.tab, icon: <an existing IconName that fits> }` with a count badge (errors + warnings + notes; hidden at 0). The badge must compute even when the tab is not open — lift the debounced `validateReport` into `Designer.tsx` (or a small hook) and pass results to the panel.
- [ ] **Step 4:** i18n `check` block: `tab`, `errors`, `warnings`, `notes`, `report`, `deleted`, `reviewed`, `empty`, one function per `ProblemCode`, plus the Task 5 strings (`attach`, `attachTitle`, `attachConfirm`, `attachFailed`, `attachDone(n)`).
- [ ] **Step 5:** Manual (dev server `bun run dev:dev`, Thai UI): a converted template shows its notes; type `=Sum({x}` in a text → error row within ~1 s; click → element selected; Reviewed → row gone, Ctrl+Z brings it back, save + reopen keeps it gone.
- [ ] **Step 6:** typecheck, eslint, commit `feat(report-designer): Check panel — expression problems and converter notes`.

### Task 5: Attach notes from the FRX source

**Files:**
- Create: `utils/attachReviewNotes.ts`
- Modify: `lib/host.tsx` (`HostConfig.loadFrxSourceOptions?`, `loadFrxSource?`)
- Modify: `lib/CarmenReportDesigner.tsx` (props → host)
- Modify: `src/pages/reportTemplates/CarmenReportDesignerOverlay.tsx` (props pass-through)
- Modify: `src/pages/ReportTemplateEdit.tsx` (implement both loaders)
- Modify: `lib/components/ValidatePanel/ValidatePanel.tsx` (button + picker dialog)

**Interfaces — Produces:**
```ts
// lib/host.tsx
loadFrxSourceOptions?: () => Promise<{ id: string; name: string }[]>;
loadFrxSource?: (id: string) => Promise<{ name: string; content: string; dialog?: string } | null>;
// utils/attachReviewNotes.ts
export function attachReviewNotes(report: Report, frx: { name: string; content: string; dialog?: string }, nowIso: string): { notes: ReviewNote[]; source: ReviewNotesSource }
```

- [ ] **Step 1:** `attachReviewNotes`: `convertFrxCore(frx.content, { name: frx.name, dialogXml: frx.dialog })` → `notesFromIssues`; for each note with a target: element target kept only if `report.elements[id]` exists **and** its `name === target.name`; band target kept if a band with that id exists on any page; otherwise drop `target.id` but keep the note with `target.name` so the panel can say "deleted". Drop notes whose `reviewNoteKey` is in `report.reviewNotesSource?.reviewed`. Return `source = { templateName: frx.name, attachedAt: nowIso, reviewed: <existing reviewed> }`. Converter throws (`FrxConvertError`) → let it throw; the panel toasts it.
- [ ] **Step 2:** `ReportTemplateEdit`: `loadFrxSourceOptions` = copy of `loadSubreportOptions` with `template_format: 'fastreport'`; `loadFrxSource(id)` = `getById` → `{ name, content, dialog }`. Pass through Overlay → `CarmenReportDesigner` → `HostConfig`.
- [ ] **Step 3:** Panel: the Converter-notes header shows "แนบรายการจากต้นฉบับ FRX" only when both loaders exist. Click → dialog with a searchable select of options, **pre-selected** with the option whose name equals the current report name minus a trailing ` v2` (trimmed, case-insensitive); OK → `loadFrxSource` → `attachReviewNotes(report, src, new Date().toISOString())` → if the report already has notes, `ConfirmDialog` first → `setReviewNotes` → toast `attachDone(n)`. Errors → toast `attachFailed` with the message.
- [ ] **Step 4:** Probe `$S/probe-attach.ts`: take a converted report, (a) rename one element, (b) delete one, (c) dismiss two notes via the same logic as `dismissReviewNote`; run `attachReviewNotes` with the original FRX → renamed + deleted show no `target.id`; the two dismissed do not return; count = original − 2.
- [ ] **Step 5:** Manual: open an already-converted template on DEV data (or one converted locally before Task 1), Attach → notes appear; tick one; Attach again (confirm) → the ticked one stays gone.
- [ ] **Step 6:** typecheck, eslint, commit `feat(report-designer): attach converter notes from the FRX source`.

### Task 6: Docs

**Files:**
- Modify: `docs/report-designer/fastreport-gap-matrix.md` (row "Validate report (Messages panel)" → ✅ with file refs; #4 → "Validate เสร็จ; expression editor (function list) ยังเปิด"; adjust the "what is missing" list and recommended order; Carmen ✅/🟡/❌ counts in the header)
- Modify: `docs/superpowers/specs/2026-12-03-report-validate-panel-design.md` (note the two-loader deviation)

- [ ] **Step 1:** Edits as listed; keep P numbers stable.
- [ ] **Step 2:** `bun run test`, typecheck, lint; commit `docs: gap matrix — Validate panel done`.

**Ship order:** none required — notes ride in `<Extra>`, which the deployed `report-render` already ignores (proved in Task 1 Step 4). Already-converted templates get notes only via Attach.
