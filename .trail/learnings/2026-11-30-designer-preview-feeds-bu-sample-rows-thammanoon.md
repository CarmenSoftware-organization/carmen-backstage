---
title: "Designer preview feeds BU sample rows to an empty template source at preview time, never into the saved template"
author: Thammanoon
date: 2026-11-30
branch: fix/designer-preview-sample-data
cost: { minutes: 6, tokens: 180780 }
id: l-9c5c0d5d
scope: repo
status: active
src: agent
touches:
  - docs/superpowers/specs/2026-11-30-designer-preview-sample-data-design.md
  - src/pages/ReportTemplateEdit.tsx
  - docs/superpowers/plans/2026-11-30-designer-preview-sample-data.md
  - src/carmenReportDesigner/core/reportCore.ts
  - src/utils/designerReport.ts
---

## Decided
2026-11-30, user picked: the Carmen Report Designer preview binds the BU sample from designer-sources to the template's own data source using micro-report's rule (name, then id, else the first source for list templates). Rows are resolved only at preview time through the host hook. The template's binding and source type stay as they are.

## Tried and ruled out
- Writing the sample rows into the template's json source when the designer opens. The XML serializer writes a json source's data as <Data>, so Save would persist real BU rows into content, versions and backups.
- Having the user add the BU source and rebind the band by hand. That has to be done per template and changes the saved binding.

## Watch out
- The print worked while the preview was empty. micro-report's designerListData falls back to the first source, and the designer had no such rule. designer-sources returns the source keyed after source_name (e.g. f_vendor_list), while converted templates bind to a json source with their own name (e.g. VendorList) and no rows.
- report-render (micro-report) calls engine/paginate directly and never goes through core/reportCore loadRows. A preview-only change belongs in loadRows, not in engine/.

In the code: src/carmenReportDesigner/core/reportCore.ts loadRows, lib/host.tsx HostDataSource.previewFor, lib/CarmenReportDesigner.tsx resolveHostData, src/utils/designerReport.ts bindPreviewSources; micro-report service/designer_template.go designerListData. Plan: docs/superpowers/plans/2026-11-30-designer-preview-sample-data.md
