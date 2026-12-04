# FRX: `+` between number fields adds, not joins

**Date:** 2026-12-04 · **Status:** approved ("ok")

## Why
micro-report hands Postgres NUMERIC columns to report-render as text (`normalizeScanned` in
`service/report/executor.go` turns pgx `[]byte` into `string`). The formula engine's `+` joins
when either side is text, so a converted FastReport Total `[X.NetAmt] + [X.Discount]` evaluates
each row to `"100.005.00"` and `Sum` of that prints **0**. FastReport adds them: the columns are
`System.Double`. 10 totals in 4 DEV templates (PO / PR / Receiving detail, Purchase Analysis).
`- * /` and comparisons already read digit text as numbers; only `+` is affected.

## Approaches
- **Converter wraps number fields in `ToNumber` around `+` (chosen).** Exact where the FRX
  declares both sides numeric; nothing else changes.
- Engine treats digit-looking text as numbers in `+`: rejected — codes such as `"001" + "2"` would add.
- micro-report sends NUMERIC as float: rejected — touches Excel export and every other path, loses decimal precision.

## Design
- `csharp.ts` `Parser.seq` keeps the operand units; `joinUnits` wraps a unit in `ToNumber(…)` when
  it is a number field (`({F} ?? 0)`) next to a `+` whose other side is not text — a bracketed
  sum or `-x` on the other side counts (review finding). Text + number stays a join (C# string
  concatenation; C# prints a Double the way `ToNumber` does, e.g. 100.0 → "100").
- `CsharpResult.arith`: the expression is only number operands joined by `+ - *` (`/` stays a warning: a zero divisor sums Infinity).
  `convertCondition` passes `type`/`arith` through; a computed Total whose row value is a number
  (`arith`, or a typed `If`) is an `info` instead of a "Check it" warning. 54 → 45 warnings.
- Converter output for all 56 templates differs from main only in those `ToNumber` wraps.

## Limits
- Templates converted before this must be attached again.
- Formulas written by hand in the designer still join text with `+`: write `ToNumber({F}) + …`.
- Wrapping is by adjacency, not precedence: `[A] ?? [B] + [C]` wraps B and C (harmless).
