# Report Excel (layout / data only) + CSV Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Designer/Viewer page-dump Excel with an Excel that follows the report layout, an Excel of the data table only, and a CSV.

**Architecture:** Pure, DOM-free builders in `utils/exportGrid.ts` turn paginated `RenderedPage[]` into plain models (a layout grid, a data table) and CSV text. A thin exceljs writer in `lib/export/writeWorkbook.ts` turns a model into a workbook. `useFileActions` exposes three handlers wired into the Ribbon File menu, the Ribbon export group and the Viewer toolbar.

**Tech Stack:** React 19 + TypeScript, exceljs (already a dependency, lazily imported), Bun scripts.

**Spec:** `docs/superpowers/specs/2026-12-03-report-excel-layout-csv-design.md`

## Global Constraints
- Paths are relative to `src/carmenReportDesigner/` unless they start with `scripts/` or `docs/`.
- `utils/exportGrid.ts` is DOM-free and ES5-safe: backstage compiles for ES5 without downlevelIteration — do not `for…of` over strings, Sets, Maps or typed arrays (index loops / `forEach` / `Array.from` are fine). No exceljs import in `utils/`.
- **No new `*.test.ts` files and no TDD steps** (user standing rule). Verification = `bun run typecheck`, `bun run lint`, `bun run test` (existing suites green), `bun run check:report-engine` (unchanged: 28 fixtures, 0 failed), plus the scratch probe in Task 1.
- PDF, preview and pagination output must not change.
- Thai and English UI strings both required. Never `alert`/`window.confirm`; errors via `toast.error`.
- Commit per task on branch `feature/report-excel-layout-csv` (already checked out). Do not push.

## Review Focus
1. Layout mode drops no printed text: every non-empty rendered text element on every page (minus de-duplicated page headers/footers/repeated group headers) appears in exactly one cell.
2. Overlapping/abutting elements in one band: two texts whose x-ranges overlap must not be merged into the same cell or overwrite each other — the later one goes to its own row in that band.
3. Number recovery is strict: `"1,234.50"` → 1234.5 `#,##0.00`; `"(12.00)"` → -12; `"15%"` → 0.15 `0%`; but `"2566"`-style codes inside text like `"PO-0012"`, dates `"03/12/2566"`, and `"12 ชิ้น"` stay text. Leading-zero strings like `"0012"` stay text.
4. CSV opens in Excel with Thai intact (BOM), commas/quotes/newlines inside values quoted per RFC 4180, CRLF line ends.
5. Data-only header matching: a column with no header text above it falls back to the element's `dataField`, then its `name`; a report with no data band exports a header-only sheet/CSV, not a crash.

---

### Task 1: Pure builders `utils/exportGrid.ts`

**Files:**
- Create: `utils/exportGrid.ts`
- Create (scratch, not committed): a probe script in the session scratchpad

**Interfaces — Produces:**
```ts
import type { RenderedPage } from "../engine/reportRenderer";
import type { Borders, HorizontalAlign, VerticalAlign } from "../types";

export interface GridCellStyle {
  bold?: boolean; italic?: boolean; underline?: boolean;
  fontSize?: number;          // pt
  color?: string;             // "#rrggbb"
  fill?: string;              // background "#rrggbb"
  hAlign?: HorizontalAlign; vAlign?: VerticalAlign;
  wrap?: boolean;
  borders?: Borders;
}
export interface GridCell {
  row: number; col: number;   // 0-based
  rowSpan: number; colSpan: number;
  value: string | number;
  numFmt?: string;            // set only when value is a number
  style: GridCellStyle;
}
export interface LayoutGrid { columnWidths: number[]; rowHeights: number[]; cells: GridCell[] } // px
export type DataRowKind = "data" | "group" | "footer";
export interface DataTableRow { kind: DataRowKind; values: (string | number | null)[]; numFmts: (string | undefined)[] }
export interface DataTable { header: string[]; rows: DataTableRow[] }

export function parseNumericText(text: string): { value: number; numFmt: string } | null;
export function pagesToLayoutGrid(pages: RenderedPage[]): LayoutGrid;
export function pagesToDataTable(pages: RenderedPage[]): DataTable;
/** Data rows only; UTF-8 BOM + CRLF + RFC 4180 quoting; numbers printed without thousand separators. */
export function dataTableToCsv(table: DataTable): string;
```

- [ ] **Step 1: `parseNumericText`.** Trim; accept only `^-?\d{1,3}(,\d{3})*(\.\d+)?$`, `^-?\d+(\.\d+)?$`, the same wrapped in `( … )` (negative), and either with a trailing `%` (value / 100). Reject a leading `0` followed by digits (`"0012"`). numFmt: grouping → `#,##0`, else `0`; decimals → `.` + that many `0`; `%` → append `%`; parenthesised → `<fmt>;(<fmt>)`.
- [ ] **Step 2: Band walk shared by both builders.** Iterate `pages[p].bands` in order; element page-x = `(band.x ?? 0) + el.x`. Skip: `pageHeader` bands on pages after the first; `pageFooter` bands on all pages but the last; a `groupHeader` with `repeatOnEveryPage` whose `bandId + "|" + (groupKey ?? "")` was already emitted; elements with `visible === false`. Text = `TextElement.content` (already the printed string after rendering). Table elements: each cell is its own item positioned by summing column widths / row heights; skip cells with `rowSpan <= 0 || colSpan <= 0`. Charts: layout mode only, as today's category/series rows placed at the chart's x. Images, lines, shapes, barcodes: skipped (barcode/QR value as text at its x in layout mode).
- [ ] **Step 3: `pagesToLayoutGrid`.** Column edges = sorted unique left/right page-x of every emitted item, merging edges closer than 2 px; `columnWidths` = gaps. Each band becomes one or more grid rows: sort the band's items by y; start a new row when an item's x-range overlaps an item already in the current row (Review Focus 2); row height = band height split evenly over its rows (min 1 px). Cell `col` = edge index of item left, `colSpan` = edges covered. Style from `font` (`bold`, `italic`, `underline`, `size`, `color`), `backgroundColor` (omit `"transparent"`/empty), `horizontalAlign`, `verticalAlign`, `wordWrap`, `borders`. Numeric text via `parseNumericText`. Skip empty strings.
- [ ] **Step 4: `pagesToDataTable`.** Columns = text items of the first rendered `data` band, sorted by x (none → `{ header: [], rows: [] }`). Header for column c = text of an element in the nearest band above that first data band on its page (walking upward, `data` bands excluded) whose x-range overlaps column c by ≥ 50 % of the column width; else `dataField`, else `name`. Every `data` band → `kind: "data"` row, value per column from the text item whose x-range overlaps the column most. `groupHeader` (non-repeat copies) → `kind: "group"`, values[0] = its texts joined with `" "`, rest null. `groupFooter` / `reportFooter` → `kind: "footer"`, each text placed under the column it overlaps most (unplaced texts joined into values[0] when that cell is empty). Numbers via `parseNumericText` with `numFmts`.
- [ ] **Step 5: `dataTableToCsv`.** `"﻿"` + header line + `kind === "data"` rows; quote a value when it contains `,` `"` CR or LF (double inner quotes); numbers via `String(n)`; null → empty; lines joined with `"\r\n"`.
- [ ] **Step 6: Probe.** In the scratchpad, write a bun script that converts `Credit_Note_Detail_Report`, `Stock_Card_Detailed_Report` and `Purchase_Order_Document` from `/Users/samutpra/GitHub/carmensoftware-organize/reports-backup/report-templates/dev/<name>.content.xml` with `convertFrx(frx, { name })` (`convert/frx`), fills each data source with ~40 synthetic rows (numbers in qty/amount/price/total-like fields, every 3rd zero), paginates with `renderReportPaginated` (`engine/reportRenderer`), and prints for each: layout columns/rows/cells, data-only header + first 3 rows, first 3 CSV lines. Expected: no throw; layout cell count ≥ count of non-empty texts after de-duplication; numeric amounts appear as numbers.
- [ ] **Step 7: Verify + commit.** `bun run typecheck`, `bun run lint` clean. Commit `feat(report-designer): layout grid, data table and CSV builders for export`.

### Task 2: Workbook writer + three export actions in Designer and Viewer

**Files:**
- Create: `lib/export/writeWorkbook.ts`
- Modify: `lib/components/Ribbon/useFileActions.ts` (replace `handleExportExcel`), `lib/components/Ribbon/Ribbon.tsx` (File menu entry ~:112, export group ~:362), `lib/CarmenReportViewer.tsx` (toolbar ~:57), `i18n/en.ts`, `i18n/th.ts`

**Interfaces — Consumes:** Task 1 exports. **Produces:**
```ts
// lib/export/writeWorkbook.ts — callers pass the lazily imported exceljs default export
export function addLayoutSheet(wb: ExcelJSWorkbook, name: string, grid: LayoutGrid): void;
export function addDataSheet(wb: ExcelJSWorkbook, name: string, table: DataTable): void;
export function addRawDataSheets(wb: ExcelJSWorkbook, report: Report, usedNames: Set<string>): void; // today's per-source sheets, moved here
// useFileActions return value: handleExportExcelLayout, handleExportExcelData, handleExportCsv (handleExportExcel removed)
```

- [ ] **Step 1: `writeWorkbook.ts`.** Layout sheet: column widths px → Excel width (`px / 7`), row heights px → points (`px * 0.75`); `mergeCells` for spans > 1; font (size pt, bold, italic, underline, `argb` from `#rrggbb`), fill (solid), alignment (`horizontal`, `vertical` with `middle`→`middle`, `wrapText`), borders (`thin` for width ≤ 1, `medium` otherwise; dashed/dotted mapped), `numFmt`. Data sheet: bold header row, frozen first row, group rows merged across all columns and bold, footer rows bold, numFmts applied, column widths from header/value length (cap 50). Sheet-name sanitising and de-dup as today's `addSheet` (31 chars, `\/?*[]:` stripped, ` (n)` suffix).
- [ ] **Step 2: Handlers.** Each paginates with `paginateDetached(report, { hostData, locale, loadSubreport })` as today. Layout: one layout sheet (`t.menu.excelLayoutSheet`) + raw-data sheets → `<base>.xlsx`. Data only: one data sheet (`t.menu.excelDataSheet`) + raw-data sheets → `<base>-data.xlsx`. CSV: `dataTableToCsv` → Blob `text/csv;charset=utf-8` → `<base>.csv`. Errors: `devLog` + `toast.error` (`t.menu.excelFailed` / new `t.menu.csvFailed`). Remove the old page-dump code and now-unused i18n keys (`excelCategory` stays if the chart rows in Task 1 use a label — they don't; remove `excelPage`, `excelBarcode`, `excelQRCode`, `excelCategory` only if no other reference remains).
- [ ] **Step 3: Wire UI.** Ribbon File menu: three entries replacing `Export Excel` — `Export Excel (layout)`, `Export Excel (data only)`, `Export CSV` (TH: `ส่งออก Excel (ตาม layout)`, `ส่งออก Excel (เฉพาะข้อมูล)`, `ส่งออก CSV`). Ribbon export group: replace the single Excel big button with three buttons (labels `Excel`, `Excel ข้อมูล`/`Excel data`, `CSV`). Viewer toolbar: replace the Excel button with three buttons using the same labels.
- [ ] **Step 4: Verify + commit.** `bun run typecheck`, `bun run lint`, `bun run test` green; `bun run check:report-engine` → `28 fixtures, 0 failed`. Commit `feat(report-designer): Excel by layout, Excel data only and CSV export`.

### Task 3: Docs

**Files:** Modify `docs/report-designer/fastreport-gap-matrix.md`

- [ ] **Step 1:** §2.7 "Excel (XLSX) ตรงตาม layout" → ✅ with pointer `R/utils/exportGrid.ts`, `R/lib/export/writeWorkbook.ts` and a note "Designer/Viewer only; server/CLI still PDF"; "CSV" → ✅ same note. Roadmap row #9 → **เสร็จ (ฝั่ง backstage)**, server export left open. Recompute the §1 counts from the tables and append a round note. "ลำดับที่แนะนำตอนนี้" → starts at "หลาย data band".
- [ ] **Step 2: Commit** `docs: gap matrix — Excel by layout, data only, CSV`.
