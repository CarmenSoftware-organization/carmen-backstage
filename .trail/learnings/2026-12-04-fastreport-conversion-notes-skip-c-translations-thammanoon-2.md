---
title: "FastReport conversion notes skip C# translations that provably print the same, judged by operand type not by formula text"
author: Thammanoon
date: 2026-12-04
branch: feature/frx-quiet-case-methods
cost: { minutes: 5, tokens: 160444 }
id: l-2352e4d7
scope: repo
status: active
replaces: l-1040308d
src: agent
touches:
  - docs/superpowers/specs/2026-12-04-frx-quiet-case-methods-design.md
  - docs/report-designer/fastreport-gap-matrix.md
  - src/carmenReportDesigner/convert/frx/csharp.ts
  - docs/superpowers/plans/2026-12-04-frx-quiet-case-methods.md
  - scripts/frx-usage-tally.ts
---

## Decided
2026-12-04, user approved quieting the converter's "Check it" warnings for translations that cannot differ from C#. Plain translations are recorded as info, so they never become Check-tab review notes. Second step the same day: `.ToLower()` `.ToUpper()` `.Trim()` on a value typed as text stay text, because nearly every remaining note was `[GroupBy].ToLower() == "vendor"`. Measured on 56 DEV FRX: 374 → 119 → 78 warnings, with converted formulas unchanged on all 56.

## Tried and ruled out
Classifying by scanning the produced formula text for allowed tokens. The final review broke it with four real cases:
- a date field + text
- a printed boolean (C# `True` vs engine `true`)
- `<` on digit strings (`"10" < "9"` compares numerically in the engine)
- `== ""` on a field the converter leaves uncoalesced

This was replaced by type tracking inside the C# parser.

## Watch out
- Only coalesced fields count as typed: `({F} ?? '')` is string and `({F} ?? 0)` is number. The type comes from the nullSafe suffix in text.ts, so changing nullSafe's output silently changes classification.
- number + number is treated as risky on purpose (float sums vs C# decimal).
- In `postfix`, keep the receiver type in a local variable: parsing a method's arguments (`args()` → `ternary()`) overwrites `this.ty`.
- Accepted casing differences (JS vs C# th-TH): Turkish/Lithuanian, ß → SS, and U+FEFF in Trim.

In the code: src/carmenReportDesigner/convert/frx/csharp.ts (Ty, combine, codeType, CASE_SAFE, Parser.postfix, CsharpResult.plain/type), text.ts convertText allPlain, elements.ts translatedIssue. Measure: bun scripts/frx-usage-tally.ts --tally <dir of FRX copies outside the repo>.
