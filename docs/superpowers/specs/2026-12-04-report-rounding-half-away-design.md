# Report rounding: half away from zero, and quiet number Format translations

Date: 2026-12-04 · Status: approved by user ("อนุมัติ") · Size: small change

## Intent

`Format()` and `Round()` in the formula engine round with `Number.prototype.toFixed`, which works on the
binary value: `1.005` prints `1.00`, `2.675` prints `2.67`. FastReport on .NET Framework and Excel print
`1.01` / `2.68`, and that is what people checking money totals expect. Because of this difference the FRX
converter keeps a "Check it" warning on every translated `String.Format("{0:mask}", field)` (27 of the 78
warnings left). Fix the rounding, then let those translations be quiet.

## Goals

1. One helper rounds half away from zero after reducing the value to 15 significant digits (the .NET
   Framework / Excel rule): `1.005 → 1.01`, `2.675 → 2.68`, `-2.5 → -3`, `0.125 → 0.13`.
2. `Round(x, n)` and every number mask in `Format()` (plain and `pos;neg;zero` sectioned) use it.
3. FRX converter: `Format("{0:numeric mask}", x)` / `String.Format(...)` / `x.ToString("numeric mask")`
   whose argument is typed number (`n`) is plain, type `s` → info instead of warning. Date masks, and
   arguments that are not typed number (string fields, aggregates, `ToNumber`), stay warnings.

## Non-goals

- Chart labels, crosstab cells (`engine/pdf/crosstab.ts`, `CrossTabContent.tsx`), units/zoom rounding.
- Banker's rounding (`Math.Round` default in C#): the converter does not translate `Math.Round`.

## Approaches

- **A (picked):** 15-significant-digit then half-away, shared by Round and Format. Matches .NET Framework
  and Excel; the user picked it 2026-12-04 even though a .NET Core FastReport would print `1.00`.
- B: keep `toFixed` (matches .NET Core 3+) and leave the warnings. Rejected by the user.
- C: decimal library. Rejected: new dependency, engine must stay small and ES5.

## My calls

- Values with magnitude ≥ 1e15 or non-finite are left to `toFixed` (no 15-digit reduction possible).
- Decimals clamp to 0..15.
- Existing goldens may only change where a value ends in an exact half after 15 digits; expected none.
