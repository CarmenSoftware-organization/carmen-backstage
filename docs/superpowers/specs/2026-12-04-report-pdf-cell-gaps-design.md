# Report PDF: table cell style + conditional borders (gap matrix #18)

Date: 2026-12-04 · Status: approved by user · Size: small change

## Intent

The designer lets users set a table cell's vertical alignment, borders and word wrap, and a
conditional format's borders, but the PDF ignores them, so what prints differs from what was
set up. Close that gap so the PDF (and the preview, which mirrors the PDF) follows those settings.

## Current state

- `src/carmenReportDesigner/engine/pdf/table.ts:77-101` (`drawTable`) always draws a fixed grey grid
  (`#d0d5dd`), places text with `baseline: b.y + b.h / 2 + size / 3` (centre, ignores
  `verticalAlign`) and `drawText` wraps by default (ignores `wordWrap`); `cell.borders` is never read.
- Preview `lib/components/Elements/TableContent.tsx` `previewTextStyle` deliberately mirrors that
  PDF behaviour (ignores verticalAlign, always wraps). Design mode honours the settings.
- `wordWrap` undefined is read three ways: design canvas / `CellProperties` switch = no wrap
  (`?? false`); PDF and auto-grow measuring (`cell.wordWrap !== false`) = wrap.
- `engine/reportRenderer.ts` `applyConditionalFormatting` copies backgroundColor + font only; PDF text
  elements already draw `el.borders` (`engine/pdf/index.ts` `drawBorders`). The conditional-format UI in
  `lib/components/PropertyPanel/ElementProperties.tsx` has no borders control, and the FRX converter
  never sets one.

## Goals

1. PDF table cell: honour `verticalAlign` (top / middle / bottom, using top/bottom padding), draw
   `cell.borders` with `drawBorders` on top of the grid line, and `wordWrap === false` → no wrapping.
2. Preview table cell matches the PDF for the same three settings.
3. `wordWrap` undefined means **wrap** everywhere (PDF today, auto-grow today); the panel switch and the
   design canvas read it the same way (`!== false`). Existing templates print exactly as before.
4. Conditional formats: `applyConditionalFormatting` merges `cf.borders` per edge onto the element; the
   conditional-format row in the panel gets a borders control (reuse `BorderEdit`).
5. Golden coverage: a table fixture exercising verticalAlign/borders/wordWrap; `bun run check:report-engine`
   green; rebuild/vendor `report-render` into micro-report afterwards.

## Non-goals

- Subreport nested to level 2 (moved to P2: needs the host to supply grandchild sources, likely
  micro-report changes, and 0 of 56 DEV FRX templates use Subreport).
- Removing the default grey grid, table cell `format` in PDF, FRX Highlight border conversion.

## Anti-goals

- Any change to how existing templates (no verticalAlign/borders/wordWrap set) print — goldens must
  not move except the new fixture.

## Approaches

- **A (picked): fix engine + preview + panel together**, wordWrap undefined = wrap. Keeps old prints
  stable and removes the three-way disagreement.
- B: wordWrap undefined = no wrap (match the panel). Rejected: changes every existing template's PDF.
- C: engine only, leave preview/panel. Rejected: preview would keep lying about the PDF.

## Decided by the user

- Scope = table cell verticalAlign/borders/wordWrap + conditional borders (engine + UI); subreport
  level 2 dropped to P2.

## My calls (builder may refine)

- Borders draw over the default grid rather than replacing it.
- Conditional borders merge per edge (an edge the format leaves unset keeps the element's own).
- No-wrap text is not clipped (PDF never clips; matches current text-element behaviour).
- `TableEditor`'s `freshCellStyle` creates cells with `wordWrap: false`, which today still wraps in
  print. Honouring it would turn wrapping off for every newly built table, so the fresh-cell default
  becomes `wordWrap: true`. Measured 2026-12-04: 0 of the 56 designer templates in the DEV snapshot
  (`reports-backup/report-templates/dev`) contain a table, so no stored template changes print.
- `verticalAlign: "middle"` centres the whole line block (as text elements do), not just the first
  line — affects multi-line cells only; same 0-template measurement applies.

## Deploy

Engine change → `bun run build:report-render -- --out ../micro-report/report-render` + bump
`report-render.version` in micro-report (separate PR). Template data format unchanged, so no deploy order.
