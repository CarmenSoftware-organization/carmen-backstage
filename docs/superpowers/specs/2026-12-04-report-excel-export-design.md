# Report Designer — Excel export from the server

> 2026-12-04 · gap matrix #9 remainder ("ส่งออกจาก server ให้ลูกค้า") · approach A approved by the user 2026-12-04
> Repos: carmen-backstage (CLI), micro-report, carmen-turborepo-backend (gateway), carmen-frontend.

## Intent
People who run reports in carmen-frontend (`/report/list`) get a PDF (**Run report**) or a flat CSV from
Export XML (**Export data**). The layout Excel the backstage Viewer/Designer already makes
(`pagesToLayoutGrid` + `addLayoutSheet`) never reaches them. Goal: a **Excel** button in the report dialog
that downloads an .xlsx of the same report, same data and parameters as the PDF, for Carmen-format (v2)
list templates.

## Goals
1. **`report-render --format pdf|xlsx`** (default `pdf`, so every current caller is unchanged). `xlsx`
   paginates exactly like the PDF path (same data, params, subreports, clock, locale) and writes a workbook:
   - sheet 1 = layout grid (`pagesToLayoutGrid` → `addLayoutSheet`), name from the locale dict
     (`excelLayoutSheet`: "Report" / "รายงาน");
   - sheet 2 = flat data table (`pagesToDataTable` → `addDataSheet`, `excelDataSheet`). **(my call)** one
     file with both views instead of two buttons;
   - no raw-data sheets (`addRawDataSheets` reads `ds.data`, which the CLI does not fill), no image fetch,
     no font loading needed. exceljs is bundled into `report-render.mjs`.
2. **micro-report `POST /api/:buCode/report/export-excel`**, body `templateFilterRequest` (same as
   `/report/export`). Builds data and params exactly like `viewDesignerList` (shared helper, not a copy),
   renders with `--format xlsx`, answers the bytes directly (no micro-file upload, no history row — like
   CSV). Headers: `Content-Disposition` `<slug>_<yyyyMMdd_HHmmss ICT>.xlsx`, `X-Row-Count`, content type
   `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.
   - Not a Carmen-format template, or not `template_type = list` → 400 `ErrExcelNotSupported`.
   - **(my call)** gated by `allow_run` (`RunAllowed`), not `allow_export`: it is the report itself in
     another format; `allow_export` stays the Export-XML switch. Disabled → existing
     `TemplateUnavailableError{Reason: run_disabled}`.
   - Renderer output checked for the zip signature `PK\x03\x04` (as PDF output is checked for `%PDF-`).
   - Template list (`GET .../templates`) gets `has_excel` = designer && list && RunAllowed.
3. **Gateway `POST /api/:bu_code/report/export-excel`** proxies bytes like `exportCsv` (shared private
   fetch helper), exposes `Content-Disposition, X-Row-Count`. Register it wherever the gateway's API
   catalog / audit gates require.
4. **Frontend:** `ReportTemplate.has_excel?` → `Report._hasExcel`; an **Excel** button in
   `report-param-dialog.tsx` beside Export data, shown when `_hasExcel`; downloads with the header file
   name, falling back to `<report name>.xlsx`. TH/EN labels. Same in-flight guard and error mapping as
   Export data.

## Non-goals
- Excel for FastReport (.frx) templates — would need FastReport to render.
- Excel for form/document prints (`ViewReportWithExternalData`).
- Scheduled/queued Excel, history entries, storing the file on micro-file.
- Pixel-exact Excel: layout grid is the existing Viewer quality, unchanged here.

## Anti-goals
- An Excel whose numbers or rows differ from the PDF for the same filters (must share the data path).
- Breaking any current PDF caller of `report-render` (default stays pdf, same args).

## Constraints
- Engine and CLI stay DOM-free; run `bun run check:report-engine` and rebuild/vendor
  `report-render` (`bun run build:report-render -- --out ../micro-report/report-render` + bump
  `report-render.version`).
- Deploy order: micro-report (with the new vendored CLI) → gateway → frontend. Backstage itself ships
  nothing user-visible for this (CLI source only).
- Render timeout stays the CLI renderer's (60 s default); large reports that time out for PDF time out
  for Excel too.

## Approaches
- **A. CLI `--format xlsx` + micro-report endpoint + gateway + frontend button (chosen, user 2026-12-04).**
  Excel looks like the printed report; reuses the Viewer's builders. Cost: 4 repos, v2 list only.
- **B. Go writes .xlsx from Export XML (excelize).** Works for FRX too, but only a flat table, only for
  templates with Export XML, and a new Go dependency.

## Left to the builder
- How the CLI writes the workbook (`wb.xlsx.writeBuffer()` → `writeFileSync`), and whether `-o` keeps its
  name or the usage text says `<out.pdf|out.xlsx>`.
- The shape of the shared micro-report helper extracted from `viewDesignerList`.
- Whether the frontend export hook is generalised by path or a second hook is added.
