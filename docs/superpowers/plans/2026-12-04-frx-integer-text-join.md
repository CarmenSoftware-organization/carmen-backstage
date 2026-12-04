# FRX integer text join Implementation Plan

**Goal:** `text + integer` converts without a review warning; integer fields beside `+` get `ToNumber`.
**Spec:** docs/superpowers/specs/2026-12-04-frx-integer-text-join-design.md

## Global Constraints
- Tests skipped per the user's CLAUDE.md; verify with typecheck, lint, convert vitest, DEV tally (26 → 17) and before/after dumps (only Recipe Card formulas + reviewNotes change).

## Review Focus
- `"a" + [DecimalField]` still warns.
- `[IntField] + [IntField]` still wrapped in ToNumber and not plain (arith, as today).
- `[DecimalField].ToString()` still warns; `[Row#].ToString()` does not.
- Comparisons / ternaries mixing integer and number keep today's types.
- `Avg` of an integer column is not an integer.

### Task 1: integer static type
Files: `convert/frx/csharp.ts` (Ty "i", combine, literals, ToString(), joinUnits, output maps "i"→"n"),
`convert/frx/text.ts` (Piece/TextContext `int`, Row#/AbsRow#, resolver ty "i"),
`convert/frx/ctx.ts` + `convertFrx.ts` (intFields from DataType), `convert/frx/elements.ts`
(textContext fieldInt, resolveTotal `int`). Commit.
