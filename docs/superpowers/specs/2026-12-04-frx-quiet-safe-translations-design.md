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
   drop from 374 to roughly 117 (± the classifier's exact edges), no new error, no change to any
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

- Classify on the **produced formula code** (a small tokenizer-free scan after stripping string
  literals), not inside the C# parser: one function, `isPlainFormula(code: string): boolean`, in
  `convert/frx/csharp.ts`, usable by every call site. A Total reference that resolved to `Sum(…)`
  therefore makes the expression risky automatically.
- `<`/`>`/`<=`/`>=` count as plain: C# only compiles them on numbers/dates, which compare the same.
- `+` counts as plain: string + anything concatenates and number + number adds in both languages.
- Unary `-` and binary `-` are risky (kept simple; C# integer/decimal edge cases).

## Deploy

Converter only (backstage). No engine change, so no `report-render` vendor and no micro-report work.
