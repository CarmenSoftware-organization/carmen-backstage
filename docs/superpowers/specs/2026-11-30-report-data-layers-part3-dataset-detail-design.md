# Report data layers — Part 3: extra dataset sources + master-detail band

Date: 2026-11-30 · Size: project (2 repos: carmen-backstage, micro-report) · Part 3 of 3
Builds on Parts 1-2. Same branch `feature/report-data-layers-part1` in both repos.

## Why

Layer 4 of the user's model: the report designer can add data sources of its own, which are real data
from the BU, printed **master-detail**: under each main row, its own child rows (e.g. each vendor, then its
open invoices).

## User decisions (2026-11-30)

- Approach A: definitions live in the template XML.
- Master-detail (option 2), not only independent sources.
- **An extra source reuses a registered dataset:** it points at another report template, and its rows come from
  that template's dataset through micro-data, the same path as the main source. There is no ad-hoc SQL path.
- **The Preview shows extra-source rows only after the template is saved.** micro-report reads the saved
  content. There is no gateway or backend change.

## What exists (verified)

- Main rows: `ReportService.buildRowsForTemplate(ctx, tmpl, buCode, filters)` → `resolveReportDef` →
  `datasetClient.Execute(key, …)` → micro-data `/api/datasets/execute` (micro-report `service/report_service.go:707`).
  micro-data also has `ExecuteByName`. Its datasets are built from `tb_report_template` rows.
- The engine renders exactly one `data` band (`expandBands`, `bands.find(type === "data")`). There is no
  master-detail. `subreport` is a stub.
- The gateway forwards only `template_id`, `report_group`, `template_type` and `filters` to designer-sources
  (`reports.service.ts:585`).

## Design

### Template XML (engine types + xml parse/serialize)

- New source type: `<DataSource id="…" name="…" type="dataset" datasetTemplateId="<report template uuid>">`, with
  `<Field>` children as usual and never `<Data>`. TS: `DataSource.type` gains `"dataset"`, plus
  `datasetTemplateId?: string`. Referencing by template **id** (not name) survives renames.
- New band type `detail`: `Band.type` gains `"detail"`, with new optional `masterField?: string` and
  `childField?: string`. A detail band uses the existing `dataSourceId` for its child source. These attributes
  round-trip through parse and serialize.

### Engine (`expandBands`)

- After each main data row is pushed, each visible `detail` band (in band order, `printIf` respected) pushes one
  rendered band per child row: rows of `dataSourceId` where `String(child[childField]) === String(master[masterField])`.
  Index the child rows once per band (a `Map<string, Row[]>`), never a scan per master row.
- A detail band's `renderContext` is the data band's, plus `parameters`, so Part 1 params work.
- A detail band with no `dataSourceId`, `masterField` or `childField` renders nothing.
- No detail band means byte-identical output (`check:report-engine` green).
- Group headers and footers keep working around the data row plus its details. Details sit inside the master
  row's group.

### micro-report (print)

- `viewDesignerList`: for every source with `type="dataset"` (parse with the existing `designerSources` XML
  reader, extended with `type` and `datasetTemplateId`), load that template, call the existing
  `buildRowsForTemplate(ctx, refTmpl, buCode, filters)` with the **same print filters**, convert to rows exactly as
  the main path does, and put them in `data[source.id]`.
- Limits: at most 5 dataset sources per template. A source referencing the template itself is refused.
- **Failure fails the print** with a clear error naming the source: a missing or non-list template, or a dataset
  error. *(controller ruling: a master-detail report silently missing its children is a wrong financial
  document, which is worse than no document.)*
- Document prints (`designerDocumentPDF`) are out of scope: they keep caller-supplied datasets only.
- Re-vendor report-render.

### micro-report (designer-sources, preview)

- For list templates with a `template_id`: read the **saved** content and add one `DesignerSource` per dataset
  source: `Key = source.id`, `Name = source.name`, fields from the sample, sample = first 200 rows run with the
  request's filters. *(200, so children can match the main sample's 20 rows more often. My call.)* A failure
  gives no sample for that source and a `note`. Preview never fails.

### Designer

- **Data panel, "Add dataset source":** the host passes `datasetOptions: { id: string; name: string }[]`, the
  list templates other than this one. The user picks one and the designer adds
  `{ id: <new id>, name: <template name>, type: "dataset", datasetTemplateId, fields: [] }`. A muted hint says
  "Save the page and reopen the designer to see its fields and rows" (TH equivalent).
- Preview rows for `dataset` sources come from the host sample with `key === ds.id` (`loadRows`: treat
  `dataset` like `host`). Fields arrive with the sample: when a dataset source has no fields and the host sample
  has some, fill them on open, the same way host fields are copied.
- **Detail band:** offered in the band management "Add band" list as "Detail". The band's properties show a
  source select (dataset sources only), plus "Master field" (main source fields) and "Child field" (the chosen
  source's fields).
- **Page:** on designer open, fetch the list-template options once with the existing report-template list
  service (`template_type=list`, excluding the current id, `perpage` big enough or paged). A fetch failure gives
  an empty list and a toast; the designer still opens.

## Non-goals

- No ad-hoc SQL, no new micro-data endpoint, no gateway change.
- No nested detail (detail of detail). No detail in form templates.
- No preview of unsaved dataset sources.

## Anti-goals

- Never write sample rows into content.
- Existing templates print byte-identical.

## Left to the builder

Component placement, i18n keys, Go helper names, exact row conversion reuse. Tests skipped per the user's
standing preference. Run type-check, lint, `check:report-engine`, `go build/vet/test`.
