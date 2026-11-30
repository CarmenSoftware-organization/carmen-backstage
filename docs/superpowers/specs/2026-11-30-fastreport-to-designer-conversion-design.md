# FastReport → Carmen Report Designer conversion — design

Status: approved approach, pending doc approval · 2026-11-30 · builds on
`2026-11-30-report-template-duplicate-design.md` (phase 1, plan already written).

## Intent and why

All FastReport templates are to move to Carmen Report Designer over time. Each template is
migrated one at a time: a person duplicates a FastReport template, gets a **Carmen Report Designer
copy with the layout already converted**, and finishes the rest by hand in the designer.
The converted copy must carry the **same full header** the FastReport print shows — and that
header is more than the `.frx`: micro-report injects part of it at print time (see Constraints).

Success: duplicating "Vendor List Report" yields a designer template whose preview header matches
the FastReport print (title, BU block top-left, filter block top-right, columns), and whose
remaining manual work is listed for the person, not hidden.

## Goals / non-goals / anti-goals

- Goal: best-effort, deterministic conversion of layout (bands, positions, sizes, fonts, borders,
  alignment), static text, simple field bindings, images, lines, shapes, data source declarations.
- Goal: bake the print-time injected header into the copy as normal, editable elements (user decision **A**).
- Goal: everything that could not be converted is visibly marked and listed — never silently dropped.
- Goal: document templates convert fully — header/footer/summary bands can print fields of a
  one-row source (`DocHeader`) through a **shared engine change** (user decision **A**, 2026-11-30).
- Non-goal: translating *arbitrary* FastReport C# expressions (a small subset is translated, see
  Text content — user decision 2026-11-30); pixel-perfect output; bulk conversion
  (a CLI over `../reports-backup` may reuse the converter later); Go changes in micro-report
  (micro-report only receives the re-vendored `report-render` build).
- Anti-goal: touching the original FastReport template; a copy that looks finished but prints
  wrong data without any marker.

## Constraints (found in recon)

- **Corpus** (`../reports-backup/report-templates/dev/*.content.xml`, 42 templates): objects used
  are only `TextObject` (1,420), `PictureObject` (138), `LineObject` (47), `ShapeObject` (14).
  Bands: ReportTitle, PageHeader, ColumnHeader, DataBand (+ nested DataHeaderBand), GroupHeader/Footer,
  ReportSummary, PageFooter. **Every template has exactly one DataBand.** No tables, subreports, scripts.
- Text classes: static 460 · single `[Src.Field]` 447 · literal + fields 363 · C# expression 149.
- System refs: `[ADMIN_Bu.Name]` 41, `[Page#]` 26, `[TotalPages#]` 26, `[Date]` 25. Pictures bind
  `DataColumn` (`ADMIN_Bu.BuLogo`, `DocHeader.Sig1..5Image`). Formats: `Number` (2 dp, `,`), `Date` `d`.
- Data sources: `ADMIN_Bu` (in ~38), plus either one main list source (lists) or `DocHeader` + `DocDetail` (24 documents).
- Units: FastReport and designer both use px at 96 dpi; A4 = 794×1123 (designer default) — copy positions as is;
  FastReport page size/margins are in mm → convert (mm × 96 / 25.4).
- **Injected header** (micro-report `service/template_filter_inject.go` `injectReportHeader`, FastReport path only):
  BU block top-left (hotel 9pt bold / company 8pt bold / `Branch No: …` 8pt, from top 2px, width ≤ 420),
  `[ADMIN_Bu.Name]` → BU name, date / date-range header, filter subtitle top-right (resolved Dialog
  values + `Calculation Method:` when the template declares that column), QR (print-single),
  revision in footer, file name. The designer print path injects **none** of these; it only supplies
  `BU.*` (`engine/params.ts` `BU_PARAM_KEYS`) and `Param.<Control>` values.
- Designer expressions (`utils/formulaEngine.ts`): `{field}` reads the **current row**, `[Name]` reads
  params, identifiers `PageNumber` / `TotalPages`, functions `If/IIf, Sum/Avg/Min/Max/Count, Now, Concat, Format, …`.
- micro-report feeds a designer **document** print by matching caller datasets (`DocHeader`, `DocDetail`)
  to template sources **by name** (`service/designer_template.go` `designerDocumentData`), and a list
  print to the `role="main"` source. So converted source names must stay identical.
- Engine (`src/carmenReportDesigner/engine`) must stay DOM-free (micro-report runs it via report-render).
  The converter is not used by micro-report, but is written DOM-free too so a Node CLI can reuse it.

## Approaches

1. **TS converter invoked from Duplicate, one template at a time — picked.** Pure function
   FRX XML → CarmenReport XML + a conversion report. Person reviews each copy in the designer.
2. CLI converting all 42 at once and importing via backup — rejected: produces 42 half-finished
   templates at once, and Import overwrites on same name.
3. Both — deferred: the DOM-free converter keeps the CLI possible later at low cost.

Document header data (user picked **A**, 2026-11-30): extend the shared engine now so header/footer
bands read one-row sources. Rejected **B** (flag DocHeader refs, engine change later): 24 of 42 copies
would stay visibly incomplete. Rejected **C** (move DocHeader fields into data/group bands): changes
every document's layout.

Header strategy (user picked **A**): bake the injected header into the copy as elements bound to
`[BU.*]` / `[Param.*]`. Rejected **B** (micro-report injects for designer templates too): invisible
in the designer, preview ≠ print, needs a micro-report deploy (blocked by billing), and would double
the header on existing designer templates such as Vendor List Report v2.

## Design

### Converter — `src/carmenReportDesigner/convert/frx/` (new, DOM-free)
`convertFrx(frxXml: string, opts: { dialogXml: string; name: string }): { report: Report; issues: ConversionIssue[] }`
then serialized with the existing `engine/xml/serialize.ts`. Needs a small DOM-free XML reader
(attribute + nesting only; FRX here has no mixed content).

Mapping:

| FastReport | Designer |
|---|---|
| ReportPage PaperWidth/Height/margins (mm) | `Page` width/height/margins (px), orientation from size |
| ReportTitleBand | `reportHeader` |
| PageHeaderBand | `pageHeader` (+ baked injected header, below) |
| ColumnHeaderBand, DataHeaderBand (nested) | `groupHeader` with `repeatOnEveryPage="true"` placed before data (as v2 does) |
| DataBand (+ `<Sort>`) | `data` with `dataSourceId`, `sortExpressions` |
| GroupHeaderBand Condition / GroupFooterBand | `groupHeader groupExpression` / `groupFooter` |
| ReportSummaryBand | `reportFooter` |
| PageFooterBand | `pageFooter` |
| TextObject | `text` — Left/Top/Width/Height, Font (family → Sarabun, size, bold/italic), HorzAlign/VertAlign, Fill.Color, Border.Lines/Color/Width, WordWrap, CanGrow→autoSize |
| PictureObject `DataColumn` | `image` with `dataField` (`ADMIN_Bu.BuLogo` → `[BU.Logo]`) |
| LineObject | `line` (direction from Width/Height = 0) |
| ShapeObject | `rectangle` |
| TableDataSource (not `ADMIN_Bu`) | `DataSource type="json"` same `name`/`id`, fields typed from `DataType`; the DataBand's source gets `role="main"` |
| `Total` (Count/Sum) | `=Count({…})` / `=Sum({…})` on the element that prints it |

Text content:
- static → `content`; `[Src.Field]` → `{Field}`; literal + fields → `=Concat(...)`;
- `[ADMIN_Bu.Name]` → `[BU.Name]`; `[Page#]` → `PageNumber`; `[TotalPages#]` → `TotalPages`; `[Date]` → `=Format(Now(), 'dd/MM/yyyy')`;
- `Format="Number"` → wrap in `Format(..., '#,##0.00')`; `Format="Date"` → `Format(..., 'dd/MM/yyyy')`;
- C# subset (`convert/frx/csharp.ts`, user decision 2026-11-30, after Vendor List's Tax ID / Rating /
  total printed raw C#): literals, `[...]` refs, `( )`, `! -`, `== != < > <= >= && || ?? + - * / %`,
  and `a ? b : c` → `If(a, b, c)`. String/number fields inside it become `({F} ?? '')` / `({F} ?? 0)`
  because FastReport's ConvertNulls hands C# `""`/`0` for null. Each translation records a warning.
- Total whose expression is `[Main.F] != "" ? 1 : 0` → `Count('F', scope)` with a warning (Count
  also counts `""`).
- anything else (method calls, member access, casts) → **unconverted**: keep the original text as
  `content`, red font, and record an issue (band, element name, original text).

Baked injected header (into `pageHeader`, mirroring `injectBuHeader` / `injectFilterSubtitle` geometry):
- BU block top-left: `[BU.HotelName]` 9pt bold, `[BU.CompanyName]` 8pt bold, `=Concat('Branch No: ', [BU.BranchNo])` 8pt;
  existing header objects that overlap rows 2–47px at x < 430 are shifted down, as micro-report does.
- Filter block top-right: one line per Dialog control, `Label: [Param.<Name>]` (ranges as
  `From – To`), parsed from the template's `dialog` XML; `Calculation Method: …` line when the source
  declares a `CalculationMethod` column. Lookups print codes (known limitation, see learning on data layers).
- Revision / QR / file name: not baked — designer printing handles or omits them (builder to confirm, see Open).

### Engine change — one-row sources in every band (decision A)
- `RenderContext` gains `sources?: Record<string, Record<string, any>>`: for every data source that is
  **not** the data band's source and not `type="dataset"`, keyed by source `name`, value = its first row
  (`{}` when empty). Built once per render in `expandBands` / `paginateBands` and passed to every
  band context, including page header/footer (`reportRenderer.ts:454`).
- `formulaEngine` `Field`: after the row lookup misses, a path `Src.rest` whose `Src` is a key of
  `ctx.sources` resolves against that row. Row fields still win; unknown paths still print as today.
- Image `dataField` goes through the same resolution so `{DocHeader.Sig1Image}` / `[BU.Logo]` render.
- Existing templates do not reference `Src.` paths of other sources, so output must not change:
  `bun run check:report-engine` (frozen goldens) must stay green.
- Ship order: backstage PR (engine + converter) → `bun run build:report-render -- --out ../micro-report/report-render`,
  update `REPORT_RENDER_SOURCE` / `REPORT_RENDER_SHA256` in `micro-report/report-render.version`, micro-report PR.
  Until micro-report deploys (currently blocked by billing), designer **preview** in backstage shows
  DocHeader fields but micro-report **prints** of converted documents show them as literals — acceptable
  because copies are created Inactive.
- Engine code stays DOM-free and ES5-safe (no `for…of` over strings/Sets/Maps — tsconfig targets ES5).

### Duplicate integration (extends phase 1)
- When the source's format is `fastreport`, the Duplicate dialog shows a checkbox
  **"Convert to Carmen Report Designer"**, checked by default.
- Checked: run the converter in the browser, show a summary in the dialog — converted element count
  and the list of issues — then Create. Payload = phase-1 payload with `content` = converted XML and
  `template_format: "carmen_report_designer"`; `export_xml`, dialog, source, BU scope etc. copied unchanged.
- The copy is still Inactive / non-default; the user lands on its Edit page in the designer.
- Converter throws (malformed FRX) → error in the dialog, nothing created.

## Calls made by the designer of this doc (overridable)
- Convert checkbox is on by default for FastReport sources (the goal is migrating all of them).
- Unconvertible text keeps the original FRX text in red rather than being blanked.
- Font family is mapped to Sarabun (the only bundled font) regardless of source font; sizes kept.
- Issues are shown in the dialog only (not stored in the template).

## Left to the builder
- DOM-free XML reader details; element ids/zOrder; exact shift algorithm for the BU block.
- Golden tests are skipped by user preference; verify by converting Vendor List Report,
  Stock In Document and one GroupHeader report in the browser and comparing with the FastReport print.

## Settled after builder check
- **Designer cannot print a second source in header/footer bands today.** Page header/footer are laid
  out with no row (`reportRenderer.ts:454-455`); `Field` resolves against the row, then the context,
  which never carries other sources (`formulaEngine.ts:298`); `dataSourceFor` is used by data bands
  only (`reportRenderer.ts:94-101`). Affects `DocHeader.*` text and `DocHeader.Sig1..5Image` in the 24
  document templates. → **user picked A: extend the engine** (see Engine change).
- **Designer print adds no revision / QR / file name** (`micro-report report_service.go:255-271`, ~409-417
  are FastReport-only). Converter call: not baked; listed as one info issue per copy
  ("Revision, QR and file name are not printed by Carmen Report Designer").
- `ADMIN_Bu` mapping (builder's call): the corpus uses only `Name` → `[BU.Name]` and `BuLogo` → `[BU.Logo]`;
  any other `ADMIN_Bu.*` → unconverted issue.
- Dialog → filter block (from the data-layers learning): each control prints `[Param.<ControlName>]`;
  a `…From` / `…To` pair with the same prefix becomes one `Label: [Param.XFrom] – [Param.XTo]` line;
  lookups print codes (known limitation).
- Source names are kept exactly (`DocHeader`, `DocDetail`, list source); the DataBand's source also gets
  `role="main"` (harmless for documents, which micro-report matches by name).
