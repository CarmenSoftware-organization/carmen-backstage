---
title: "Report Designer property panel 'missing data' is missing controls, not lost data; fix with a typed property schema"
author: Thammanoon
date: 2026-12-09
branch: feature/report-property-panel-schema
cost: { minutes: 3, tokens: 40372 }
id: l-7e160bdf
scope: repo
status: active
src: agent
touches:
  - docs/superpowers/specs/2026-12-09-report-property-panel-schema-design.md
---

## Decided
2026-12-09, user picked approach B: describe each element type's simple properties in a schema rendered by one generic renderer; keep bespoke editors (chart series, table/cell, conditional formats, band conditions, subreport, data sources). A mapped type forces every element key to be in the schema or carry a notInPanel reason, so typecheck fails when a new property is forgotten. Multi-select writes are path-based and merged per element.

## Tried and ruled out
- Patching the hand-written panels one by one (A): fastest, but it is how properties went missing in the first place.
- A raw key/value "Advanced" tab (C): visible but unusable.
- An editor for Report.parameters / styles / variables: the converter writes them empty and the engine never reads them for printing (parameter values come from the Dialog XML Param.* and BU.*), so edits would do nothing.

## Watch out
An audit found no save/load loss: unknown keys round-trip through <Extra>. When users say data "disappears" on converted FRX templates, the value is in the file but the panel has no control for it (lineWidth, border width, rectangle borders, printOn, autoSize, barcode/qr dataField). Changing a border style used to reset its width to 1 and its colour to black.

In the code: spec docs/superpowers/specs/2026-12-09-report-property-panel-schema-design.md; panel at src/plugins/reporting/carmenReportDesigner/lib/components/PropertyPanel/; border reset at TextProperties.tsx:36 and CellProperties.tsx:51.
