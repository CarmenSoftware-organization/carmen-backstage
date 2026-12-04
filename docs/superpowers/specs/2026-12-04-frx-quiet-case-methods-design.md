# FRX converter: ToLower / ToUpper / Trim on text stay text

Date: 2026-12-04 · Status: approved by user · Size: small change · Follows PR #563

## Intent
After #563, 41 of the 119 remaining "Check it" notes on the 56 DEV FRX templates come from
`[GroupBy].ToLower() == "vendor"`, which picks how a report is grouped. The type tracker marks any member call
as unknown, so the whole formula is flagged even though it cannot print differently from FastReport.

## Design
- In the C# parser's `postfix`, `.ToLower()` `.ToUpper()` `.Trim()` on a value already typed as text (coalesced
  field `?? ''`, string literal, or text from these same methods) keep the text type.
- Every other member (`Substring`, `Replace`, `ToString`, `.Length`) and these methods on an untyped receiver
  (date field, unknown-kind field) stay unknown, so they remain warnings.
- All other rules from #563 unchanged.

## My calls
- Engine `Lower/Upper/Trim` are JS `toLowerCase/toUpperCase/trim`; C# uses the th-TH culture. Thai and Latin text
  give the same result; only Turkish/Lithuanian casing, German ß (JS upper-cases it to SS) and rare whitespace such as U+FEFF in `Trim` differ.
  Accepted.

## Anti-goals
- Converted formulas must stay identical on 56/56 templates; only issue levels change.

## Verify
typecheck, lint, vitest, ad-hoc cases (text field ToLower → plain; date field ToLower → warning; Substring →
warning; ToLower().Length → warning; Trim().ToUpper() → plain), tally before/after.
