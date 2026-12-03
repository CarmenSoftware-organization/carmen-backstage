# Report Designer — Excel by layout, Excel data-only, CSV

> 2026-12-03 · gap matrix §2.7 "Excel (XLSX) ตรงตาม layout" + "CSV", roadmap #9
> Paths are relative to `src/carmenReportDesigner/` unless they start with `src/` or `docs/`.

## Intent
Our team checks FRX-converted templates in backstage. Today the Excel button
(`lib/components/Ribbon/useFileActions.ts:159-232`) writes one sheet per page with one text per row —
no columns, no number values, nothing to compare with the PDF. There is no CSV. Goal: an Excel file
that looks like the report, an Excel file that is just the table, and a CSV.

**Who:** our own team in backstage (Designer and Viewer). Not customers; micro-report and the
`report-render` CLI stay PDF-only.

## Goals
- **Excel — layout (WYSIWYG):** one sheet, the whole report continuous.
  - Column edges = the union of every rendered text/table/image element's left and right x (px),
    snapped to 2 px so near-equal edges merge; column widths from px.
  - Each rendered band → one row (height from the band; a band whose elements sit on clearly
    different lines may take several rows — builder's call). An element spanning several columns is
    a merged cell.
  - Page header printed once at the top, page footer once at the bottom; column-header-type bands
    that repeat per page appear once. Report title/summary, group headers/footers, data rows as rendered.
  - Cell style: bold, italic, font size, horizontal/vertical alignment, wrap, text colour, background
    fill, borders where the element has them.
  - Numbers: a text whose rendered string is a number (thousand separators, decimals, leading `-` or
    `(…)` negatives, trailing `%`) is written as a number with a matching Excel numFmt
    (`#,##0.00`, `0`, `0.0%`, …). Dates and everything else stay text exactly as printed.
  - Then the existing raw-data sheet per data source (unchanged).
- **Excel — data only:** one sheet.
  - Columns = the data band's text elements, left to right; header row = the column-header text
    above each column (matched by x overlap), else the field name.
  - One row per data row; group headers as a single merged row; group/report footers as rows with
    each value under the column its x overlaps most. No page header/footer, no images.
  - Same number recovery as above. Then the raw-data sheets.
- **CSV:** data rows only (no group/total rows), same columns and header as data-only;
  UTF-8 with BOM, CRLF, RFC 4180 quoting, values as printed (numbers without thousand separators).
- **Where:** Designer File menu and Ribbon export group, and Viewer toolbar: "Excel (layout)",
  "Excel (data only)", "CSV". TH/EN labels.

## Non-goals
- Server/customer export (micro-report, CLI). Charts as Excel charts (charts keep today's series
  table in layout mode, skipped in data-only). Images in CSV. Several data bands (engine renders one).

## Anti-goals
- A layout sheet that drops text present in the PDF.
- Changing PDF, preview or pagination output.

## Approaches (user picked (ค), 2026-12-03)
- (ก) layout only — faithful, poor for calculating.
- (ข) data only — easy to calculate, loses report look.
- **(ค) ✔ both, chosen at export time** + CSV — ~2× the work of one mode.

## Decided
- Pure, DOM-free builders in `utils/` (no exceljs import there): `pagesToLayoutGrid(pages)` and
  `pagesToDataTable(pages)` return plain cell models; a thin exceljs writer in `lib/` turns a model
  into a workbook; CSV is a string builder over the data table. exceljs stays lazily imported.
- Rendered text is the source of truth (what the PDF prints), recovered to numbers by pattern —
  no re-evaluation of formulas. *(my call)*
- The old one-row-per-text page dump is removed.

## Left to the builder
Edge snap tolerance, multi-line band splitting, exact numFmt mapping, sheet names, file names
(`<report>.xlsx`, `<report>-data.xlsx`, `<report>.csv`), menu icons.

## Verification
typecheck · lint · `bun run test` · `bun run check:report-engine` (must be unchanged) · a scratch
script that renders 3 converted FRX (Credit_Note_Detail_Report, Stock_Card_Detailed_Report,
Purchase_Order_Document) through both builders and prints column count, row count and a few cells ·
browser: open both xlsx in Excel/Numbers and the CSV, Thai text intact.
