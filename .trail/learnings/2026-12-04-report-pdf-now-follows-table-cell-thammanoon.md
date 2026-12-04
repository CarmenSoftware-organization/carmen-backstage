---
title: Report PDF now follows table cell style and conditional-format borders; nested subreports still deferred
author: Thammanoon
date: 2026-12-04
branch: feature/report-pdf-cell-gaps
cost: { minutes: 7, tokens: 85196 }
id: l-b50820cf
scope: repo
status: active
replaces: l-50dbd6b9
src: agent
touches:
  - docs/report-designer/fastreport-gap-matrix.md
  - src/carmenReportDesigner/engine/fixtures/cell-style.data.json
  - src/carmenReportDesigner/engine/fixtures/cell-style.report.json
  - src/carmenReportDesigner/engine/fixtures/golden/cell-style.json
  - src/carmenReportDesigner/engine/fixtures/golden/conditional.json
  - src/carmenReportDesigner/engine/reportRenderer.ts
  - src/carmenReportDesigner/lib/components/PropertyPanel/ElementProperties.tsx
  - src/carmenReportDesigner/lib/components/Elements/TableContent.tsx
  - src/carmenReportDesigner/lib/components/PropertyPanel/CellProperties.tsx
  - src/carmenReportDesigner/lib/components/TableEditor/TableEditor.tsx
---

## Decided
2026-12-04, user decision: finish gap-matrix #18 after all, reversing the 2026-12-03 decision to skip it (raised mid-run; user chose to finish). PDF and preview honour table cell verticalAlign / borders / wordWrap, and conditional formats apply borders per edge (an edge the format leaves unset keeps the element's own; later formats win per edge). Still true: no stored DEV template uses tables, conditional formatting or subreports, so this helps templates built later.
2026-12-04, from the final review: the conditional-format panel shows border rows only for text and rectangle elements. The engine copies cf.borders onto any element, but the PDF draws element-level borders only for those two types; a table, image or barcode would accept the setting and print nothing.

## Tried and ruled out
Subreport nested to a 2nd level: needs the host to pass grandchild sources (micro-report work); moved to P2.

## Watch out
The golden `conditional` fixture already carried cf4.borders that the engine ignored; it moved (4 rows, bottom border) when borders were applied — expected, not a regression.

In the code: src/carmenReportDesigner/engine/pdf/table.ts drawTable, engine/reportRenderer.ts applyConditionalFormatting, lib/components/Elements/TableContent.tsx previewTextStyle, lib/components/PropertyPanel/ElementProperties.tsx patchFormatBorder, engine/fixtures/cell-style.*
If another element type starts drawing el.borders in the PDF, widen the panel check too. Table cells have their own per-cell borders, separate from element borders.

In the code: src/carmenReportDesigner/lib/components/PropertyPanel/ElementProperties.tsx formatsCanBorder; engine/pdf/index.ts drawBorders calls in the rectangle and text cases.
