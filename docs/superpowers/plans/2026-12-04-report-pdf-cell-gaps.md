# Report PDF Cell Gaps Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** PDF and preview honour a table cell's `verticalAlign`, `borders` and `wordWrap`, and conditional formats can set and apply `borders`.

**Architecture:** All in `src/carmenReportDesigner` (R below). The PDF table writer reuses the text-element primitives (`drawText` `v`/`wrap`, `drawBorders`); the preview cell (`TableContent` preview mode) is changed to match the PDF; `applyConditionalFormatting` merges `cf.borders`; the conditional-format panel gets a border row per edge.

**Tech Stack:** TypeScript, React, jsPDF (engine is DOM-free, ES5 target — no `for…of` over strings/Sets/Maps).

**Spec:** `docs/superpowers/specs/2026-12-04-report-pdf-cell-gaps-design.md`

## Global Constraints

- User preference: **no new `*.test.ts(x)` files** and skip "write failing test" steps. Verification = `bun run typecheck`, `bun run lint`, `bun run check:report-engine`, plus a manual PDF render.
- `wordWrap` undefined = wrap, everywhere (`cell.wordWrap !== false`).
- Existing goldens must not change; only the new fixture's golden is written (`--update cell-style`).
- Engine code stays DOM-free (micro-report runs it via `report-render`).
- i18n strings go through `useT()`; add keys to both EN and TH catalogs where the panel's other `t.props.*` keys live.

## Review Focus

- Cell with `verticalAlign: "bottom"` and 3 wrapped lines: block sits on the bottom padding, no line above the cell top.
- `wordWrap: false` with text wider than the cell: one line, not clipped, overflows (same as text elements).
- Merged cell (`colSpan` 2) with borders: borders drawn round the merged box, not per covered column.
- Conditional format setting only `bottom` border on an element that has its own `top`: both edges print.
- Conditional format with borders on a **table** element: whole-element borders apply (cells untouched).

---

### Task 1: PDF table cell — verticalAlign, borders, wordWrap

**Files:**
- Modify: `R/engine/pdf/table.ts:77-101` (`drawTable`)
- Modify: `R/engine/reportRenderer.ts` table auto-grow block (~line 1563-1585) — no change expected; confirm it already reads `cell.wordWrap !== false`.

**Interfaces:**
- Consumes: `drawBorders(pdf, b: BoxPx, borders: Borders | undefined)` from `./shapes`; `drawText(..., tb: TextBox)` with `v?: "top"|"middle"|"bottom"`, `wrap?: boolean` from `./text`.

- [ ] **Step 1:** In `drawTable`, after the grid/diagonal draw, call `drawBorders(p.pdf, b, cell.borders)` (over the grid).
- [ ] **Step 2:** Pass `v: cell.verticalAlign === "top" || cell.verticalAlign === "bottom" ? cell.verticalAlign : "middle"` and `wrap: cell.wordWrap !== false` to `drawText`; keep `baseline` (ignored when `v` is set). Same mapping as the text element at `R/engine/pdf/index.ts:171-176`.
- [ ] **Step 3:** `bun run typecheck && bun run check:report-engine` — expect all goldens PASS (goldens are pagination; drawing is not in them).
- [ ] **Step 4:** Commit `feat(report-engine): table cells print verticalAlign, borders and wordWrap`.

### Task 2: Preview + design canvas + editor defaults agree with PDF

**Files:**
- Modify: `R/lib/components/Elements/TableContent.tsx` — `previewTextStyle` (~line 94-113) and `cellStyle` (~line 145-163)
- Modify: `R/lib/components/PropertyPanel/CellProperties.tsx:150`
- Modify: `R/lib/components/TableEditor/TableEditor.tsx:39`

- [ ] **Step 1:** `previewTextStyle`: place the text block by `cell.verticalAlign` like `drawText` does — top: `top = padTop`; bottom: `bottom = padBottom`; middle (default): block centred (`top: 50%`, `transform: translateY(-50%)`). Line height stays 1.15. When `wordWrap === false` use `whiteSpace: "pre"`, else `"pre-wrap"` + `wordBreak: "break-word"`. Update the doc comment (it currently says verticalAlign is not used).
- [ ] **Step 2:** `cellStyle`: wrap when `cell.wordWrap !== false` (design mode too); `previewMode` no longer forces wrap. Borders already come from `bordersToCSS`.
- [ ] **Step 3:** `CellProperties`: switch reads `cell.wordWrap !== false`.
- [ ] **Step 4:** `TableEditor.freshCellStyle`: `wordWrap: true` (spec "My calls": 0 DEV designer templates contain a table).
- [ ] **Step 5:** `bun run typecheck && bun run lint`; commit `fix(report-designer): table cell preview and panel match the PDF`.

### Task 3: Conditional format borders (engine + panel + golden)

**Files:**
- Modify: `R/engine/reportRenderer.ts` `applyConditionalFormatting` (~line 1232-1272) and its doc comment
- Modify: `R/lib/components/PropertyPanel/ElementProperties.tsx` (~line 98-122)
- Modify: i18n catalogs (EN + TH) only if a new label is needed — reuse `t.props.border` and side labels used by `TextProperties.tsx:113-120` first
- Create: `R/engine/fixtures/cell-style.report.json`, `R/engine/fixtures/cell-style.data.json`, `R/engine/fixtures/golden/cell-style.json` (generated)

**Interfaces:**
- Produces: `applyConditionalFormatting` result carries `borders` = element's `borders` with each edge present in a matching `cf.borders` replaced (later formats win per edge).

- [ ] **Step 1:** In `applyConditionalFormatting`, when `cf.borders` has any edge, `out.borders = { ...(out.borders ?? {}), ...definedEdgesOf(cf.borders) }` (skip `undefined` edges so they do not erase the element's own).
- [ ] **Step 2:** Panel: under each format's font-colour row, one `PropRow` per side (`top`/`right`/`bottom`/`left`) with `<BorderEdit borderStyle={cf.borders?.[side]?.style} color={cf.borders?.[side]?.color} …/>`; choosing a style writes `{ style, width: 1, color: existing ?? "#000000" }` via `patchFormat`; choosing `"none"` removes that edge from `cf.borders`. Copy the side-label approach from `TextProperties.tsx:113-120`.
- [ ] **Step 3:** Fixture `cell-style`: one data band; a text element `{amount}` with own `borders.top` solid and a conditional format `{amount} > 100` setting `borders.bottom` dashed `#ff0000`; a table element (2 cols × 2 rows, one cell `colSpan: 2`) with cells using `verticalAlign` top/bottom, `wordWrap: false` on a long-text cell, and per-cell borders. Data: 3 rows with amount 50, 150, 200. Copy the shape of `conditional.report.json` / `table.report.json`.
- [ ] **Step 4:** `bun run check:report-engine --update cell-style`, then open `golden/cell-style.json` and confirm rows with amount > 100 carry both `borders.top` and `borders.bottom`, the 50 row only `top`. Then `bun run check:report-engine` — all PASS (incl. XML round-trip of the new fixture).
- [ ] **Step 5:** `bun run typecheck && bun run lint`; commit `feat(report-designer): conditional formats set borders`.

### Task 4: Manual PDF check, docs, vendor note

**Files:**
- Modify: `docs/report-designer/fastreport-gap-matrix.md` — row 2.1 Table, row Conditional highlight (remove "`borders` ยังไม่วาด"), B1 row, "ช่องว่างเล็กที่เหลือ" line, P1 #18 → **เสร็จ** (subreport level 2 → P2 list).

- [ ] **Step 1:** Render: `bun src/carmenReportDesigner/cli/report-render.ts src/carmenReportDesigner/engine/fixtures/cell-style.report.json src/carmenReportDesigner/engine/fixtures/cell-style.data.json -o <scratchpad>/cell-style.pdf` (add `--fonts public/report-designer/fonts` if the CLI needs it). Convert page 1 to PNG and look at it: Review Focus items 1-4 visible.
- [ ] **Step 2:** Update the gap matrix; recount the summary ✅/🟡/❌ only if a row's symbol changes.
- [ ] **Step 3:** Commit `docs: gap matrix #18 done`. micro-report vendor (`bun run build:report-render -- --out ../micro-report/report-render` + `report-render.version`) is a separate PR after merge — list it in the PR body, do not do it on this branch.
