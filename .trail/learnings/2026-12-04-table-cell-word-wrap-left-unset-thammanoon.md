---
title: Table cell word wrap left unset means wrap; nested subreports deferred
author: Thammanoon
date: 2026-12-04
branch: feature/report-pdf-cell-gaps
cost: { minutes: 6, tokens: 169739 }
id: l-970921ff
scope: repo
status: active
src: agent
touches:
  - docs/superpowers/specs/2026-12-04-report-pdf-cell-gaps-design.md
  - src/carmenReportDesigner/engine/pdf/table.ts
  - docs/superpowers/plans/2026-12-04-report-pdf-cell-gaps.md
  - src/carmenReportDesigner/lib/components/TableEditor/TableEditor.tsx
---

## Decided
2026-12-04, user approved: gap matrix #18 closes table-cell verticalAlign/borders/wordWrap in PDF + preview, and conditional-format borders (engine + panel control). A cell whose wordWrap is unset wraps — the PDF and auto-grow already did; the panel switch and design canvas are aligned to that, so existing templates print unchanged.
2026-12-04 (my call, recorded in the spec): the table editor's fresh-cell default changes from wordWrap false to true, because the PDF is about to honour wordWrap=false literally and every table built in the designer would otherwise stop wrapping.

## Tried and ruled out
- Unset = no wrap (what the panel switch showed): would change every existing template's PDF.
- Subreport nested to level 2 in the same round: needs the host to pass grandchild report sources (likely micro-report work) and 0 of 56 DEV FRX templates use Subreport — moved to P2.

## Watch out
The preview of table cells was written to mirror the PDF's old behaviour; change both together or preview lies about print.

In the code: src/carmenReportDesigner/engine/pdf/table.ts drawTable, lib/components/Elements/TableContent.tsx previewTextStyle, lib/components/PropertyPanel/CellProperties.tsx wordWrap switch, engine/reportRenderer.ts applyConditionalFormatting. Spec: docs/superpowers/specs/2026-12-04-report-pdf-cell-gaps-design.md
Measured 2026-12-04 on the DEV snapshot in the sibling reports-backup repo: 0 of 56 designer (CarmenReport XML) templates contain a table — only Text, Line, Image, Rectangle. Changes to table rendering currently move no stored template; re-measure before relying on this later (prod folder not measured).

In the code: src/carmenReportDesigner/lib/components/TableEditor/TableEditor.tsx freshCellStyle. Measure with: grep -rlE "<CarmenReport" ../reports-backup/report-templates/dev | xargs grep -ohE "<[A-Z][a-zA-Z]+" | sort | uniq -c
