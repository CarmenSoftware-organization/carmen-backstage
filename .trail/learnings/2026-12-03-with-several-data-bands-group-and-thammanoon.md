---
title: "With several data bands, group and detail bands belong to a data band by their position in the band list"
author: Thammanoon
date: 2026-12-03
branch: feature/report-multiple-data-bands
cost: { minutes: 12, tokens: 86778 }
id: l-cc42c4c7
scope: repo
status: active
replaces: l-0af51f1c
src: agent
touches:
  - docs/report-designer/fastreport-gap-matrix.md
  - src/carmenReportDesigner/convert/frx/bands.ts
  - src/carmenReportDesigner/lib/components/PropertyPanel/DetailBandBinding.tsx
  - src/carmenReportDesigner/lib/components/PropertyPanel/PropertyPanel.tsx
  - src/carmenReportDesigner/store/designerState.ts
  - src/carmenReportDesigner/engine/reportRenderer.ts
---

## Decided
2026-12-03, user decision: multiple data bands per report were built (picked over server-side Excel/CSV and the remaining PDF gaps, though none of the 56 FRX templates on DEV has more than one data band). Data bands print one after another in band order, each looping its own source, FastReport-style. A group header belongs to the next data band below it; a group footer or detail band to the nearest data band above it. With one data band everything belongs to it wherever it sits, so old templates render unchanged. Ungrouped totals, RowNumber and AbsRowNumber count the band's own rows; the report footer still sees the first data band's rows.

## Tried and ruled out
- Plain positional ownership for every data band: the broken-assets golden has a second data band bound to a source the template doesn't declare, and it took the first band's group footer. A data band bound to an undeclared source now owns nothing and prints nothing.

## Watch out
- Band order is now meaning: reordering bands moves a group header/footer to another data band. Adding a data band in the designer inserts it after the last data/detail/group footer band for that reason.
- Data-only Excel/CSV still takes its columns from the first data band; other data bands' rows are squeezed into those columns.
- Server-side printing only gets this after `bun run build:report-render` is vendored into micro-report.

In the code: src/carmenReportDesigner/engine/reportRenderer.ts `dataSectionsOf`, `levelIn`, `groupLevelOf` (now also returns `sectionOf`, used to stop keep-group-together at the next block); store/designerState.ts `addBand`; utils/exportGrid.ts `pagesToDataTable`.
