---
title: "An empty designer preview on DEV usually means the sample BU is outside the template's BU scope, not a broken data source"
author: Thammanoon
date: 2026-12-03
branch: fix/report-export-preview-data
cost: { minutes: 8, tokens: 250613 }
id: l-00c11790
scope: repo
status: active
src: agent
touches:
  - src/carmenReportDesigner/lib/components/Ribbon/useFileActions.ts
  - src/carmenReportDesigner/utils/exportGrid.ts
  - src/i18n/en.ts
  - src/i18n/th.ts
  - src/pages/ReportTemplateEdit.tsx
---

## Watch out
Checking #553 on DEV (2026-12-03), "Vendor List Report v2" opened in the designer with zero rows. Looked like an export/data bug; it was not. The template's Business Unit Scope was "Only selected: ZEBRA (AVG) T02" and the sample BU was BLFIFO, so micro-report answered 403 REPORT_TEMPLATE_UNAVAILABLE and the designer opened without sources. Picking T02 gave 20 real rows.
Before debugging an empty preview, compare the "Sample data from" BU with the template's BU scope and Calculation Method.

Exports must paginate with the same inputs as the Canvas preview (hostData, locale, previewParameters, loadSubreport). Before PR #554 they skipped previewParameters, so every Param.* / BU.* text was blank in PDF/Excel/CSV while the preview looked right — unit tests did not catch it because no export test feeds parameters.

## In the code
- micro-report controller/availability.go writes the 403; the gateway (reports.service.ts request()) passes `code` through.
- src/pages/ReportTemplateEdit.tsx maps it to `designer.sourcesUnavailableForBu`.
- src/carmenReportDesigner/lib/components/Ribbon/useFileActions.ts `renderOpts`.
