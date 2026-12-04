# FRX: text joined with an integer needs no review

## Why
The converter flags every C# `"text" + number` for review: C# decimal keeps trailing zeros (1234.50)
where the engine prints 1234.5. Nine of the 26 remaining DEV warnings join text with a value that is
always a whole number, which prints the same in both: a row count (`[All_Count]` = Total of
`[X] != "" ? 1 : 0`, ×5), `System.Int32` columns (`PrepTime`/`CookTime`/`TotalTime` in the three
Recipe Card templates, ×3) and `[Row#].ToString()` (×1).

## Decided (approved 2026-12-04)
- A separate "integer" static type next to "number": a field FastReport declares
  `System.Int16/Int32/Int64` (also UInt*, Byte, SByte), `[Row#]`/`[AbsRow#]`, an integer literal,
  `Count`, the row-count `Sum('=If(…, 1, 0)')`, and Sum/Min/Max/Count of an integer column.
- `text + integer` (either side) is plain text: no review warning. `integer.ToString()` is text.
  Everywhere else an integer behaves exactly as a number does today.
- An integer *field* next to `+` is wrapped in `ToNumber(...)` even when the other side is text:
  micro-report hands Postgres NUMERIC columns over as text ("15.00000") where FastReport casts to
  Int32 and prints "15".
- Decimal / Double fields keep the warning.

## Expected
DEV tally 26 → 17 warnings; only the three Recipe Card formulas change (gain `ToNumber`).

## Approaches
- Chosen: integer type + ToNumber wrap.
- Silence every text + number join: rejected, hides real decimal trailing-zero differences.
- Integer type without the wrap: rejected, a NUMERIC-backed Int32 column would print "15.00000".
