# Report Chart Bound to Data — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A chart element can be bound to the report's rows (category field + per-series value field and aggregate), and it prints and previews the real data.

**Architecture:** A pure helper `engine/chartData.ts` computes categories and series from the rows in scope (`groupData ?? allData`, the same scope as `Sum()`). The renderer applies it to each bound chart's clone, so PDF, preview and the micro-report CLI all draw the resolved data. The designer panel edits the binding and the fixed data.

**Tech Stack:** TypeScript (engine, ES5-safe, DOM-free), React (designer), Bun scripts; Go repo micro-report only for vendoring.

**Spec:** `docs/superpowers/specs/2026-12-04-report-chart-data-design.md`

## Global Constraints
- **No new test files** (user CLAUDE.md). Engine fixtures + goldens under `src/carmenReportDesigner/engine/fixtures/` are allowed (spec Goal 6).
- All new `ChartData` fields optional; an unbound chart prints exactly as before (existing `chart` golden unchanged).
- Aggregates: `"sum" | "count" | "avg" | "min" | "max"`, default `sum`; non-numeric → 0 for sum/min/max; categories in order of first appearance.
- Bound = `categoryField` set AND ≥1 series with `valueField` or `aggregate: "count"`.
- Engine DOM-free / ES5-safe; run `bun run check:report-engine`, `bun run typecheck`, `bun run lint` before each commit.
- Branch `feature/report-chart-data` (backstage, exists). micro-report work on its own branch `chore/report-render-chart-data`. No push/merge inside the plan.

## Review Focus
1. Chart in a group footer: must use only that group's rows (groupData), not the whole report.
2. Zero rows or a category field missing in every row: PDF draws an empty chart box, the print does not fail, the preview does not throw.
3. Series with `aggregate: "count"` and no `valueField`; series with `valueField` naming a text column.
4. Old template XML (no new keys) round-trips byte-for-byte the same through parse → serialize.
5. Preview/Viewer shows the bound data (not the sample) in preview mode; design mode still shows sample + hint.

---

### Task 1: Engine binding + fixture

**Files:**
- Modify: `src/carmenReportDesigner/types/index.ts` (`ChartData`)
- Create: `src/carmenReportDesigner/engine/chartData.ts`
- Modify: `src/carmenReportDesigner/engine/reportRenderer.ts` (element resolution loop, ~line 1540, beside the `text`/`table` branches)
- Modify if needed: `src/carmenReportDesigner/engine/pdf/chart.ts` (empty data draws a blank box), `src/carmenReportDesigner/engine/xml/*` (nested optional keys)
- Create: `src/carmenReportDesigner/engine/fixtures/chart-bound.report.json`, `chart-bound.data.json`, `golden/chart-bound.json`

**Interfaces:**
- Produces:
  - `export type ChartAggregate = "sum" | "count" | "avg" | "min" | "max";`
  - `ChartData` adds `categoryField?: string`; series type becomes `{ name: string; data: number[]; valueField?: string; aggregate?: ChartAggregate }`.
  - `export function isChartBound(cd: ChartData): boolean`
  - `export function bindChartData(cd: ChartData, rows: Record<string, unknown>[]): ChartData` — returns a new object; unbound input returned unchanged; series without `valueField` and not `count` get all-zero data.

- [ ] **Step 1:** Types + `engine/chartData.ts` per Interfaces and Global Constraints (avg of no numeric values → 0; min/max over the category's rows).
- [ ] **Step 2:** In the renderer's per-band element loop, for `el.type === "chart"` with `isChartBound`, set `el.chartData = bindChartData(el.chartData, renderContext?.groupData ?? renderContext?.allData ?? [])`. Find where `RenderContext.groupData` is set for group footers and confirm the chart branch sees it.
- [ ] **Step 3:** Make sure `drawChart` with `categories: []` draws an empty box without throwing/logging an error path that fails the print (check `engine/pdf/chart.ts` guards).
- [ ] **Step 4:** XML: save a bound chart through `engine/xml` serialize → parse and confirm `categoryField`, `valueField`, `aggregate` survive; fix mapping if not. Confirm an existing fixture's XML (e.g. `chart.report.json` → XML) is unchanged by your edit.
- [ ] **Step 5:** Fixture `chart-bound`: grouped data (≥2 groups, a text column, a numeric column, one row with a non-numeric value), a bound bar chart in report summary (sum), a bound chart in a group footer (count + avg). Generate with `bun run check:report-engine --update chart-bound`, then open `golden/chart-bound.json` and check by hand that the group-footer chart's numbers equal that group's rows only. Write those numbers in the report.
- [ ] **Step 6:** `bun run check:report-engine && bun run typecheck && bun run lint` (all fixtures, existing `chart` golden unchanged).
- [ ] **Step 7: Commit** `feat(report-engine): bind chart categories and series to report rows`

### Task 2: Designer panel, preview, docs

**Files:**
- Modify: `src/carmenReportDesigner/lib/components/PropertyPanel/ChartProperties.tsx`
- Modify: `src/carmenReportDesigner/lib/components/Elements/ChartContent.tsx`
- Modify: `src/carmenReportDesigner/i18n/en.ts`, `src/carmenReportDesigner/i18n/th.ts`
- Modify: `docs/report-designer/fastreport-gap-matrix.md` (§2 Element chart row, §2.5 Excel/CSV/CLI rows, §3 #9 and #12)

**Interfaces:**
- Consumes: Task 1's `ChartData` fields, `ChartAggregate`, `isChartBound`.

- [ ] **Step 1:** Panel: category field input; series list (name, value field, aggregate select with the 5 values, add/remove; at least one series kept); fixed-data editors — categories as comma-separated text, each series' numbers as comma-separated text (invalid number → 0). All edits go through the existing `setChart`/`onUpdate` so undo works.
- [ ] **Step 2:** `ChartContent`: find how preview/Viewer pass rendered elements (they should already receive the renderer's clone — verify); in design mode with `isChartBound`, draw the sample data plus a small caption `bound: <categoryField>` (i18n). Don't throw on empty categories.
- [ ] **Step 3:** i18n keys for every new label, TH and EN.
- [ ] **Step 4:** Gap matrix: #12 → **เสร็จ** (what was built, what's not: other sources, stacked, FRX chart); #9 → **เสร็จ** (server Excel: micro-report #124, gateway #1150, frontend #797, CLI `--format xlsx` #560); §2.5 rows for Excel/CSV/Node CLI no longer say "server/CLI ยังส่งออกได้แค่ PDF"; the "ลำดับที่แนะนำ" line no longer recommends Excel from server.
- [ ] **Step 5:** `bun run typecheck && bun run lint && bun run check:report-engine`.
- [ ] **Step 6: Commit** `feat(report-designer): edit chart data binding and fixed data`

### Task 3: Vendor report-render into micro-report

**Repo:** `../micro-report`, new branch `chore/report-render-chart-data` from up-to-date `origin/main`.

- [ ] **Step 1:** From carmen-backstage at Task 2's HEAD: `bun run build:report-render -- --out ../micro-report/report-render`.
- [ ] **Step 2:** `report-render.version`: `REPORT_RENDER_SOURCE=carmen-backstage@<backstage HEAD short sha>`, `REPORT_RENDER_SHA256=<report-render/report-render.sha256>`.
- [ ] **Step 3:** Smoke: run `report-render/report-render.mjs` on the `chart-bound` fixture → `%PDF-`; `--format xlsx` still → `PK`. `go build ./...`.
- [ ] **Step 4: Commit** `chore(report-render): vendor carmen-backstage@<sha> (chart data binding)`
