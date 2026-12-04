---
title: "FastReport conversion notes skip C# translations that provably print the same, judged by operand type not by formula text"
author: Thammanoon
date: 2026-12-04
branch: feature/frx-quiet-safe-translations
cost: { minutes: 16, tokens: 102209 }
id: l-1040308d
scope: repo
status: active
src: agent
touches:
  - docs/report-designer/fastreport-gap-matrix.md
  - docs/superpowers/specs/2026-12-04-frx-quiet-safe-translations-design.md
  - src/carmenReportDesigner/convert/frx/csharp.ts
  - src/carmenReportDesigner/convert/frx/text.ts
  - src/carmenReportDesigner/convert/frx/elements.ts
  - docs/superpowers/plans/2026-12-04-frx-quiet-safe-translations.md
  - scripts/frx-usage-tally.ts
---

## Decided
2026-12-04, user approved quieting the converter's "Check it" warnings for translations that cannot differ from C#, so switching FastReport templates to their v2 copies needs less review. Plain translations are recorded as info (info never becomes a Check-tab review note). Measured on 56 DEV FRX: 374 → 119 warnings, converted formulas unchanged on all 56.

## Tried and ruled out
Classifying by scanning the produced formula text for allowed tokens: the final review broke it with four real cases — date field + text, a printed boolean (C# True vs engine true), < on digit strings ("10" < "9" compares numerically in the engine), and == "" on a field the converter leaves uncoalesced (dates, unknown kinds). Replaced by type tracking inside the C# parser.

## Watch out
Only coalesced fields count as typed: `({F} ?? '')` string, `({F} ?? 0)` number — the type comes from the nullSafe suffix in text.ts, so changing nullSafe's output silently changes classification. number + number is treated as risky on purpose (float sums vs C# decimal).

In the code: src/carmenReportDesigner/convert/frx/csharp.ts (Ty, combine, codeType, Parser.ty, CsharpResult.plain/type), text.ts convertText allPlain, elements.ts translatedIssue. Measure: bun scripts/frx-usage-tally.ts --tally <dir of FRX copies outside the repo>.
