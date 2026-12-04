# Report Excel Export from the Server — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Users of carmen-frontend's report dialog can download an .xlsx of a Carmen-format list report, made by the same engine and data as its PDF.

**Architecture:** `report-render` CLI gains `--format xlsx` (reusing the Viewer's `exportGrid` + `writeWorkbook`). micro-report renders with it on a new `POST /api/:buCode/report/export-excel` and flags `has_excel` in the template list; the gateway proxies the bytes; the frontend shows an Excel button.

**Tech Stack:** TypeScript/Bun (backstage CLI, exceljs), Go/gin (micro-report), NestJS (gateway), React/Vite (carmen-frontend).

**Spec:** `docs/superpowers/specs/2026-12-04-report-excel-export-design.md`

## Global Constraints
- **No new test files** (user CLAUDE.md): implement, run static checks, commit. Existing suites must still pass.
- Every repo works on branch `feature/report-excel-export` off up-to-date `origin/main`. Never commit to `main`.
- `report-render` default format stays `pdf`; current PDF argv and output unchanged.
- Engine/CLI stay DOM-free; after backstage changes run `bun run check:report-engine`, `bun run typecheck`, `bun run lint`.
- micro-report content type: `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`; file name `<exportFileSlug(tmpl.Name)>_<yyyyMMdd_HHmmss ICT>.xlsx`.
- Excel only for `tmpl.IsDesigner() && tmpl.TemplateType == "list"`; gated by `tmpl.RunAllowed()` (reason `run_disabled`), not `allow_export`.
- Workbook = sheet 1 layout (`excelLayoutSheet`), sheet 2 data table (`excelDataSheet`); no raw-data sheets.
- Deploy order: micro-report → gateway → frontend. No deploy or merge happens inside this plan.

## Review Focus
1. Template with zero rows: CLI must still write a valid workbook (empty grid), micro-report sends `X-Row-Count: 0`, frontend shows `exportNoData` like CSV.
2. Old vendored `report-render` without `--format`: micro-report must surface a `RenderError` (500 with stderr), never return a PDF as .xlsx — the `PK\x03\x04` check guards this.
3. Thai template name: Content-Disposition must stay ASCII (slug), frontend falls back to `<ReportName>.xlsx` when headers are unreadable.
4. FRX template or form template hit directly on `/export-excel`: 400 with a clear message, not a render attempt.
5. Params/subreports/dataset sources: Excel must get the identical `data` and `params` the PDF gets (shared helper, not a copy).

---

### Task 1: `report-render --format xlsx` (carmen-backstage)

**Files:**
- Modify: `src/carmenReportDesigner/cli/report-render.ts`
- Modify (if bundling needs it): `scripts/build-report-render.ts`

**Interfaces:**
- Produces: CLI flag `--format pdf|xlsx` (also `--format=xlsx`); invalid value → error `invalid --format "<v>" (expected "pdf" or "xlsx")`, exit 1. With `xlsx`, `-o` receives an .xlsx; stderr line `<out>: <N> pages, <bytes> bytes` as today.

- [ ] **Step 1:** Add `format: "pdf" | "xlsx"` to `Args` (default `"pdf"`), parse/validate it, and update the header comment + `USAGE` (`-o <out.pdf|out.xlsx> [--format pdf|xlsx]`).
- [ ] **Step 2:** In `run`, after `paginateReport` (same clock/locale), branch on xlsx: build `new ExcelJS.Workbook()` (static `import ExcelJS from "exceljs"`), `addLayoutSheet(wb, getT().menu.excelLayoutSheet, pagesToLayoutGrid(rendered.pages))`, `addDataSheet(wb, getT().menu.excelDataSheet, pagesToDataTable(rendered.pages))`, `writeFileSync(out, Buffer.from(await wb.xlsx.writeBuffer()))`. Skip font loading and image fetching for xlsx (fonts are only read for the PDF). Check the field name of pages on the paginate result (`rendered.pages` or equivalent) in `engine/paginate`.
- [ ] **Step 3:** `bun run build:report-render -- --out <scratch>/rr` and confirm the bundle builds as one file with exceljs inside. If Bun cannot bundle exceljs for node, fix in `scripts/build-report-render.ts` (do not add dependencies; exceljs ^4.4.0 is already in package.json).
- [ ] **Step 4:** Smoke: run the built `rr/report-render.mjs` on any report XML from `src/carmenReportDesigner` goldens/fixtures with matching data JSON, once with no `--format` (output starts `%PDF-`) and once with `--format xlsx` (output starts `PK`, `unzip -l` lists `xl/worksheets/sheet1.xml` and `sheet2.xml`); also once with a data file of empty row arrays (still a valid xlsx). Report the commands and results.
- [ ] **Step 5:** `bun run check:report-engine && bun run typecheck && bun run lint` — all pass.
- [ ] **Step 6: Commit** `feat(report-render): --format xlsx writes the layout and data workbook`

### Task 2: Excel endpoint in micro-report (+ vendor the CLI)

**Repo:** `../micro-report`, branch `feature/report-excel-export`.

**Files:**
- Modify: `service/render/designer_renderer.go` (format option + output check)
- Modify: `service/designer_render.go` (shared data/params helper; `ExportExcel`)
- Modify: `service/report_service.go` (`exportFileName` gains the extension)
- Modify: `controller/report_controller.go` (route + handler + swagger comments), `controller/template_controller.go` (`has_excel`)
- Modify: `report-render/` (rebuilt bundle), `report-render.version`
- Regenerate swagger if the repo commits generated docs (`make swagger`).

**Interfaces:**
- Consumes: Task 1's CLI flag `--format xlsx`.
- Produces:
  - `render.RenderOptions.Format string` (`""`/`"pdf"` = PDF, `"xlsx"`); xlsx → `--format xlsx`, output `out.xlsx`, must start with `PK\x03\x04` else `RenderError{"output is not an xlsx"}`.
  - `var ErrExcelNotSupported = errors.New("Excel export is only available for Carmen Report Designer list templates")`
  - `func (s *ReportService) ExportExcel(ctx context.Context, templateID, buCode string, filters model.ReportFilters) (*model.ReportResult, error)` — `RowCount` = main rows.
  - `func exportFileName(base string, now time.Time, ext string) string` (ext without dot; CSV caller passes `"csv"`).
  - Route `POST /api/:buCode/report/export-excel`, body `templateFilterRequest`.
  - Template list item field `HasExcel bool \`json:"has_excel"\`` = `t.IsDesigner() && t.TemplateType == "list" && t.RunAllowed()`.

- [ ] **Step 1:** Renderer: add `Format`, pass the flag only when `xlsx` (PDF argv byte-identical to today), choose output name and signature check by format.
- [ ] **Step 2:** Extract from `viewDesignerList` a helper `designerListInput(ctx, tmpl, buCode, filters, rows) (data map[string]any, params map[string]string, err error)` holding the BuName row stamp, `designerListData`, dataset sources, subreports, BU/dialog/report params and QR rule. `viewDesignerList` calls it, behaviour unchanged. `renderDesigner` takes the format (or an options value) so both paths share it.
- [ ] **Step 3:** `ExportExcel`: `loadAvailable` → not designer or not list → `ErrExcelNotSupported`; `!RunAllowed()` → `&model.TemplateUnavailableError{..., Reason: model.ReasonRunDisabled}`; `buildRowsForTemplate` + `builtRows` → helper → render xlsx → `ReportResult{FileName: exportFileName(tmpl.Name, time.Now(), "xlsx"), ContentType: <xlsx type>, ...}`. Log one info line like `designer report created` with `format=xlsx`.
- [ ] **Step 4:** Handler `exportExcel` mirrors `exportReport` (same validation, `writeUnavailable`, headers); `ErrExcelNotSupported` → 400. Swagger annotations like `exportReport` with `@Produce application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.
- [ ] **Step 5:** Add `has_excel` to the template list item.
- [ ] **Step 6:** Vendor: from carmen-backstage on Task 1's commit run `bun run build:report-render -- --out ../micro-report/report-render`; set `REPORT_RENDER_SOURCE=carmen-backstage@<task1 short sha>` and `REPORT_RENDER_SHA256` to the new `report-render.sha256` value.
- [ ] **Step 7:** `go build ./... && go vet ./... && go test ./...` (existing tests must pass; `make lint` if golangci-lint is installed).
- [ ] **Step 8: Commit** `feat(report): export Carmen-format list reports as Excel` (vendor bump may be a separate commit `chore(report-render): vendor carmen-backstage@<sha>`).

### Task 3: Gateway proxy (carmen-turborepo-backend)

**Repo:** `../carmen-turborepo-backend`, branch `feature/report-excel-export`.

**Files:**
- Modify: `apps/backend-gateway/src/application/reports/reports.service.ts`, `reports.controller.ts`
- Modify: whatever `bun run audit:app-api-catalog-drift` / `scripts/generate-app-api-catalog` require (regenerate, don't hand-edit generated files).

**Interfaces:**
- Consumes: Task 2's micro-report route and headers.
- Produces: `POST /api/:bu_code/report/export-excel` (same controller prefix as `export`), operationId `exportReportExcel`, body `ViewerRequestDto`; `ReportsService.exportExcel(bu_code, template_id, filters)` returning the same shape as `exportCsv`, default file name `export.xlsx`, default content type the xlsx type.

- [ ] **Step 1:** Move the body of `exportCsv` into a private `fetchExportFile(path: string, fallbackName: string, fallbackType: string, ...)`; `exportCsv` and new `exportExcel` call it. CSV behaviour unchanged.
- [ ] **Step 2:** Controller method `exportReportExcel` mirroring `exportReportCsv` (headers incl. `Access-Control-Expose-Headers`), swagger 200/400/401 with the xlsx content type.
- [ ] **Step 3:** Run the catalog generator/audits named above, plus `bun run audit:api-system-permission`, `bun run audit:rest-contract`; fix what they flag. If `reports.controller.spec.ts`/`reports.service.spec.ts` exist, run them (`bunx jest <path> --runInBand --forceExit`) — existing tests must pass.
- [ ] **Step 4:** Type-check the gateway (`bunx tsc --noEmit -p apps/backend-gateway`) and lint only touched files with `bunx eslint <files>` (never `bun run lint`: it rewrites the repo).
- [ ] **Step 5: Commit** `feat(reports): proxy Excel export of report templates`

### Task 4: Excel button (carmen-frontend)

**Repo:** `../carmen-frontend`, branch `feature/report-excel-export`. Leave the pre-existing uncommitted `package.json` version change alone (do not stage it).

**Files:**
- Modify: `hooks/use-export-report.ts`, `types/report.ts`, `routes/report/list/report-component.tsx`, `routes/report/list/report-param-dialog.tsx`, `messages/en.json`, `messages/th.json`

**Interfaces:**
- Consumes: Task 2's `has_excel`, Task 3's `/export-excel`.
- Produces: `ReportTemplate.has_excel?: boolean`, `Report._hasExcel?: boolean`; `useExportReportMutation(kind: "csv" | "excel" = "csv")` posting to `/export` or `/export-excel`; dialog prop `onExportExcel?: (report, filters) => void`; i18n key `report.exportExcel` = "Export Excel" / "ส่งออก Excel".

- [ ] **Step 1:** Types + `templateToReport` maps `has_excel ?? false`.
- [ ] **Step 2:** Generalise the hook by `kind`; keep the existing call sites working unchanged.
- [ ] **Step 3:** In `report-component.tsx` turn `handleExport` into a shared handler taking the kind (fallback name `${report.ReportName}.csv` / `.xlsx`, same in-flight ref guard covering both mutations and `runReport`, same toasts and `unavailableMessage`); pass `onExportExcel` and `busy` covering both.
- [ ] **Step 4:** Dialog: button `{report._hasExcel && onExportExcel && …}` between Export data and Run report, `variant="outline" size="sm"`, `disabled={busy}`, validates with `formIsValid()` like `handleExportClick`.
- [ ] **Step 5:** `bun run typecheck && bun run lint`.
- [ ] **Step 6: Commit** `feat(report): Excel export button for Carmen-format reports`
