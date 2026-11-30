# Report data layers — Part 1: BU information + Dialog parameters

Date: 2026-11-30 · Size: project (2 repos: carmen-backstage, micro-report) · Part 1 of 3

## Why

On Report Template Edit, "Data Source" means three things at once, and one dataset goes by three
names: the template's `source_name` (`f_vendor_list`), the source embedded in the designer XML
(`VendorList`), and the host source the designer offers (`f_vendor_list`). They are tied together
by a fallback rule that nothing on screen shows. People cannot tell which is the real data.

The user's model splits report data into four layers, each with one name and one meaning:

1. **Parameters**: the values entered in the template's Dialog when printing. These should be printable
   on the report (e.g. "From 01/11 to 30/11").
2. **BU information**: hotel name, company name, logo and similar. The same for every template.
3. **Main datasource**: the template's `source_name`. It loops the data band.
4. **Extra datasources** that the designer user adds: real queries against the BU schema, printed
   master-detail under the main rows.

Agreed order: **Part 1 = layers 1 + 2 (this doc)**, Part 2 = main datasource under one name (drop the
"else first source" fallback), Part 3 = extra query sources + a detail band. Parts 2 and 3 get their
own design docs.

## Approaches (for the whole effort; user picked A)

- **A. Chosen: keep definitions in the template XML.** Main source stays in `source_name`/`source_params`.
  Extra sources (Part 3) live as `<DataSource type="query" …>` in the XML. BU info and parameters are
  fixed namespaces that the engine resolves, with nothing saved per template. No backend schema change.
  Definitions travel with versions, backups and export.
- B. A new `tb_report_template_source` table. Rejected: needs changes in 3 repos plus a migration, and the
  table and the XML bands can drift apart, which brings back the naming confusion.
- C. FastReport-style subreports that point to other templates. Rejected: subreport is a stub in the
  engine today, and it is much heavier than A without giving anything the user asked for.

## What exists today (verified 2026-11-30)

- Dialog values reach micro-report as `model.ReportFilters` (`micro-report/model/filter.go`). It is a
  fixed set of JSON keys equal to Dialog control names: `DateFrom`, `DateTo`, `VendorFrom`, `Status`,
  `GroupBy`, … Lookups carry **codes**.
- `viewDesignerList` (`micro-report/service/designer_render.go`) adds `BuName` to every row and calls
  `renderDesigner`. That calls `renderer.Render(ctx, report, data, RenderOptions{TZ})` and **passes no
  parameters**. `viewDesignerDocument` (document prints) does the same.
- `report-render` (`src/carmenReportDesigner/cli/report-render.ts`) accepts `--params FILE` but
  ignores it, with the warning "report parameters are not used by this engine".
- The engine already resolves `[Name]` from `renderContext.parameters` (`utils/formulaEngine.ts`
  "Parameter" node and the `[…]` replacement in `evaluateExpression`). Nothing fills it except
  subreports.
- The image policy (`cli/imagePolicy.ts`) decodes `data:` URIs locally. http(s) only from
  `--allow-image-host`.
- `tb_business_unit` (backstage schema) has `name`, `code`, `hotel_name`, `hotel_address_line1/2`,
  `hotel_sub_district/district/city/province/postal_code/country`, `hotel_tel`, `hotel_email`,
  `company_name`, `company_address_*` (same parts), `company_tel`, `company_email`, `tax_no`,
  `branch_no`, `logo_file_token`.
- micro-report's `pkg/files` client has `Upload`, `Delete`, `PresignedURL`. There is no download yet.
- Designer preview gets BU sample rows from `POST /api-system/report-templates/designer-sources`
  (gateway → micro-report `POST /api/:buCode/report/designer-sources`). The gateway returns
  `{ data: result }`.

## Goals

- A report can print any Dialog parameter with `[Param.DateFrom]`, etc., both in the real print and in the
  designer Preview.
- A report can print BU information with `[BU.HotelName]`, etc., and bind the BU logo to an image element,
  for every template, without adding anything to the template.
- The designer shows these two layers as their own groups, apart from the main data, so their
  names cannot be confused with data sources.

## Non-goals

- Lookup parameters show **codes only** (user decision 2026-11-30). Showing names (`V001 – Company A`)
  comes later.
- No change to the main datasource binding or to the `designerListData` fallback. That is Part 2.
- No extra query sources and no detail band. That is Part 3.
- FastReport (.frx) printing is untouched.

## Anti-goals

- **Never write BU data or parameter values into the template.** Nothing new appears in `content`,
  in a version or in a backup. Both layers are resolved at render or preview time only.
- Templates printed today must print the same: keep `BuName` on every row.
- Do not open `--allow-image-host` for the logo. It goes in as a `data:` URI.

## Design

### Names (the contract between micro-report, report-render and the designer)

- **Parameters:** the prefix `Param.` plus the Dialog control name: `[Param.DateFrom]`,
  `[Param.VendorFrom]`, `[Param.Status]`, … (user decision 2026-11-30: the prefix keeps them from shadowing
  row columns. The engine reads `[X]` from parameters before the row, so a bare `[Status]` in an existing
  template would silently switch to the Dialog value.)
  - Source: the plain string fields of `ReportFilters`, under their JSON keys. Slice fields
    (`location_ids`, `department_ids`, …) and non-dialog flags (`PrintSingle`, `RecordType`, `RecordId`,
    `ShowPreparation`, `ShowIngredients`) are not sent. *(my call)*
  - Values print as received, `ALL` included: no `IsSet` collapsing. *(my call)*
  - **Unset controls print empty:** micro-report parses the template's Dialog XML (`tmpl.Dialog`) and
    sends `""` for every declared control name the request left unset. The engine's literal `[x]`
    for unknown names is unchanged. *(my call: no engine behaviour change, goldens stay put)*
- **BU:** the prefix `BU.` plus PascalCase. Fixed list: `BU.Code`, `BU.Name`, `BU.HotelName`,
  `BU.HotelAddress` (lines + sub-district … postal code joined, the builder's call on the separator),
  `BU.HotelTel`, `BU.HotelEmail`, `BU.CompanyName`, `BU.CompanyAddress`, `BU.CompanyTel`,
  `BU.CompanyEmail`, `BU.TaxNo`, `BU.BranchNo`, `BU.Logo` (a `data:` URI, or empty).
  Missing columns are empty strings.
- Both go in the one `parameters` object, keyed with their prefix (`"Param.DateFrom"`, `"BU.HotelName"`).
  The engine already looks up the whole bracket text as an exact key, dots included: verified for
  text (`evaluateExpression` `[…]` branch) and images (`engine/pdf/image.ts` evaluates `dataField`).
  *(my call: one object)*
- Values are strings, as received. Dates stay ISO. The element's own format option decides how
  they look (my call).

### micro-report

- New `buInfo(ctx, buCode)`: one `tb_business_unit` query for the columns above, through the same
  backstage handle `DB.BuName` uses, building the `BU.*` map. Once per print. The logo: add a
  download to `pkg/files` (mint a presigned URL for `logo_file_token`, GET it) *(my call)* and encode as a `data:` URI, with a size
  cap (builder's call, e.g. 1 MB). A failure logs a warning and leaves `BU.Logo` empty. It never fails
  the print.
- `renderDesigner` takes a `params map[string]string` and passes it to the renderer, which writes it to
  a temp file for `--params`. `viewDesignerList` builds it from the set `ReportFilters` fields plus
  `buInfo`. `viewDesignerDocument` and `designerDocumentPDF` pass `buInfo` plus whatever filters they
  have.
- `designer-sources` response gains `bu: { "BU.HotelName": …, … }` for the probe BU (logo included).
  The designer Preview uses it.
- `BuName` on rows stays.
- Rebuild and vendor `report-render` (`bun run build:report-render -- --out ../micro-report/report-render`,
  update `report-render.version`).

### report-render + engine (carmen-backstage)

- `cli/report-render.ts`: read `--params`. It must be a flat object of string values; reject anything else
  with an error. Pass it to the engine as the render context's `parameters` for every band. Drop
  the "ignored" warning.
- Engine (`engine/paginate` / `reportRenderer`): accept report-level parameters and merge them into
  each band's `renderContext.parameters`. Subreport parameters keep winning inside a subreport.
- The engine must stay DOM-free. `bun run check:report-engine` must stay green: no parameters means the
  same output as today.

### Designer (carmen-backstage)

- The Data dock tab gets three groups, read-only lists of draggable tags:
  - **Parameters**: control `Name`s parsed from the template's Dialog XML (`formData.dialog`, passed in by
    the host as a new optional `HostConfig.parameters: string[]`). Dragging inserts `[Param.Name]`.
  - **BU**: the fixed `BU.*` list (a constant shared with the engine side, so the names have one
    source). Dragging inserts `[BU.HotelName]`. `BU.Logo` dropped on an image element binds it.
    *(Builder: check how an image element binds a value today, via `dataField` or `expression`, and use
    that.)*
  - **Data sources**: today's panel, unchanged in Part 1.
- **Preview:** `parameters` = the `bu` map from `designer-sources`, plus, for each Dialog control, a
  sample value: today's date for date controls, else the control name in angle brackets (e.g. `‹Status›`).
  Without a probe BU, the `BU.*` values are empty.
- Not stored: nothing in this part changes what `serialize` writes.

## Constraints

- Both repos, merged in this order: **micro-report first**, with the vendored report-render that
  accepts `--params`. A designer template that uses `[Param.DateFrom]` printed on an old micro-report shows
  `[Param.DateFrom]` literally. Deploy micro-report before telling users about the feature.
- micro-report has no DEV deploy while GitHub billing is blocked (see memory). Verify locally.
- Tests are skipped by the user's standing preference. Type-check, lint, `check:report-engine` and
  `go build ./... && go vet ./...` still run.

## Left to the builder

- Exact Go and TS signatures, the address-joining format, the logo size cap.
- Where the shared `BU.*` name list lives on the TS side (engine-safe, no DOM).
- `buInfo` cache across prints: none needed (my call); add one only if it shows up in timing.
- Whether the gateway's `designer-sources` passes the new `bu` field through untouched (it wraps
  `result`; check that it does not pick fields).
- Browser check: open `0ee32b54-…` with probe BU T02, drop `[BU.HotelName]` and `[Param.DateFrom]` in the report
  header, and Preview shows T02's hotel name and today's date. Then a local micro-report print of the same
  template with a DateFrom filter prints both, and the logo shows.
