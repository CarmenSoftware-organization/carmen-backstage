---
title: "Designer report data is four layers with one name each: Param., BU., the main source, and extra query sources kept in the template XML"
author: Thammanoon
date: 2026-11-30
branch: feature/report-data-layers-part1
cost: { minutes: 6, tokens: 46919 }
id: l-af688d88
scope: repo
status: active
src: agent
touches:
  - src/carmenReportDesigner/engine/reportRenderer.ts
  - src/carmenReportDesigner/cli/report-render.ts
  - docs/superpowers/specs/2026-11-30-report-data-layers-part1-bu-params-design.md
  - docs/superpowers/specs/2026-11-30-report-data-layers-part3-dataset-detail-design.md
  - src/carmenReportDesigner/i18n/en.ts
  - src/carmenReportDesigner/i18n/th.ts
  - src/carmenReportDesigner/lib/CarmenReportDesigner.tsx
  - src/carmenReportDesigner/lib/components/PropertyPanel/DataSourcePanel.tsx
  - src/carmenReportDesigner/lib/host.tsx
  - src/pages/ReportTemplateEdit.tsx
---

## Decided
2026-11-30, user decisions while rethinking "Data Source" on Report Template Edit (one dataset had three names: source_name, the XML's embedded json source, and the host source):
- Four layers: (1) Dialog parameters, (2) BU information, (3) the main datasource = the template's source_name that loops the data band, (4) extra sources the designer adds, which are real queries against the BU schema, rendered master-detail.
- Approach A: extra-source definitions live in the template XML (`<DataSource type="query" …>`), not in a new backend table.
- Dialog parameters print as `[Param.<ControlName>]` and BU fields as `[BU.HotelName]`, etc. Both are resolved at render time only and never stored in content.
- Lookup parameters print codes, not names (names can come later).
2026-11-30, user choices for master-detail data in Carmen Report Designer:
- An extra source points at another list report template by id, and its rows come through the same micro-data dataset path as the main source.
- Preview shows extra-source rows only from the saved template, so the gateway stays unchanged.

## Tried and ruled out
- A `tb_report_template_source` table: it needs 3 repos plus a migration, and it would drift from the XML bands, which is the naming confusion all over again.
- Subreports that point to other templates: much heavier than a detail band, and the designer would have to maintain two templates per report.
- Bare `[DateFrom]` names: the engine reads `[X]` from parameters BEFORE the row, so an existing `[Status]` column binding would silently switch to the Dialog value once params are sent.
- Letting the XML name any view/function/procedure: that needs a new micro-data endpoint that runs object names taken from template content. Rejected as a new SQL-execution path.
- Previewing unsaved extra sources: the gateway forwards only template_id/report_group/template_type/filters to designer-sources, so this would need a backend change plus deploy ordering.

## Watch out
- The engine was built around one data band (`bands.find(type === "data")`). Any master-detail work changes micro-report prints too: run the goldens and re-vendor report-render.

In the code:
- src/carmenReportDesigner/engine/reportRenderer.ts expandBands
- src/carmenReportDesigner/cli/report-render.ts --params
- micro-report service/designer_template.go designerListData, service/template_filter_inject.go parseDialogDefs/resolveFilterValue
- docs/superpowers/specs/2026-11-30-report-data-layers-part1-bu-params-design.md
- A failing extra source fails the whole print on purpose: a master-detail document missing its children is worse than no document.

- micro-report service/report_service.go buildRowsForTemplate (reused for extra sources)
- carmen-turborepo-backend apps/backend-gateway/src/application/reports/reports.service.ts designerSources (picks body fields)
- docs/superpowers/specs/2026-11-30-report-data-layers-part3-dataset-detail-design.md
