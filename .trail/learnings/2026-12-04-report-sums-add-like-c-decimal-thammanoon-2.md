---
title: "Report sums add like C# decimal; Sum_/Group_ totals with a zero expression are trusted because the print service rewrites them"
author: Thammanoon
date: 2026-12-04
branch: fix/frx-print-service-zero-totals
cost: { minutes: 14, tokens: 78857 }
id: l-9e6fd7b2
scope: repo
status: active
replaces: l-dc86860d
src: agent
touches:
  - docs/superpowers/plans/2026-12-04-frx-print-service-zero-totals.md
  - docs/superpowers/specs/2026-12-04-frx-print-service-zero-totals-design.md
  - docs/report-designer/fastreport-gap-matrix.md
  - src/carmenReportDesigner/engine/fixtures/golden/multi-data-band.json
  - src/carmenReportDesigner/engine/fixtures/multi-data-band.data.json
  - src/carmenReportDesigner/engine/fixtures/multi-data-band.report.json
  - src/carmenReportDesigner/engine/reportRenderer.ts
  - src/carmenReportDesigner/utils/formulaEngine.ts
---

## Decided
- 2026-12-04: Sum/Avg/RunningSum in the report engine add values the way C# decimal does: trim each value to 15 significant digits, then add them as whole numbers of the smallest decimal place. Because of that, the FRX converter treats a total of a named field, a total of a per-row number, or a count as an exact number. Conditions on such totals, like `[Grp_Tax] == 0` or `> -0.005`, no longer ask for review. Negating a number keeps it a number.
- 2026-12-04 (user approved; this corrects the earlier note): `<Total Name="Sum_X|Group_X" Expression="0" Evaluator="…"/>` is trusted. The user never sees the raw FRX. micro-report rewrites exactly this shape before FastReport runs: `Sum_X` becomes a report-wide sum of column X, and `Group_X` becomes a sum that resets at the first group footer. The converter's Sum('X', scope) therefore matches the real print. All 24 such totals on DEV (13 document templates) now give an info note and count as exact. Warnings dropped from 50 to 26.

## Tried and ruled out
- Converting these totals to 0, as the raw FRX says. That would print differently from production.
- Quieting every total whose sum is inferred from its name. micro-report rewrites only the exact shape above.

## Watch out
- These still warn: `Sum_X` printed in a group footer (micro-report produces a running total there), `Group_X` in a template with more than one group footer, a different case between the name and the column, or any extra attribute such as TotalType or PrintOn.
- `'text' + Sum(...)` still warns for a real reason: C# decimal keeps trailing zeros (1234.50), while JS prints 1234.5.
- Engine changes only reach printed PDFs once micro-report re-vendors report-render. Converter-only changes don't need that.

In the code: `decimalSum` in src/carmenReportDesigner/utils/formulaEngine.ts. `resolveTotal` in convert/frx/elements.ts (the print-service branch), `TotalDef.printService` and `ConvCtx.groupFooterCount` in convert/frx/ctx.ts, set in convertFrx.ts `readSources` / `convertFrxCore`. Rewrite rule: ../micro-report/service/template_rewrite.go (aggTotalRe).
