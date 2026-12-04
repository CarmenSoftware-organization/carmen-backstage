# Report Designer — chart bound to report data

> 2026-12-04 · gap matrix P1 #12 · approach A approved by the user 2026-12-04
> Paths are relative to `src/carmenReportDesigner/` unless they start with `src/`, `docs/` or `micro-report/`.

## Intent
A `chart` element stores fixed `categories` and `series[].data` (`types/index.ts` `ChartData`), and
the property panel (`lib/components/PropertyPanel/ChartProperties.tsx`) edits only type, title and
background. So a chart in a v2 report always shows the same sample numbers, both in preview and in the
printed PDF. The goal is that a designer can bind a chart to the report's own rows, so the chart shows the
real data of the run.

## Goals
1. **Binding on `ChartData`** (all optional, so templates that don't use it are unchanged):
   - `categoryField?: string`: the field whose distinct values become the categories, in order of
     first appearance.
   - each series gets `valueField?: string` and `aggregate?: "sum" | "count" | "avg" | "min" | "max"`
     (default `sum`; `count` needs no `valueField`).
   - The chart is **bound** when `categoryField` is set and at least one series has a `valueField` or
     `aggregate: "count"`. Otherwise the fixed `categories`/`data` print as they do today.
2. **The engine fills the data at render time.** In `engine/reportRenderer.ts`, where elements are
   cloned and resolved per band (next to the text and table branches), a bound chart's clone gets
   `categories` and `series[].data` computed from the rows in scope. The scope is the same one `Sum()` uses
   without an explicit scope: `renderContext.groupData` when set, else `renderContext.allData`. So a chart in
   the report header, summary or page band covers the whole report, and a chart in a group footer covers that
   group. Values come from numeric fields; a non-numeric value counts as 0 for sum, min and max. Empty rows →
   no categories, and the chart draws its empty state without throwing (`engine/pdf/chart.ts` already
   guards exceptions; make sure the empty case draws a blank box, not an error).
   Put the computation in a pure helper, `engine/chartData.ts`, with
   `bindChartData(cd: ChartData, rows: Record<string, unknown>[]): ChartData`.
3. **PDF and preview show the bound data.** PDF draws the resolved clone (`engine/pdf/index.ts`
   `drawChart(p, el.chartData, b)`). Preview and Viewer (`lib/components/Elements/ChartContent.tsx`) must draw
   the rendered element's resolved `chartData` in preview mode. In design mode it shows the fixed sample data
   plus a small "bound to <field>" hint.
4. **Designer panel** (`ChartProperties.tsx`):
   - category field input;
   - a series list (add/remove; name, value field, aggregate select), for both the bound and the fixed mode;
   - fixed-mode editing of categories (comma-separated) and each series' numbers, so a chart without
     binding is editable too.
   - TH/EN labels in `i18n/en.ts` / `i18n/th.ts`.
   - Field inputs are plain text, the way other panels' `dataField` inputs are.
5. **XML round-trip.** The new fields save and load through `engine/xml` (`chartData` is always written;
   confirm that nested optional keys serialize and parse, and add mapping where they don't).
6. **Golden fixture.** Add `engine/fixtures/chart-bound.report.json` + `.data.json` with a bound chart in the
   report summary and one in a group footer, plus its golden, so `check:report-engine` covers it. **(my call)**
   A fixture file is not a new test file under the user's no-new-tests rule: it is the input
   `check:report-engine` already runs.

## Non-goals
- Charts on a source other than the rows in scope (other json/dataset sources): later, if needed.
- Sorting categories, top-N, stacked bars, more chart types, FRX `MSChartObject` conversion (0 of 56).
- Excel export of charts (the layout grid skips charts today, and that stays).

## Anti-goals
- An existing template whose chart has no binding prints differently.
- A bound chart that prints the fixed sample numbers on real paper.
- A chart with no rows or non-numeric values that fails the whole print.

## Constraints
- The engine stays DOM-free and ES5-safe. Run `bun run check:report-engine`, `bun run typecheck` and
  `bun run lint`.
- micro-report prints charts through `report-render`. After merge, rebuild and vendor it
  (`bun run build:report-render -- --out ../micro-report/report-render` + `report-render.version`) in a
  micro-report PR, the same way earlier engine changes were vendored. The old engine ignores the new keys
  and prints the fixed data, so there is no breaking deploy order, but server prints show real data only
  after the vendor.
- No new test files (user rule).

## Approaches
- **A. Bind to the rows in scope with category field + per-series aggregate (chosen, user 2026-12-04).**
  Real data, the same scoping as `Sum()`, and backward compatible.
- **B. Only an editor for the fixed numbers.** Faster, but the chart still does not show the report's data.

## Left to the builder
- The exact panel layout and how the design-mode "bound" hint looks.
- Number formatting of the computed values (keep raw numbers; `chart.ts` already formats axis labels).
