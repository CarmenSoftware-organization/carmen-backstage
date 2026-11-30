# Report data layers Part 1 (BU info + Dialog parameters) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Carmen Report Designer templates can print `[Param.<DialogControl>]` and `[BU.*]` (logo included), in the real print (micro-report → report-render) and in the designer Preview, without storing either in the template.

**Architecture:** One flat `Record<string,string>` of report parameters goes into the engine through a render-scoped setter (the same pattern as `withRenderClock`). Every band's `renderContext.parameters` sees it. report-render fills it from `--params`. micro-report builds it from the Dialog XML + `ReportFilters` + one `tb_business_unit` row. The designer gets it from the host page for Preview, and lists the names as draggable groups.

**Tech Stack:** TypeScript (engine, CLI, React designer), Go (micro-report, gorm), Bun.

**Spec:** `docs/superpowers/specs/2026-11-30-report-data-layers-part1-bu-params-design.md`

## Global Constraints

- Names: `Param.<Dialog control Name>` and the fixed BU list `BU.Code`, `BU.Name`, `BU.HotelName`, `BU.HotelAddress`, `BU.HotelTel`, `BU.HotelEmail`, `BU.CompanyName`, `BU.CompanyAddress`, `BU.CompanyTel`, `BU.CompanyEmail`, `BU.TaxNo`, `BU.BranchNo`, `BU.Logo`. All values are strings. Missing values are `""`.
- **Never** write parameter or BU values into `content`. `serialize` output must not change.
- Engine stays DOM-free. `bun run check:report-engine` stays green: no parameters means byte-identical output.
- Keep `BuName` on every list row in micro-report.
- Logo goes in as a `data:` URI. Never add `--allow-image-host` for it.
- Lookup parameters print codes only. `ALL` prints as `ALL`.
- **Tests are skipped** (user standing preference): no `*.test.ts` / `_test.go`. Still run `bun run typecheck`, `bun run lint`, `bun run check:report-engine`, and in micro-report `go build ./... && go vet ./...`.
- micro-report work goes on branch **`feature/report-data-layers-part1`** in `../micro-report`. Never commit to its `main`.
- Merge/deploy order: micro-report (with the rebuilt report-render) before carmen-backstage is announced.

## Review Focus

1. A template with no `[Param.*]` / `[BU.*]` prints exactly as before, in Preview and in print. Covered by `check:report-engine` (Task 1) and a manual print of an existing template (Task 4).
2. A Dialog control the user left empty prints `""`, not `[Param.X]`. micro-report sends `""` for every declared name (Task 4). Preview sends a sample for every declared name (Task 3).
3. A BU with no logo, or a micro-file failure, still prints. `BU.Logo` is `""` and a warning is logged (Task 4).
4. A malformed `--params` file (array, nested object, number values) fails the render with a clear stderr message, not a silent ignore (Task 1).
5. Inside a subreport, the subreport's own parameters win over report-level ones with the same key (Task 1).

---

### Task 1: Engine + report-render accept report parameters

**Files:**
- Create: `src/carmenReportDesigner/engine/params.ts`
- Modify: `src/carmenReportDesigner/engine/reportRenderer.ts` (`makeContext` in `expandBands` ~l.272; the page-band context in `paginateBands` ~l.426; subreport merge ~l.920)
- Modify: `src/carmenReportDesigner/engine/paginate.ts`
- Modify: `src/carmenReportDesigner/cli/report-render.ts:202-206, 223`

**Interfaces:**
- Produces:
  - `export type ReportParams = Readonly<Record<string, string>>`
  - `export function withRenderParams<T>(params: ReportParams, fn: () => T): T`: sets the params for one synchronous call and restores the previous value in `finally` (mirror `engine/clock.ts`)
  - `export function currentRenderParams(): ReportParams`: `{}` outside `withRenderParams`
  - `paginateReport(report: Report, data?: RowsBySource, params?: ReportParams): RenderedReport`: wraps the existing body in `withRenderParams(params ?? {}, …)`
  - `BU_PARAM_KEYS: readonly string[]` (the 13 names in Global Constraints, in that order) and `PARAM_PREFIX = "Param."`, both exported from `engine/params.ts` so the designer and page share one list

- [ ] **Step 1: Implement `engine/params.ts`** with the signatures above. A module-level variable; no DOM.
- [ ] **Step 2: Feed it to every render context.** In `reportRenderer.ts`, every `RenderContext` created for a band gets `parameters: { ...currentRenderParams() }` when the result is non-empty. Leave `parameters` absent when it is empty, so goldens are unchanged. At the subreport site, use `{ ...currentRenderParams(), ...params }` so subreport keys win.
- [ ] **Step 3: `paginateReport` takes `params`** as in Interfaces.
- [ ] **Step 4: CLI.** Replace the "ignored" warning. The params file must be a JSON object whose values are all strings. Otherwise throw `params file must be a JSON object of string values`. Pass it as the third argument of `paginateReport` at l.223. Also wrap the `renderPdf` call at l.258 in `withRenderParams`, since text is evaluated again at PDF time. *(Implementer: confirm by grepping `evaluateExpression` under `engine/pdf/`; wrap only if it is called there.)*
- [ ] **Step 5: Verify**
  Run: `bun run check:report-engine && bun run typecheck && bun run lint`
  Expected: all pass, goldens unchanged.
  Manual: create a report XML with a text element `[Param.DateFrom] / [BU.HotelName]`, then run `bun run build:report-render` and `node build-report-render/report-render.mjs r.xml d.json -o o.pdf --params p.json` with `{"Param.DateFrom":"2026-11-01","BU.HotelName":"Test Hotel"}`. The PDF shows both values. With `[1]` as the params file it exits 1 with the message above.
- [ ] **Step 6: Commit** `feat(report-engine): report-level parameters via withRenderParams; report-render reads --params`

### Task 2: Designer Preview + Data panel groups

**Files:**
- Modify: `src/carmenReportDesigner/core/reportCore.ts` (`RenderOpts`, `paginateNow`)
- Modify: `src/carmenReportDesigner/lib/host.tsx` (`HostConfig`)
- Modify: `src/carmenReportDesigner/lib/CarmenReportDesigner.tsx` (props → host)
- Modify: `src/carmenReportDesigner/lib/components/Canvas/Canvas.tsx:104`
- Modify: `src/carmenReportDesigner/lib/components/PropertyPanel/DataSourcePanel.tsx`
- Modify: `src/carmenReportDesigner/i18n/en.ts`, `th.ts`
- Modify: `src/pages/reportTemplates/CarmenReportDesignerOverlay.tsx` (pass-through props)

**Interfaces:**
- Consumes: `ReportParams`, `BU_PARAM_KEYS`, `PARAM_PREFIX`, `paginateReport(report, data, params)` from Task 1.
- Produces:
  - `RenderOpts.parameters?: ReportParams`
  - `HostConfig.parameterNames?: string[]` (Dialog control names, without the prefix) and `HostConfig.previewParameters?: ReportParams` (full keys)
  - `CarmenReportDesignerProps.parameterNames?: string[]`, `CarmenReportDesignerProps.previewParameters?: ReportParams`, and the same two props on `CarmenReportDesignerOverlay`

- [ ] **Step 1: Preview.** `paginateNow` passes `opts.parameters` to `paginateReport`. Canvas l.104 passes `parameters: host.previewParameters` (through a ref, like `hostRef`, so a new object does not re-trigger the effect on its own).
- [ ] **Step 2: Data panel.** Above the existing "Data Source" section, add two `PropSection`s, each a row of draggable `ds-field-tag`s:
  - **Parameters** (`t.props.parameters`): one tag per `host.parameterNames`, labelled with the name. `onTagDrag` sets `[Param.<name>]`. Empty list: muted line `t.props.noParameters`.
  - **Business unit** (`t.props.businessUnit`): one tag per `BU_PARAM_KEYS`, labelled without the `BU.` prefix. Drag sets `[BU.<Key>]`.
  - `onTagDrag` currently hard-codes `{field}`. Give it the full text to set instead, and keep `{field}` for data-source fields.
  - Hide both sections when `host.embedded` is false (standalone playground).
- [ ] **Step 3: Logo drop.** Check how a drop onto an image element is applied (grep the drop handler for `text/plain`). If a drop on an image sets `dataField` to the dropped text, `[BU.Logo]` already works. `engine/pdf/image.ts` evaluates `dataField` through `evaluateExpression`, which resolves the bracket key. If a drop on an image does nothing, make it set `dataField` to the dropped text.
- [ ] **Step 4: i18n.** EN `parameters: "Parameters"`, `noParameters: "This template's Dialog has no controls"`, `businessUnit: "Business unit"`. TH `parameters: "พารามิเตอร์"`, `noParameters: "Dialog ของเทมเพลตนี้ไม่มีช่องกรอก"`, `businessUnit: "หน่วยธุรกิจ"`.
- [ ] **Step 5: Verify** `bun run typecheck && bun run lint && bun run check:report-engine`. Expected: pass.
- [ ] **Step 6: Commit** `feat(report-designer): Parameters and Business unit groups; preview with host parameters`

### Task 3: Report Template Edit feeds names and preview values

**Files:**
- Modify: `src/utils/designerReport.ts` (add two helpers)
- Modify: `src/services/reportTemplateService.ts` (`DesignerSourcesResult.bu?`, `designerSources` return)
- Modify: `src/pages/ReportTemplateEdit.tsx` (~l.436-445 memo, ~l.1598 overlay props)

**Interfaces:**
- Consumes: Task 2's overlay props; `PARAM_PREFIX`, `ReportParams` from Task 1.
- Produces:
  - `dialogParamNames(dialogXml: string): string[]`: the `Name` of every `Date` and `Lookup` element, descending into `Group`, in document order, de-duplicated. Malformed or empty XML gives `[]`. Use `DOMParser` (this is page code, not engine).
  - `previewParams(names: string[], bu: Record<string, string> | undefined, today: string): ReportParams`: `bu ?? {}` merged with `Param.<name>` = `today` for names ending in `Date`, `DateFrom` or `DateTo`, else `‹<name>›`.
  - `DesignerSourcesResult.bu?: Record<string, string>` (the service maps `data?.bu` through, leaving it undefined when absent)

- [ ] **Step 1: Implement both helpers** in `designerReport.ts`.
- [ ] **Step 2: Service type + mapping.**
- [ ] **Step 3: Page.**
  - Compute `parameterNames = useMemo(() => dialogParamNames(formData.dialog), [formData.dialog])`.
  - Compute `previewParameters` from `parameterNames`, `designerSources?.bu` and today's ISO date in the BU time zone. The page already knows the probe BU only by code, so use `Intl.DateTimeFormat('en-CA', { timeZone })` when a zone is at hand, else the browser zone (that is the builder's call per the spec).
  - Pass both to `CarmenReportDesignerOverlay`.
- [ ] **Step 4: Verify** `bun run typecheck && bun run lint`. Expected: pass.
- [ ] **Step 5: Commit** `feat(report-templates): pass Dialog parameter names and BU preview values to the designer`

### Task 4: micro-report sends parameters + BU info (repo `../micro-report`, branch `feature/report-data-layers-part1`)

**Files:**
- Modify: `service/render/designer_renderer.go` (`RenderOptions`, `Render` writes `params.json`)
- Create: `service/designer_params.go`
- Modify: `db/db.go` (add `BuInfo`)
- Modify: `service/designer_render.go` (`renderDesigner`, `viewDesignerList`, `designerDocumentPDF`)
- Modify: `service/designer_sources.go` (`DesignerSourcesResult.BU`)
- Vendor: `report-render/` + `report-render.version`

**Interfaces:**
- Consumes: report-render from Task 1 (`--params FILE`, a flat JSON object of strings).
- Produces:
  - `render.RenderOptions.Params map[string]string`. When non-empty, `Render` writes `params.json` in its temp dir and appends `--params <path>`.
  - `db.BuInfoRow` struct + `func (d *DB) BuInfo(ctx, buCode string) (BuInfoRow, error)`: one query on `model.BackstageTable("tb_business_unit")`, `code = ? AND deleted_at IS NULL`, selecting `code, name, hotel_*, company_*, tax_no, branch_no, logo_file_token` (columns listed in the spec).
  - `func (s *ReportService) buParams(ctx, buCode string) map[string]string`: the 13 `BU.*` keys. Addresses are the non-empty parts joined with `" "`, lines first then sub-district, district, city, province, postal code, country. Any error logs a warning and gives `""` values.
  - `func (s *ReportService) buLogo(ctx, token string) string`: `s.fileClient.ImageURL` → HTTP GET (10 s timeout, 1 MB cap, `Content-Type` must start with `image/`) → `data:<type>;base64,…`. Any failure logs a warning and returns `""`.
  - `func dialogParams(dialogXML string, filters model.ReportFilters) map[string]string`: for each `parseDialogDefs(dialogXML)` def, `"Param."+def.Name` = `resolveFilterValue(filters, def.Name)`. *(This narrows the spec's "plain string fields" to the names the Dialog declares, which is the set the designer offers. Undeclared filters are not printable anyway.)*
  - `renderDesigner(ctx, tmpl, buCode, data, params map[string]string)`

- [ ] **Step 0: Branch.** `cd ../micro-report && git checkout -b feature/report-data-layers-part1`
- [ ] **Step 1: Vendor report-render from Task 1.** Run `bun run build:report-render -- --out ../micro-report/report-render` from carmen-backstage, and set `report-render.version` to the carmen-backstage commit of Task 1, following the existing format.
- [ ] **Step 2: Implement** the Interfaces above. In `viewDesignerList`, params = `buParams` ∪ `dialogParams(tmpl.Dialog, filters)`. In `designerDocumentPDF`, params = `buParams` only. Keep the existing `BuName` row loop.
- [ ] **Step 3: designer-sources.** Add `BU map[string]string \`json:"bu,omitempty"\`` to `DesignerSourcesResult` and fill it with `buParams(ctx, buCode)` for both form and list (logo included). Then check that the gateway passes it through: `carmen-turborepo-backend/apps/backend-gateway/src/application/reports/reports.service.ts` `designerSources`. If it picks fields, note it in the PR. Do not edit the backend in this task.
- [ ] **Step 4: Verify** `go build ./... && go vet ./...`. Expected: clean.
  Manual (local micro-report against DEV DB, read-only):
  - Print `0ee32b54-f632-4910-8d1a-4dfae2679e11` for BU T02 with a `DateFrom` filter, after adding `[Param.DateFrom]` and `[BU.HotelName]` to a local copy of its content. Both print.
  - Print an existing designer template unchanged. The output is the same as before.
- [ ] **Step 5: Commit** in micro-report: `feat(designer): send Dialog parameters and BU info (logo as data URI) to report-render`

### Task 5: End-to-end browser check (no code)

- [ ] Run `bun run dev:localhost`, open `/report-templates/0ee32b54-f632-4910-8d1a-4dfae2679e11/edit`, set "ดูจาก BU:" to T02 and open the designer. Check:
  - The Data tab shows Parameters (the Dialog's control names) and Business unit.
  - Drag `HotelName` and `DateFrom` into the report header. Preview shows T02's hotel name and today's date.
  - Drag `Logo` onto an image element. Preview shows the logo, if T02 has one.
- [ ] Then "Save & close" and look at the Content XML: it contains `[Param.DateFrom]` and `[BU.HotelName]` text but **no** hotel name value and no `<Data>`. Do not save to the DEV DB.
