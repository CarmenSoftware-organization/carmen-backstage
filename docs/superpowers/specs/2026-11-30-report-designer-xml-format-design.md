# Report Designer XML storage + `template_format` field — design

Date: 2026-11-30 · Repos: `carmen-turborepo-backend`, `micro-report`, `carmen-backstage`

## Intent

Report Designer templates are stored today as the designer's raw JSON in
`tb_report_template.content`. People who maintain templates edit that text by hand in the
Content tab, and the JSON is hard to read and edit:

- elements are not inside their band — a band lists element ids
  (`"elements": ["rh", "im_gif"]`) and the element bodies sit in a separate flat map, so
  editing one header means jumping around the file;
- every element is ~30 lines: `font` / `borders` exploded field by field, defaults
  (`rotation: 0`, `locked: false`, `visible: true`) written out everywhere.

The user wants designer templates **stored** as a readable XML dialect (user choice, option B
— not a view-only translation), and an explicit field on the template saying which format it
uses, instead of every reader sniffing the content.

## Goals

1. `content` of a designer template is a readable XML document: elements nested in their band,
   scalar properties as attributes, defaults omitted.
2. New column `tb_report_template.template_format`: `fastreport` | `carmen_report_designer`.
3. Everything that today sniffs content (`contentKind` in backstage,
   `isDesignerTemplate` in micro-report) decides by `template_format` instead.
4. The designer, the Content-tab editor, the in-browser preview/PDF, and micro-report's
   `report-render` all read the same XML through one parser.

## Non-goals

- Converting designer reports to/from FastReport `.frx`. The two formats stay separate.
- Changing the FastReport path in micro-report (`injectQrLink`, `injectReportRevision`, …).
- Changing the designer's in-memory `Report` type or its JSON fixtures/goldens.
- Changing `dialog` or `export_xml`.

## Anti-goals (a failure even if it "works")

- **Lossy round trip.** `parse(serialize(report))` must deep-equal `report` (after default
  normalisation). A template that opens and saves must print identically.
- A designer template that micro-report silently sends down the FastReport path (or the
  reverse) because the field and the content disagree.
- A second full XML parser written in Go that drifts from the TS one. (Go reading only the
  `<DataSources>` ids/names with `encoding/xml` is allowed — see §3.)

## Constraints

- The engine in `src/reportDesigner/engine/` must stay **DOM-free**: micro-report runs it as
  `report-render.mjs` under Node. So no `DOMParser` / `XMLSerializer` in the serializer/parser;
  use a small hand-written tokenizer, or ask before adding a library (CLAUDE.md rule 6).
- backstage `tsconfig` targets ES5 without `downlevelIteration`: no `for…of` over strings,
  Sets, Maps or typed arrays in engine/CLI code (see the trail learning of 2026-11-29).
- After touching the engine: `bun run check:report-engine`, then
  `bun run build:report-render -- --out ../micro-report/report-render` and bump
  micro-report's `report-render.version`.
- Deploy order: backend (column + DTOs) → micro-report → backstage. backstage must tolerate the
  field being absent (old backend) by falling back to today's content sniffing.
- Currently blocked externally: GitHub Actions billing (backend/micro-report deploys) and DEV
  host lacking Node ≥18 for `report-render`. Shipping code is not blocked; printing on DEV is.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | Show/edit XML in the Content tab, keep storing JSON | backstage-only, no deploys; but the DB, backups and versions still hold JSON |
| **B (chosen)** | **Store designer XML in `content`; add `template_format`** | readable everywhere; touches 3 repos and needs `report-render` to parse XML |
| C | Keep JSON, make it compact (nest elements, drop defaults) | cheapest, but still JSON, which the user finds harder to edit |

User picked B and added the `template_format` field.

## Decisions made with the user

- Storage format for designer templates is XML (B).
- New field `template_format` with values `fastreport` | `carmen_report_designer`.
- **Format is chosen at create time only, then locked** (option 3). The Edit page shows it
  read-only for existing templates; the API rejects a change on update.

## Design

### 1. XML dialect (backstage, `src/reportDesigner/engine/xml/`)

Shape (illustrative — final element/attribute names are the builder's, see "Left to the
builder"):

```xml
<?xml version="1.0" encoding="utf-8"?>
<CarmenReport name="images" version="1.0.0">
  <Page width="794" height="1123" orientation="portrait" margin="40" />
  <DataSources>…</DataSources>
  <Band type="reportHeader" height="28">
    <Text name="rh" x="0" y="2" width="600" height="22"
          font="helvetica 11 bold" color="#222222">Images: data URI, 404 URL, dataField</Text>
  </Band>
  <Band type="data" height="90" dataSource="im">
    <Image name="im_gif" x="…" y="…" width="…" height="…" src="…" />
  </Band>
</CarmenReport>
```

Rules:

- Root element is **`<CarmenReport>`, never `<Report>`** — FastReport `.frx` files already use
  `<Report>` as their root, and the content sniff (fallback when `template_format` is absent)
  tells the two apart by root name. Fixed; not left to the builder. one child per band in band order; each element nested in the band that
  lists it, in that band's `elements` order. Element ids that no band references are kept in a
  trailing `<Unplaced>` block so nothing is dropped.
- Scalars → attributes. Free text (`Text.content`) → element text. Structured values that do
  not flatten cleanly (table cells, chart series, crosstab config, conditional formats) →
  child elements.
- A value equal to its default is omitted on write and restored on read. The default table
  lives next to `elementFactory.ts` defaults so the two cannot drift.
- Escaping: `& < > " '` in attributes and text; preserve whitespace in text content.

API (pure, DOM-free):

```ts
serializeReportXml(report: Report): string
parseReportXml(xml: string): Report            // throws ReportXmlError {line, column, message}
parseReportContent(content: string): Report    // XML, or legacy designer JSON
```

`parseReportContent` accepts both, so templates already saved as JSON (e.g. Vendor List
Report v2 on DEV) keep working and become XML on their next save.

Tests: round-trip every fixture in `engine/fixtures/*.report.json`
(`parse(serialize(r))` deep-equals the normalised `r`), and the pagination goldens stay green
when the CLI is fed the XML form.

### 2. Backend (`carmen-turborepo-backend`)

- Prisma (`packages/prisma-shared-schema-backstage`): `template_format String
  @default("fastreport") @db.VarChar(20)` on `tb_report_template`.
- Migration: add column; backfill `carmen_report_designer` for rows whose `content` (trimmed) starts
  with `{` and parses as JSON with an array `bands` (same rule as today's sniffers).
  `fastreport` for the rest.
- Create/update validate that `content` agrees with `template_format` (light check, not a full
  parse): `carmen_report_designer` → empty, `<CarmenReport` root, or legacy designer JSON;
  `fastreport` → empty or anything else. Mismatch → 400.
- The migration prints how many rows it set to each value, so malformed JSON that fell to
  `fastreport` is visible (it already takes the FastReport path today — no behaviour change).
- Versions: add `template_format` to `SNAPSHOT_FIELDS`. **Restore and import never change the
  format**: a snapshot without the field (written before it existed) or with the same value
  restores normally; a snapshot whose format differs from the template is rejected (400).
- DTOs/swagger (`backend-gateway/.../report-template.dto.ts`,
  `backstage_report-templates` controller + swagger, micro-cluster report-template service and
  interface, `report-template-version.ts` snapshot): add the field. Create accepts it (default
  `fastreport`); **update rejects a value different from the stored one** (400).
- Run the backend-v2 audit gates locally before push.

### 3. micro-report (Go)

- `model/template.go`: `TemplateFormat string gorm:"column:template_format"`.
- `isDesignerTemplate(content)` → a method/func on the template that uses `TemplateFormat`
  when non-empty, and falls back to the content sniff only when it is empty (keeps working if
  micro-report ships before the migration runs).
- `designerSources(content)` (`service/designer_template.go`) today `json.Unmarshal`s
  `dataSources[].{id,name}` to map request datasets to sources — with XML it would silently
  return nothing and every row would go unmapped. Replace it with: XML → `encoding/xml` reading
  only `<DataSources>` children's `id`/`name`; legacy JSON → the current unmarshal. Test both,
  plus "no sources" and "malformed" (must error loudly, not map nothing silently).
- `report-render` receives `content` unchanged, no new flag: the CLI calls
  `parseReportContent`, which detects XML vs legacy JSON itself. The bump of
  `report-render.version` is additive (old JSON input still works). The temp-file write in
  `designer_render.go` must stop assuming JSON (file extension / "strict JSON" comment).
- Seed loader/export (`db/seed/`): carry `template_format`.
- Ship the rebuilt `report-render` + bumped `report-render.version` in the same PR.

### 4. backstage

- Types: `template_format?: 'fastreport' | 'carmen_report_designer'` on the report template type
  (`src/types/index.ts`, optional per rule 11).
- `contentKind` → `templateFormat(template)`: field when present, sniff as fallback. The sniff
  (backstage and micro-report alike) recognises `<CarmenReport` root and legacy designer JSON
  as `carmen_report_designer`; everything else is `fastreport`.
- Report Template Edit:
  - New template: a required "Template format" select (FastReport / Carmen Report Designer).
  - Existing template: shown read-only (badge/text), never editable.
  - Designer tab shown only for `carmen_report_designer`. Content tab: `XmlEditor` in xml mode for
    both formats (the JSON mode from #517 is no longer used for designer content; keep the
    prop if other callers need it, otherwise remove).
  - `ReportDesignerOverlay`: `initialContent` parsed with `parseReportContent`; `onChange`
    emits `serializeReportXml`.
  - Validation of the Content tab for `carmen_report_designer`: `parseReportXml` errors surface as
    the tab's `hasError` with line/column.
- Management list: optional Format column/filter (builder's call whether to include now).
- Backup/import (`reportTemplateBackup.ts`, `ReportTemplateImportDialog.tsx`) and the
  versions sheet carry `template_format`; importing a backup without it falls back to the
  sniff.
- i18n keys in `en` and `th` for the new label/options/read-only hint.

### Deploy order

1. Backend PR (column + DTOs + update guard) → migrate DEV.
2. micro-report PR (field + fallback + new `report-render`).
3. backstage PR (UI + serializer). The fe-license-fixture / merge-order gates still apply.

## Calls made after the builder check (not the user's — review)

- Go reads `<DataSources>` with `encoding/xml` instead of moving the mapping into the CLI.
- Root element `<CarmenReport>` so the sniff can tell it from `.frx`'s `<Report>`.
- Backend validates content against format on create/update.
- Restore/import never change format; old snapshots without the field restore normally.
- `report-render` detects XML vs JSON itself; no CLI flag.

## Left to the builder

- Exact element/attribute names (other than the `<CarmenReport>` root) and which nested structures become child elements, as long as
  the round-trip and default-omission rules hold.
- Tokenizer implementation (hand-written preferred; a dependency needs the user's OK).
- Whether the list page gets a Format column in this pass.
- Whether to keep `XmlEditor`'s `format="json"` prop.
