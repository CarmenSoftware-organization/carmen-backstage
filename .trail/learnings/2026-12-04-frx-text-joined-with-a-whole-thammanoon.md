---
title: FRX text joined with a whole number is trusted only where the integer field reaches ToNumber
author: Thammanoon
date: 2026-12-04
branch: fix/frx-integer-text-join
cost: { minutes: 8, tokens: 229808 }
id: l-920888ef
scope: repo
status: active
src: agent
touches:
  - src/carmenReportDesigner/convert/frx/csharp.ts
  - docs/report-designer/fastreport-gap-matrix.md
  - docs/superpowers/plans/2026-12-04-frx-integer-text-join.md
  - docs/superpowers/specs/2026-12-04-frx-integer-text-join-design.md
  - src/carmenReportDesigner/convert/frx/convertFrx.ts
  - src/carmenReportDesigner/convert/frx/ctx.ts
  - src/carmenReportDesigner/convert/frx/elements.ts
  - src/carmenReportDesigner/convert/frx/text.ts
  - docs/superpowers/plans/2026-12-04-frx-print-service-zero-totals.md
  - docs/superpowers/specs/2026-12-04-frx-print-service-zero-totals-design.md
---

## Decided
The FRX converter has a whole-number static type next to "number": columns FastReport declares System.Int*/UInt*/Byte/SByte, [Row#]/[AbsRow#], integer literals, Count, the row-count Sum and Sum/Min/Max of an integer column. Text + whole number (and int.ToString()) is treated as printing the same as C#, because there are no decimal trailing zeros to differ on. Approved by the user 2026-12-04; DEV warnings 26 -> 17.

## Watch out
The claim only holds when the integer *field* is wrapped in ToNumber: the print service can hand a NUMERIC column over as "15.00000", which FastReport casts to Int32 and prints 15 but the engine prints as text. The wrap is applied in joinUnits only to a bare field unit, so a whole number inside brackets or an If is downgraded to "number" (still warns), and int.ToString() wraps the field itself. Any new place that produces a whole-number type must either wrap or downgrade — the branch review caught three inputs that printed "15.00000" while marked plain.

## Tried and ruled out
- Silencing every text + number join: hides real decimal trailing-zero differences (C# 1234.50 vs engine 1234.5).
- Whole-number type without the ToNumber wrap: a NUMERIC-backed Int32 column would print "15.00000".

In the code: src/carmenReportDesigner/convert/frx/csharp.ts (Ty "i", isNum, combine, joinUnits, paren/ternary downgrade, ToString), text.ts (Piece.int, Row#), elements.ts resolveTotal `int`, convertFrx.ts intFields.
