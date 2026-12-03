---
title: "Skip the remaining report PDF gaps (table cell styling, conditional-format borders, nested subreports): no real template uses them"
author: Thammanoon
date: 2026-12-03
branch: main
cost: { minutes: 12, tokens: 148411 }
id: l-50dbd6b9
scope: repo
status: active
src: agent
touches:
  - src/carmenReportDesigner/engine/pdf/table.ts
  - scripts/frx-usage-tally.ts
---

## Decided
2026-12-03, user decision: skip gap-matrix P1 #18 and move to other work. None of the 168 files in the DEV backup of report templates (56 FastReport, 56 Carmen-format, plus dialogs) uses a table element, conditional formatting or a subreport; Carmen-format templates use only Text, Line, Image and Rectangle. Fixing #18 would only help templates someone builds later in the designer.

## Tried and ruled out
Converting the background colour of FastReport Highlight: both templates with a Highlight (Menu Engineering, Monthly Inventory Movement) set only text colour and bold, which the converter already handles. No template uses Fill.Color in a Highlight.

## Watch out
"Print differs from preview" is not the real #18 problem. The designer preview deliberately draws table cells like the PDF (ignores verticalAlign, grey grid, always wraps). The mismatch is between the designer's edit view, which shows verticalAlign, borders, wordWrap and format, and preview/PDF, which drop them (preview applies format, PDF does not).

In the code: src/carmenReportDesigner/engine/pdf/table.ts (drawTable), lib/components/Elements/TableContent.tsx (previewTextStyle), engine/reportRenderer.ts applyConditionalFormatting (never copies cf.borders), subreportDepth() >= 1 prints empty. Usage counts: grep over ../reports-backup/report-templates; converter issue counts: bun scripts/frx-usage-tally.ts --tally <dir of .frx copies outside the repo>.
