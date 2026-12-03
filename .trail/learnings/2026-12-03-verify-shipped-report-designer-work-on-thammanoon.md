---
title: "Verify shipped report-designer work on DEV before starting multiple data bands, which no real template needs yet"
author: Thammanoon
date: 2026-12-03
branch: main
cost: { minutes: 1, tokens: 3337 }
id: l-95c59685
scope: repo
status: active
src: agent
touches:
  - src/carmenReportDesigner/lib/components/PropertyPanel/PropertyPanel.css
  - src/carmenReportDesigner/lib/components/PropertyPanel/PropertyPanel.tsx
---

## Decided
2026-12-03, user choice: before the next report-designer feature, deploy and browser-check what already merged (#547–#554). DEV check passed for CSV, Excel data-only, Excel layout (BU.* values now filled), band sort in preview, Check tab, expression editor search + live syntax error, and Shift+arrow nudge.

## Tried and ruled out
- "Multiple data bands" as the next feature: the gap matrix recommends it first, yet the same doc says all 56 FRX templates on DEV have exactly one data band. That conflicts with the agreed rule of ranking gaps by real template usage, so it is not the default next step.
- PDF gaps (table cell vertical align/borders) and server-side Excel/CSV: lower value, Table has 0 template uses, and server export has no customer request.

## Watch out
- The band Sort field input is about 20px wide in the 300px property panel, so typed text is unreadable. Browser automation key presses did not land in it, but insertText did, so whether people can type there is unconfirmed; check by hand.
- The Data Source dropdown says "(0 rows)" while the preview shows rows, because it counts design-time data, not loaded preview data.
- Page navigation, PDF, Can shrink / Print on bottom, and micro-report printing were not checked (the test report has one page).

In the code:
- src/carmenReportDesigner/lib/components/PropertyPanel/PropertyPanel.css:485-500 (.band-sort-row, .band-sort-btn 22px x4)
- src/carmenReportDesigner/lib/components/PropertyPanel/PropertyPanel.tsx:306 (rowsCount(ds.data?.length || 0))
- Test template on DEV: "Vendor List Report v2", sample BU T02; deploy run 47013524454 (main 2fbda751)
