---
title: "The designer's data preview opens as a wide dialog from each source in the Data tab, and reads rows the same way the report preview does"
author: Thammanoon
date: 2026-11-30
branch: main
cost: { minutes: 4, tokens: 67142 }
id: l-6beb27b3
scope: repo
status: active
src: agent
touches:
  - src/carmenReportDesigner/lib/components/Canvas/Canvas.css
  - src/carmenReportDesigner/core/reportCore.ts
  - src/carmenReportDesigner/lib/components/PropertyPanel/DataPreviewDialog.tsx
  - src/carmenReportDesigner/lib/components/PropertyPanel/DataSourcePanel.tsx
---

## Decided
2026-11-30, user picked: each data source card in the Carmen Report Designer's Data tab gets a "Preview data" button that opens a wide dialog showing that source's rows as a table. Rows come through the same loader the preview render uses, so the table shows exactly what the data band will repeat over (embedded json rows, else the host's preview rows; host/dataset via the host; api/database via the registry). Nothing is written into the template.

## Tried and ruled out
- A "Data" toggle in the ribbon's Preview tab that swaps the page for a table: only covers the main source, and hides the rendered page you are comparing against.
- An inline table under each source in the dock: the dock is ~200px wide, so a real table mostly scrolls sideways. The old 3-row × 5-column inline mini table is still there for json sources with embedded rows.

## Watch out
- The dialog is the host app's Radix Dialog, portalled outside `.rd-root`, so style it with app Tailwind tokens, not the designer's `--c-*` variables.
- Escape closes only the dialog; checked in the browser that the designer stays open.
- Capped at 500 drawn rows; the description says "First 500 of N rows".

In the code: `loadSourceRows(ds, opts)` exported from src/carmenReportDesigner/core/reportCore.ts (loadRows now maps over it); dialog in lib/components/PropertyPanel/DataPreviewDialog.tsx; button `.ds-preview-btn` in DataSourcePanel.tsx / PropertyPanel.css; i18n keys `props.previewData*` in i18n/en.ts and th.ts.
