---
title: "Report formulas round a half away from zero like .NET Framework, not like toFixed"
author: Thammanoon
date: 2026-12-04
branch: fix/report-rounding-half-away
cost: { minutes: 47, tokens: 594278 }
id: l-0e064d93
scope: repo
status: active
src: agent
touches:
  - docs/report-designer/fastreport-gap-matrix.md
  - src/carmenReportDesigner/convert/frx/convertFrx.test.ts
  - src/carmenReportDesigner/convert/frx/csharp.ts
  - docs/superpowers/plans/2026-12-04-report-rounding-half-away.md
  - docs/superpowers/specs/2026-12-04-report-rounding-half-away-design.md
  - src/carmenReportDesigner/utils/formulaEngine.test.ts
  - src/carmenReportDesigner/utils/formulaEngine.ts
  - src/carmenReportDesigner/convert/frx/bands.ts
---

## Decided
2026-12-04, user approved: Format() and Round() in the report formula engine first reduce the value to 15 significant digits, then round a half away from zero (1.005 → 1.01, 2.675 → 2.68, -2.5 → -3). This matches FastReport on .NET Framework and Excel, which is what people checking money totals expect. It was chosen even though nobody knows whether the hosted FastReport at report.blueledgers.cloud runs .NET Framework or .NET Core; .NET Core 3+ would print 1.00.

Because of that, the FRX converter treats a numeric mask on a number-typed value (String.Format("{0:mask}", field), field.ToString("N2")) as plain: info, not a "Check it" warning (78 → 54 warnings on the 56 DEV templates).

## Tried and ruled out
- Plain toFixed: works on the binary value, so 1.005 prints 1.00. It matches .NET Core 3+ but not Framework/Excel.
- A decimal library: a new dependency in an engine that must stay small, DOM-free and ES5.

## Watch out
- A negative value that rounds to zero prints 0.00 with no minus sign. That is the Framework behaviour; .NET Core 3+ prints -0.00.
- micro-report prints with the old rounding until report-render is rebuilt and vendored again.

In the code: src/carmenReportDesigner/utils/formulaEngine.ts roundHalfAway; src/carmenReportDesigner/convert/frx/csharp.ts named()/postfix ToString typing.
