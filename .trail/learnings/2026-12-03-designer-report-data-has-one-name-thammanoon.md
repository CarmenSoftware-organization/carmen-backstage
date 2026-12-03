---
title: "Designer report data has one name per layer: Param., BU., Report., the main source, and extra query sources kept in the template XML"
author: Thammanoon
date: 2026-12-03
branch: feature/report-qr-revision
cost: { minutes: 30, tokens: 142640 }
id: l-63516e62
scope: repo
status: active
replaces: l-af688d88
src: agent
touches:
  - docs/superpowers/plans/2026-12-03-report-qr-revision.md
  - docs/superpowers/specs/2026-12-03-report-qr-revision-design.md
  - src/carmenReportDesigner/convert/frx/qrRevision.ts
  - docs/report-designer/fastreport-gap-matrix.md
  - src/carmenReportDesigner/convert/frx/convertFrx.ts
  - src/carmenReportDesigner/convert/frx/elements.ts
  - src/carmenReportDesigner/convert/frx/printHeader.ts
  - src/carmenReportDesigner/engine/params.ts
---

## Decided
2026-11-30, user decisions while rethinking "Data Source" on Report Template Edit (one dataset had three names: source_name, the XML's embedded json source, and the host source):
- Layers: (1) Dialog parameters `[Param.<ControlName>]`, (2) BU information `[BU.HotelName]` etc., (3) the main datasource = the template's source_name that loops the data band, (4) extra sources the designer adds, real queries against the BU schema, rendered master-detail.
- 2026-12-03 addition: a fifth namespace `Report.*` (`[Report.QrLink]`, `[Report.Revision]`) carries print facts micro-report knows and the template does not: the record link for the QR and the template revision stamp. Like Param./BU. they are resolved at render time only, never stored in content, and an absent `Report.*` key reads as "".
- Approach A: extra-source definitions live in the template XML (`<DataSource type="query" …>`), not in a new backend table.
- Lookup parameters print codes, not names (names can come later).
- An extra source points at another list report template by id; its rows come through the same micro-data dataset path as the main source. Preview shows extra-source rows only from the saved template, so the gateway stays unchanged.
2026-12-03, user decision (approach A): FastReport prints get a record QR (top-right of the first header band) and a gray "Rev. x.y (dd/MM/yyyy)" after "Print On" injected by micro-report at print time. For Carmen-format templates the FRX converter bakes both in as ordinary elements: a qrcode named QrLink bound to [Report.QrLink] in free top-right header space, and a gray text TxtRevision = [Report.Revision] right of the Print-On text. micro-report sends both values as render params. People really scan the QR on paper, so losing it on conversion was not acceptable.

## Tried and ruled out
- A `tb_report_template_source` table: 3 repos plus a migration, and it would drift from the XML bands.
- Subreports pointing to other templates: much heavier than a detail band; two templates per report.
- Bare `[DateFrom]` names: the engine reads `[X]` from parameters BEFORE the row, so an existing `[Status]` column binding would silently switch to the Dialog value once params are sent. Same reason `Report.*` is prefixed.
- Letting the XML name any view/function/procedure: a new SQL-execution path.
- Previewing unsaved extra sources: needs a backend change plus deploy ordering.
- Engine injects at print time like the Go code: duplicates ~380 lines of free-space logic, invisible and immovable in the designer, preview ≠ print. Same reason the BU/filter header is baked (earlier learning).
- Only exposing the params and letting designers place elements: 56 templates would lose the QR until edited by hand.
- Narrowing the Print-On element to make room for the stamp: width is estimated without font metrics, and FRX text wraps by default, so the date could wrap and be clipped. The Print-On element is never edited; the stamp may overlap its box only when the box is invisible.

## Watch out
- The engine was built around one data band; master-detail changes micro-report prints too: run the goldens and re-vendor report-render.
- A failing extra source fails the whole print on purpose.
- A new param namespace must ship micro-report (re-vendored report-render) BEFORE templates that use it: the old vendored engine prints an absent param literally, e.g. a QR encoding `[Report.QrLink]`.

In the code:
- src/carmenReportDesigner/engine/params.ts (BU_PARAM_KEYS, REPORT_PARAM_KEYS), utils/formulaEngine.ts (absent Report.* → ""), engine/reportRenderer.ts expandBands, cli/report-render.ts --params
- micro-report service/designer_params.go buKeys/reportParams, service/designer_template.go designerListData, service/template_filter_inject.go parseDialogDefs/resolveFilterValue, service/report_service.go buildRowsForTemplate
- carmen-turborepo-backend apps/backend-gateway/src/application/reports/reports.service.ts designerSources
- Deploy micro-report (new report-render) BEFORE backstage, and don't convert templates until it is live: the old vendored engine prints `[Report.QrLink]` literally.
- QR only on single-record prints: list path only with PrintSingle, document path when a link is passed, never on the emailed PDF.
- Placement is computed at convert time (a data-field text counts as its whole box), so it is more conservative than the Go version; on DEV 54/56 got a QR and a stamp, 2 got an info note. Templates converted before this change need re-conversion.
- An empty QR value now prints nothing (the https://example.com fallback is only for a QR element with no value at all).

In the code: src/carmenReportDesigner/convert/frx/qrRevision.ts bakeQrAndRevision; engine/params.ts REPORT_PARAM_KEYS; engine/pdf/index.ts qrcode case; micro-report service/designer_params.go reportParams, service/template_report_revision.go revisionStamp, service/designer_render.go viewDesignerList/designerDocumentPDF. Go reference geometry: micro-report service/template_qr_link.go.
