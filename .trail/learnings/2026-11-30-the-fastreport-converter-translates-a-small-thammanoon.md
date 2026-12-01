---
title: "The FastReport converter translates a small C# subset instead of leaving every C# expression red"
author: Thammanoon
date: 2026-11-30
branch: fix/frx-convert-csharp-expressions
cost: { minutes: 7, tokens: 246635 }
id: l-cc7624e7
scope: repo
status: active
src: agent
touches:
  - src/carmenReportDesigner/convert/frx/csharp.ts
  - src/carmenReportDesigner/convert/frx/text.ts
---

## Decided
2026-11-30, user decision after Vendor List Report (Designer test) printed raw C# for Tax ID, Rating and the grand total: extend the converter rather than hand-fix each converted copy. The spec's non-goal is now "arbitrary C#", not "any C#".
Covered: literals, [..] refs, parentheses, ! and -, the operators the formula engine shares with C# (== != < > <= >= && || ?? + - * / %), and a ? b : c -> If(a, b, c). A Total written as `[Main.F] != "" ? 1 : 0` becomes Count('F', scope).

## Tried and ruled out
Hand-fixing the copy only: every other converted template with the same ternary pattern would hit it again (149 of the texts in the backup set are C# expressions).

## Watch out
- FastReport's ConvertNulls hands C# "" / 0 for a null field; the designer hands null, and `null == ''` is false in the engine. String/number fields inside a translated expression are wrapped as ({F} ?? '') / ({F} ?? 0), or "-" placeholders silently disappear.
- Count('F') counts non-null, so it also counts "" rows the C# total skipped; the converter records a warning.
- Method calls, member access (.Trim(), .ToString()) and casts still stay red on purpose. Do not guess them.
- Every translation records a warning so the person checks it; translated is not the same as verified.

In the code: src/carmenReportDesigner/convert/frx/csharp.ts (translateCsharp), text.ts (matchBracket, nullSafe, PLAIN), elements.ts (COUNT_IF_SET in resolveTotal). Reference hand-built output: template "Vendor List Report v2".
