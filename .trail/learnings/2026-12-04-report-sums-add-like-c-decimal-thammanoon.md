---
title: "Report sums add like C# decimal, so FastReport conditions on totals are trusted"
author: Thammanoon
date: 2026-12-04
branch: fix/frx-total-conditions-exact-sum
cost: { minutes: 7, tokens: 193523 }
id: l-dc86860d
scope: repo
status: active
src: agent
touches:
  - docs/report-designer/fastreport-gap-matrix.md
  - src/carmenReportDesigner/convert/frx/convertFrx.test.ts
  - src/carmenReportDesigner/convert/frx/csharp.ts
  - src/carmenReportDesigner/convert/frx/elements.ts
  - src/carmenReportDesigner/convert/frx/text.ts
  - src/carmenReportDesigner/engine/chartData.ts
  - src/carmenReportDesigner/engine/reportRenderer.ts
  - src/carmenReportDesigner/utils/crossTab.ts
  - src/carmenReportDesigner/utils/formulaEngine.test.ts
  - src/carmenReportDesigner/utils/formulaEngine.ts
---

## Decided
2026-12-04: Sum/Avg/RunningSum in the report engine add values as C# decimal does (trim each to 15 significant digits, add as whole numbers of the smallest decimal place). With that, the FRX converter treats a total of a named field, a per-row number, or a count as an exact number, so conditions such as `[Grp_Tax] == 0` or `> -0.005` no longer ask for review. Negating a number keeps it a number.

## Watch out
- Totals with `Expression="0"` are NOT trusted: FastReport prints 0 for them, while the converter guesses Sum of a field from the name. Which one is right is the owner's call (25 notes on DEV).
- `'text' + Sum(...)` still warns for a real reason: C# decimal keeps trailing zeros (1234.50), JS prints 1234.5.
- The engine change only reaches printed PDFs once micro-report re-vendors report-render.

In the code: `decimalSum` in src/carmenReportDesigner/utils/formulaEngine.ts; `exact` from `resolveTotal` in convert/frx/elements.ts, carried as `ty: "n"` through text.ts and csharp.ts.
