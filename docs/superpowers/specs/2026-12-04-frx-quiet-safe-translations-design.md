# FRX converter: quiet the "Check it" warnings for translations that cannot differ from C#

Date: 2026-12-04 · Status: approved by user (approach A) · Size: small change

## Intent

FastReport is being retired: every template gets an Inactive `<name> v2` designer copy, and a person
switches each one over after reviewing the converter's notes in the designer's Check tab. Today that
tab lists 374 "… was translated to … Check it" warnings over the 56 DEV FRX templates (one per shape
per template). About 257 of them are translations whose result cannot differ from C#: only fields,
literals, `== != && || !`, `?:` → `If`, `??` and `+`. Reviewing those is busywork that slows the
switch-over. Make them `info` (not shown as review notes) and keep `warning` for the risky rest.

## Current state

- `convert/frx/elements.ts` raises the warning at: `visibleExpression` (187), `keyExpression` (201,
  group condition / sort), `filterExpression` (212), text `convertText` with `translated` (299),
  CheckBox (353), Totals (402, 416).
- `notesFromIssues` (`convert/frx/convertFrx.ts:96`) turns only `warning` issues into Check-tab review
  notes; `info` issues are not shown there. Both conversion (`convertFrx.ts:226`) and Attach
  (`utils/attachReviewNotes.ts`) go through it.
- `translateCsharp` (`convert/frx/csharp.ts`) returns `{ code, hasString, dateMask? }`;
  `convertCondition` / `convertText` (`convert/frx/text.ts`) wrap it. A `[Total]` reference resolves
  to a `Sum(...)`-style code token; a field to `({Field} ?? '')` / `?? 0`.

## Goals

1. A translation is **plain** when its formula code uses only: field references `{…}`, string /
   number / `true` / `false` / `null` literals, parentheses, `??`, `==`, `!=`, `<`, `>`, `<=`, `>=`,
   `&&`, `||`, unary `!`, binary `+`, and `If(a, b, c)` produced from `?:`. Anything else — a
   function call other than `If` (`Sum`, `Lower`, `Upper`, `Trim`, `Substring`, `Replace`,
   `ToString`, `ToNumber`, `Format`, `Len`, …), `-`, `*`, `/`, `%`, or a date mask — is **risky**.
2. Plain translations at 187, 201, 212 and 299 are recorded as `info` with the same text minus
   ". Check it"; risky ones stay `warning` exactly as today.
3. Totals (402, 416) and CheckBox (353) stay `warning` regardless (they infer meaning, not syntax).
4. Measure with `bun scripts/frx-usage-tally.ts --tally <dir>` over the 56 DEV FRX copies: warnings
   drop from 374 to roughly 117 (measured: 119 after the type-based revision), no new error, no change to any
   converted formula (only issue levels/messages change).

## Non-goals

- Grouping identical warnings (approach B), changing any translation's output, re-converting or
  rewriting the review notes already stored on DEV v2 templates (a re-Attach picks up the new rule).

## Approaches

- **A (picked):** classify each translation as plain/risky and demote plain ones to info.
- B: keep every warning but collapse repeats per template — rejected: most differ by field name, so
  it removes little.
- A+B: most reduction, about twice the work — not needed once A removes ~69%.

## My calls

- **Revised after the final review (2026-12-04):** the first cut classified on the produced formula
  text (`isPlainFormula`) and the reviewer broke it with four real cases: date + text, a boolean
  printed (`True` vs `true`), `<` on digit strings (`"10" < "9"`), and `== ""` on a field the
  converter does not coalesce. Classification now happens **inside the C# parser by type**: each
  operand is string / number / boolean only when it is a literal or a coalesced field
  (`({F} ?? '')`, `({F} ?? 0)`); date, unknown-kind fields, `null`, `[BU.Name]`, totals and any call
  are unknown. `+` joins two strings only (number + number can print float sums C# decimal does not);
  `== !=` need one type on both sides; `< > <= >=` numbers only; `&& || !` booleans only; `??`,
  `- * / %` never; `?:` needs a boolean condition and branches of one type.
- A text piece is plain only if its type is string or number (a printed boolean differs), and not
  when the element's Format wraps a non-number result.
- Measured: warnings 374 → **119**, error 0, converted formulas identical on 56/56 templates.

## Deploy

Converter only (backstage). No engine change, so no `report-render` vendor and no micro-report work.
