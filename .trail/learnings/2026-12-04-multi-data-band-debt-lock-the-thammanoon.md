---
title: "Multi-data-band debt: lock the behaviour with a golden, delete the unused chunked renderer, and leave the data-only export fix until a template needs it"
author: Thammanoon
date: 2026-12-04
branch: test/report-multi-data-band-golden
cost: { minutes: 3, tokens: 52742 }
id: l-976d7b9e
scope: repo
status: active
src: agent
touches:
  - docs/report-designer/fastreport-gap-matrix.md
  - src/carmenReportDesigner/engine/fixtures/golden/multi-data-band.json
  - src/carmenReportDesigner/engine/fixtures/multi-data-band.data.json
  - src/carmenReportDesigner/engine/fixtures/multi-data-band.report.json
  - src/carmenReportDesigner/engine/reportRenderer.ts
---

## Decided
On 2026-12-04 the user chose this order for the leftover multi-data-band work. First add a golden fixture that freezes the engine's multi-data-band rules. Then delete the chunk-by-chunk renderer, because nothing calls it: not the designer, the Viewer or the CLI.

## Tried and ruled out
- Fixing the data-only Excel/CSV export so each data band gets its own columns. It is a real bug: rows from later data bands are squeezed into the first band's columns, and the server Excel export goes through the same path. It was left for now because all 56 FastReport templates on DEV have only one data band. Do it when a template with several data bands shows up.
- Making the chunked renderer chunk several data bands. It had no callers, so the work would have bought nothing.

## Watch out
- `RowNumber` and `AbsRowNumber` are identifiers, not functions. Write `=AbsRowNumber`. Writing `=RowNumber()` prints "[Unknown function: RowNumber]".
- The async render helpers (`renderReportAsync`, `resolveBandDataAsync`) are also uncalled and were kept. Delete them only if the user asks.
- Removing engine code that the CLI doesn't use leaves the report-render bundle hash unchanged. Compare it with micro-report's pin before deciding a re-vendor is needed.

In the code:
- Golden: src/carmenReportDesigner/engine/fixtures/multi-data-band.{report,data}.json and golden/multi-data-band.json. Regenerate with `bun run check:report-engine --update multi-data-band`.
- Export bug: utils/exportGrid.ts `pagesToDataTable`, which takes its columns from the first data band only.
- Bundle hash check: `bun run build:report-render -- --out <dir>`, then compare its sha256 with REPORT_RENDER_SHA256 in ../micro-report/report-render.version.
